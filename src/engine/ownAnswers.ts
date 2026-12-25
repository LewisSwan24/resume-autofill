// A question nothing in the resume answers, met again on the same employer's form: the applicant's own answer from last
// time goes in when the question is the same word for word, and a list still offers the very same option.
import { askKey, mayRemember } from '../library/askKey';
import type { Resume } from '../schema';
import type { FillIntent, OptionMatcher } from '../drivers/types';
import type { Control } from './types';

export const OWN_ANSWER_KEY = 'customAnswers.answer';

/** Labels that are on the page once: of two alike, nothing says which one the answer was to. */
export function oneOfAKind(labels: readonly string[]): ReadonlySet<string> {
  const count = new Map<string, number>();
  for (const label of labels) count.set(askKey(label), (count.get(askKey(label)) ?? 0) + 1);
  return new Set(labels.filter((l) => mayRemember(l)).map(askKey).filter((k) => count.get(k) === 1));
}

export function ownAnswer(label: string, control: Control, resume: Resume): FillIntent | null {
  const key = askKey(label);
  const answer = resume.customAnswers.find((a) => askKey(a.question) === key)?.answer.trim();
  if (!answer) return null;
  if (control.kind === 'text' || control.kind === 'textarea' || control.kind === 'richtext') return control.inputType === 'password' ? null : { kind: 'text', text: answer };
  if ((control.kind === 'select' || control.kind === 'radio') && !control.multiple) {
    const wanted = askKey(answer);
    const match: OptionMatcher = (options) => {
      const hits = options.flatMap((o, i) => (!o.disabled && wanted !== '' && askKey(o.label) === wanted ? [i] : []));
      return hits.length === 1 ? { status: 'matched', index: hits[0]!, confidence: 1 } : hits.length > 1 ? { status: 'ambiguous', candidates: hits } : { status: 'none' };
    };
    return { kind: 'choice', display: answer, query: answer, match };
  }
  return null;
}
