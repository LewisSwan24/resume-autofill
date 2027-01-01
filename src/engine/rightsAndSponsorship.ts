// "Do you have full working rights and do not require sponsorship?": two facts in one question. It is a yes only when the
// resume says both, a no when it says that either is missing, and nothing when it leaves one open. And a list may name a
// visa by whether it needs a sponsor. Pure.
import type { FieldScores } from './classify';
import type { FieldContext, OptionInfo } from './types';

const RIGHTS = /\b(?:work(?:ing)? rights|right to work|authori[sz]ed to work|(?:legally )?(?:able|eligible|entitled|permitted) to work)\b/i;
const NO_SPONSOR = /\b(?:and|who)\s+(?:(?:do|does|will|would)\s+(?:not|n['’]t)|don['’]t|won['’]t|doesn['’]t)\s+(?:now\s+)?(?:currently\s+)?(?:require|need)\b.{0,40}\bsponsor|\bwithout\b.{0,40}\bsponsor(?:ship|ing)?\b/i;

/** Asked as a yes or no, with nothing else in it. "Do you have … or do you require sponsorship?" is no such question. */
export const asksRightsWithoutSponsor = (question: string): boolean =>
  /^[\s*]*(?:do|are|can) you\b/i.test(question) && RIGHTS.test(question) && NO_SPONSOR.test(question) && !/\bor\s+(?:do|will|would|are)\s+you\b/i.test(question) && (question.match(/\?/g)?.length ?? 0) <= 1;

/** Two declarations at once: the answer is shown, and the applicant is the one to give it. */
const THEIRS_TO_GIVE = 0.7;

export function settleRightsAndSponsorship(contexts: readonly FieldContext[], scores: FieldScores[]): void {
  contexts.forEach((ctx, i) => {
    if (scores[i]!.neverFill || ctx.control.kind === 'file' || !asksRightsWithoutSponsor(ctx.evidence[0]?.text ?? '')) return;
    scores[i]!.candidates = [{ fieldKey: 'workRights.hasFullWorkRights', confidence: THEIRS_TO_GIVE, weight: 1, score: THEIRS_TO_GIVE }];
  });
}

export function rightsWithoutSponsor(rights: { hasFullWorkRights: boolean | null; requiresSponsorship: boolean | null }): boolean | null {
  if (rights.hasFullWorkRights === false || rights.requiresSponsorship === true) return false;
  return rights.hasFullWorkRights === true && rights.requiresSponsorship === false ? true : null;
}

/** "Valid Visa (No sponsorship required)": the one choice on the list for somebody on a visa that needs no sponsor. */
export function unsponsoredVisa(options: readonly OptionInfo[]): number | null {
  const hits = options.flatMap((o, i) => (!o.disabled && /\bvisa\b/i.test(o.label) && /\bno (?:visa )?sponsorship\b|\bwithout (?:visa )?sponsorship\b|\bsponsorship (?:is )?not (?:required|needed)\b/i.test(o.label) && !/\b(?:restricted|limited|citizen|resident)\b/i.test(o.label) ? [i] : []));
  return hits.length === 1 ? hits[0]! : null;
}
