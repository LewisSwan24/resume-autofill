// What the applicant changed after a fill and asked to have done that way again: this box, when the resume says this, takes
// that; or it stays empty. Kept row by row when ticked, and followed only where nothing has changed since. Pure.
import { z } from 'zod';
import type { FillIntent, OptionMatcher } from '../drivers/types';
import type { FieldReport } from '../engine/types';
import type { Resume } from '../schema';
import { aboutTheEmployer, askKey, asksForSecret } from './askKey';

export const TAUGHT_MAX = 300;
export const TAUGHT_TO_MAX = 300;
const SHORT = 60;

export const TaughtRuleSchema = z.object({
  id: z.string().min(1).max(64),
  /** The box's name, as the form had it. */
  question: z.string().min(1).max(120),
  /** What the box was recognised as. */
  key: z.string().min(1).max(80),
  /** Stands for what the resume gave then: when the resume says something else now, the rule is silent. */
  was: z.string().max(20),
  /** The start of it, to be recognised in the list. */
  wasShort: z.string().max(SHORT + 1),
  /** Null: the box stays empty, whatever the resume says. */
  to: z.string().min(1).max(TAUGHT_TO_MAX).nullable(),
  at: z.number().int().nonnegative(),
});
export type TaughtRule = z.infer<typeof TaughtRuleSchema>;

/** What a form needs of a rule to follow it: not when it was made, nor the words the resume had then. */
export const PageRuleSchema = TaughtRuleSchema.pick({ question: true, key: true, was: true, to: true });
export type PageRule = z.infer<typeof PageRuleSchema>;

/** The resume on its way to a form, with what was taught about the boxes that form has. Never saved. */
export interface FormResume extends Resume {
  taught?: readonly PageRule[];
}
export const taughtIn = (resume: Resume): readonly PageRule[] => (resume as FormResume).taught ?? [];

const plain = (text: string): string => text.normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase();

/** Two texts with one print are the same text, for what this is used for. */
export function printOf(text: string): string {
  const t = plain(text);
  let [a, b] = [0xdeadbeef, 0x41c6ce57];
  for (let i = 0; i < t.length; i++) {
    const c = t.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/** Different from one job to the next: changed for this one, not for all. Places are picked level by level, which one word does not say. */
const NOT_A_HABIT = /^(?:jobIntention|questions\.referral)|address|hometown|hukou|residence|birthplace|native|location|(?:country|province|city|district)$/i;
const NEVER = /^(?:diversity|attachments|answers|customAnswers|referees|emergencyContact)\./;

/** A box whose name says which box it is, and nothing one keeps to oneself. */
export const canTeach = (question: string, key: string | null): key is string =>
  !!key && !NEVER.test(key) && [...question].length <= 120 && askKey(question).length > 0 && !/…$/.test(question.trim()) && !asksForSecret(question) && !aboutTheEmployer(question);

export const canTeachValue = (question: string, key: string | null): boolean => canTeach(question, key) && !NOT_A_HABIT.test(key);

const tidy = (question: string): string => question.replace(/\s+/g, ' ').replace(/^[*＊\s]+|[*＊:：\s]+$/g, '').trim();
const sameBox = (a: Pick<TaughtRule, 'question' | 'key'>, question: string, key: string): boolean => a.key === key && askKey(a.question) === askKey(question);

export function teach(list: readonly TaughtRule[] | undefined, input: { question: string; key: string; was: string; to: string | null }, now: number, id: string): TaughtRule[] {
  const all = [...(list ?? [])];
  const question = tidy(input.question);
  const wasShort = [...input.was.replace(/\s+/g, ' ').trim()];
  const next = TaughtRuleSchema.safeParse({
    id, question, key: input.key, was: printOf(input.was), wasShort: wasShort.length > SHORT ? `${wasShort.slice(0, SHORT).join('')}…` : wasShort.join(''), to: input.to?.trim() ?? null, at: now,
  });
  if (!next.success || !(input.to === null ? canTeach : canTeachValue)(question, input.key)) return all;
  // What a rule put there was changed again: the rule is what gets corrected, and what the resume says stays its condition.
  const followed = input.to === null ? undefined : all.find((r) => sameBox(r, question, input.key) && r.to !== null && plain(r.to) === plain(input.was));
  if (followed) return all.map((r) => (r === followed ? { ...r, to: next.data.to, at: now } : r));
  const rest = all.filter((r) => !sameBox(r, question, input.key) || (input.to !== null && r.to !== null && r.was !== next.data.was));
  return [next.data, ...rest].slice(0, TAUGHT_MAX);
}

/** One for each box and what the resume says in it. */
export const taughtBoxOf = (question: string, key: string, was: string): string => `${key}\n${askKey(question)}\n${printOf(was)}`;

export const forgetTaught = (list: readonly TaughtRule[] | undefined, id: string): TaughtRule[] => (list ?? []).filter((r) => r.id !== id);

/** Two devices' lists: the later word on each box. */
export function mergeTaught(mine: readonly TaughtRule[] | undefined, theirs: readonly TaughtRule[] | undefined): TaughtRule[] {
  let out: TaughtRule[] = [];
  const ids = new Set<string>();
  for (const r of [...(mine ?? []), ...(theirs ?? [])].sort((a, b) => b.at - a.at)) {
    if (out.some((o) => sameBox(o, r.question, r.key) && (o.to === null || r.to === null || o.was === r.was))) continue;
    const id = ids.has(r.id) ? `${r.id}-2`.slice(0, 64) : r.id;
    ids.add(id);
    out = [...out, { ...r, id }];
  }
  return out.slice(0, TAUGHT_MAX);
}

interface Step {
  fieldId: string;
  fieldKey: string;
  intent: FillIntent;
  confidence: number;
  label: string;
  /** What the resume itself has for the box. */
  taught?: string;
}

const shownBy = (intent: FillIntent): string | null => (intent.kind === 'text' ? intent.text : intent.kind === 'choice' ? intent.display : null);

const exactly = (to: string): OptionMatcher => (options) => {
  const hits = options.flatMap((o, i) => (!o.disabled && plain(o.label) === plain(to) ? [i] : []));
  return hits.length === 1 ? { status: 'matched', index: hits[0]!, confidence: 1 } : hits.length > 1 ? { status: 'ambiguous', candidates: hits } : { status: 'none' };
};

/** Theirs where the list has it, else what the resume would have chosen. */
const first = (a: OptionMatcher, b: OptionMatcher): OptionMatcher => (options) => {
  const hit = a(options);
  return hit.status === 'matched' ? hit : b(options);
};

/**
 * The plan with what was taught in it. A box is known by its name, what it was recognised as, and what the resume says there;
 * two boxes on the page that a rule fits alike are left as they were. On a list, a choice made under another name of the box
 * is taken too, but only when nothing on the list fits what the resume says.
 */
export function applyTaught<S extends Step>(steps: readonly S[], rules: readonly PageRule[]): { steps: S[]; empty: S[] } {
  if (rules.length === 0) return { steps: [...steps], empty: [] };
  const keyed = steps.map((s) => ({ s, text: shownBy(s.intent) }));
  const alike = (r: PageRule) => keyed.filter(({ s, text }) => sameBox(r, s.label, s.fieldKey) && (r.to === null || (text !== null && printOf(text) === r.was)));
  const only = new Map(rules.map((r) => [r, alike(r)] as const).filter(([, hits]) => hits.length === 1).map(([r, hits]) => [hits[0]!.s, r]));
  const empty: S[] = [];
  const out = keyed.flatMap(({ s, text }): S[] => {
    const rule = only.get(s);
    if (rule?.to === null) {
      empty.push(s);
      return [];
    }
    const { intent } = s;
    if (rule) {
      const to = rule.to!;
      if (intent.kind === 'text') return [{ ...s, intent: { kind: 'text', text: to }, taught: text ?? '' }];
      if (intent.kind !== 'choice' || intent.wider?.length) return [s];
      return [{ ...s, intent: { kind: 'choice', display: to, query: to, match: first(exactly(to), intent.match), fallbacks: [{ query: intent.query, match: intent.match }, ...(intent.fallbacks ?? [])] }, taught: text ?? '' }];
    }
    if (intent.kind !== 'choice' || intent.wider?.length || text === null) return [s];
    const chosen = new Set(rules.filter((r) => r.to !== null && r.key === s.fieldKey && r.was === printOf(text)).map((r) => r.to!));
    // Chosen differently from one form to the next: nothing says which of them this one wants.
    if (chosen.size !== 1) return [s];
    const [to] = [...chosen];
    return [{ ...s, intent: { ...intent, match: first(intent.match, exactly(to!)) } }];
  });
  return { steps: out, empty };
}

/** The rules that go to a form: about what it asks for, and only what it takes to follow them. */
export const taughtFor = (rules: readonly PageRule[], keys: ReadonlySet<string>): PageRule[] =>
  rules.filter((r) => keys.has(r.key)).map(({ question, key, was, to }) => ({ question, key, was, to }));

/** For the report: this row followed a rule. */
export const followedRule = (f: Pick<FieldReport, 'note'>): boolean => f.note === 'as_taught' || f.note === 'told_empty';
