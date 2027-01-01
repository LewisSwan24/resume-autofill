// Short questions employer after employer asks and no resume field holds: shifts, days a week, how long the commute is. One
// answer each, given by the applicant and kept when they say so, with the other wordings they have used it for. Pure.
import { z } from 'zod';
import type { Resume } from '../schema';
import { askKey } from './askKey';
import { travels } from './elsewhere';
import { yesOrNo } from './fitAnswer';
import { alike } from './sameQuestion';
import { withPageAnswers, type SiteAnswer } from './siteAnswers';
import type { FormResume, TaughtRule } from './taught';

export const COMMON_MAX = 300;
export const COMMON_ANSWER_MAX = 1000;
export const COMMON_QUESTION_MAX = 120;
const WORDINGS_MAX = 12;

export const CommonAnswerSchema = z.object({
  id: z.string().min(1).max(64),
  question: z.string().min(1).max(COMMON_QUESTION_MAX),
  answer: z.string().min(1).max(COMMON_ANSWER_MAX),
  /** Other wordings the applicant gave this same answer to. */
  also: z.array(z.string().min(1).max(COMMON_QUESTION_MAX)).max(WORDINGS_MAX).default([]).catch([]),
  /** Said so: write it into any form that asks one of these word for word. Absent: only shown. */
  auto: z.boolean().optional().catch(undefined),
  at: z.number().int().nonnegative(),
});
export type CommonAnswer = z.infer<typeof CommonAnswerSchema>;

const tidy = (question: string): string => question.replace(/\s+/g, ' ').replace(/^[*＊\s]+|[*＊:：\s]+$/g, '').trim();
const plain = (text: string): string => text.normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase();
const wordings = (a: CommonAnswer): string[] => [a.question, ...a.also];
const says = (a: CommonAnswer, question: string): boolean => wordings(a).some((w) => askKey(w) === askKey(question));

const sameAnswer = (a: string, b: string): boolean => plain(a) === plain(b) || (yesOrNo(a) !== null && yesOrNo(a) === yesOrNo(b));

/** Whether a question may be in the book at all: not one employer's own, no papers, no accounts. */
export const canBeCommon = (question: string): boolean => [...tidy(question)].length <= COMMON_QUESTION_MAX && travels(tidy(question));

/**
 * Keeps an answer. The same words again: the new answer takes the place of the old one. Another way of asking what is there
 * already, with the same answer: one more wording of it. Anything else is an entry of its own.
 */
export function keepCommon(list: readonly CommonAnswer[] | undefined, input: { question: string; answer: string }, now: number, id: string): CommonAnswer[] {
  const all = [...(list ?? [])];
  const question = tidy(input.question);
  const next = CommonAnswerSchema.safeParse({ id, question, answer: input.answer.trim(), at: now });
  if (!next.success || !canBeCommon(question)) return all;
  const { answer } = next.data;
  const known = all.find((a) => says(a, question));
  if (known) {
    if (sameAnswer(known.answer, answer) || known.also.length === 0) return all.map((a) => (a === known ? { ...a, answer, at: now } : a));
    // Only these words have another answer now; the rest of its wordings keep the old one.
    const rest = wordings(known).filter((w) => askKey(w) !== askKey(question));
    return [next.data, ...all.map((a) => (a === known ? { ...a, question: rest[0]!, also: rest.slice(1) } : a))].slice(0, COMMON_MAX);
  }
  const close = all.find((a) => a.also.length < WORDINGS_MAX && sameAnswer(a.answer, answer) && wordings(a).some((w) => alike(w, question) === 'close'));
  if (close) return all.map((a) => (a === close ? { ...a, also: [...a.also, question], at: now } : a));
  return [next.data, ...all].slice(0, COMMON_MAX);
}

/** These very words are in the book. */
export const inBook = (list: readonly CommonAnswer[] | undefined, question: string): boolean => (list ?? []).some((a) => says(a, question));

/** The same, and said to go into any form that asks it in these words. */
export function keepCommonAuto(list: readonly CommonAnswer[] | undefined, input: { question: string; answer: string }, now: number, id: string): CommonAnswer[] {
  return keepCommon(list, input, now, id).map((a) => (says(a, input.question) ? { ...a, auto: true } : a));
}

/** Nothing new in keeping it: the book has these words with this answer. */
export const saidInBook = (list: readonly CommonAnswer[] | undefined, question: string, answer: string): boolean => (list ?? []).some((a) => says(a, question) && sameAnswer(a.answer, answer));

export const dropCommon = (list: readonly CommonAnswer[] | undefined, id: string): CommonAnswer[] => (list ?? []).filter((a) => a.id !== id);

/** Null when the words are another entry's already, or are no question for the book. */
export function editCommon(list: readonly CommonAnswer[] | undefined, id: string, change: Partial<Pick<CommonAnswer, 'question' | 'answer' | 'auto' | 'also'>>, now: number): CommonAnswer[] | null {
  const all = [...(list ?? [])];
  const before = all.find((a) => a.id === id);
  if (!before) return null;
  const next = CommonAnswerSchema.safeParse({ ...before, ...change, ...(change.question === undefined ? {} : { question: tidy(change.question) }), at: now });
  if (!next.success || !wordings(next.data).every(canBeCommon) || all.some((a) => a.id !== id && wordings(next.data).some((w) => says(a, w)))) return null;
  return all.map((a) => (a.id === id ? next.data : a));
}

/** Two devices' books: the later answer to each question, with every wording either of them has. */
export function mergeCommon(mine: readonly CommonAnswer[] | undefined, theirs: readonly CommonAnswer[] | undefined): CommonAnswer[] {
  let out = [...(mine ?? [])];
  for (const a of theirs ?? []) {
    const hit = out.find((b) => wordings(b).some((w) => says(a, w)));
    if (!hit) {
      out.push(out.some((b) => b.id === a.id) ? { ...a, id: `${a.id}-2`.slice(0, 64) } : a);
      continue;
    }
    const [late, early] = a.at > hit.at ? [a, hit] : [hit, a];
    const taken = new Set([askKey(late.question), ...out.filter((b) => b !== hit).flatMap(wordings).map(askKey)]);
    const also = [...late.also, ...(sameAnswer(late.answer, early.answer) ? wordings(early) : [])].filter((w) => !taken.has(askKey(w)) && taken.add(askKey(w)));
    out = out.map((b) => (b === hit ? { ...late, id: hit.id, also: also.slice(0, WORDINGS_MAX) } : b));
  }
  return out.sort((x, y) => y.at - x.at).slice(0, COMMON_MAX);
}

/** The resume as a form may see it: what was told this employer before, then what may go into any form, both word for word. */
export function withFormAnswers(resume: Resume, known: { siteAnswers?: readonly SiteAnswer[] | undefined; commonAnswers?: readonly CommonAnswer[] | undefined; taught?: readonly TaughtRule[] | undefined } | null | undefined, url: string): Resume {
  const mine: FormResume = { ...withPageAnswers(resume, known?.siteAnswers, url), ...(known?.taught?.length ? { taught: known.taught } : {}) };
  const told = new Set(mine.customAnswers.map((a) => askKey(a.question)));
  const any = (known?.commonAnswers ?? []).filter((a) => a.auto).flatMap((a) => wordings(a).filter((w) => !told.has(askKey(w)) && told.add(askKey(w))).map((question) => ({ question, answer: a.answer })));
  return any.length === 0 ? mine : { ...mine, customAnswers: [...mine.customAnswers, ...any] };
}
