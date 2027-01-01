// Short questions that fills found no answer to, written down so that they can be answered in one sitting before the next
// form. Only when the applicant switched it on: the words of the question and how often it was met. Pure.
import { z } from 'zod';
import type { FieldReport } from '../engine/types';
import { rowsToAsk } from '../editor/askOnce';
import { askKey } from './askKey';
import { COMMON_QUESTION_MAX, canBeCommon, type CommonAnswer } from './commonAnswers';
import { answeredBefore } from './elsewhere';
import { isWrittenQuestion } from './openQuestions';
import { alike, hasSubject } from './sameQuestion';
import type { SiteAnswer } from './siteAnswers';

export const ASKED_SHORT_MAX = 100;
/** Not met again for this long: it goes. */
export const ASKED_SHORT_DAYS = 90;

export const AskedShortSchema = z.object({
  question: z.string().min(1).max(COMMON_QUESTION_MAX),
  times: z.number().int().min(1).max(9999),
  at: z.number().int().nonnegative(),
});
export type AskedShort = z.infer<typeof AskedShortSchema>;

/** Null: not switched on. */
export function readAskedShort(raw: unknown, now: number): AskedShort[] | null {
  if (!Array.isArray(raw)) return null;
  return raw
    .flatMap((x) => {
      const one = AskedShortSchema.safeParse(x);
      return one.success && now - one.data.at <= ASKED_SHORT_DAYS * 86_400_000 ? [one.data] : [];
    })
    .slice(0, ASKED_SHORT_MAX);
}

/** What a fill left empty and one answer could serve for many employers. A name met twice on the page is about two things. */
export function shortQuestionsLeft(fields: readonly FieldReport[]): string[] {
  const count = new Map<string, number>();
  for (const f of fields) count.set(askKey(f.label), (count.get(askKey(f.label)) ?? 0) + 1);
  return rowsToAsk(fields)
    .filter((f) => f.fieldKey === null && count.get(askKey(f.label)) === 1)
    .map((f) => f.label.replace(/\s+/g, ' ').replace(/^[*＊\s]+|[*＊:：\s]+$/g, '').trim())
    .filter((q) => canBeCommon(q) && (!isWrittenQuestion(q) || hasSubject(q)));
}

/** One line for each question, however it was put; what was met last comes first. */
export function noteAsked(list: readonly AskedShort[], questions: readonly string[], now: number): AskedShort[] {
  let out = [...list];
  for (const question of questions) {
    const before = out.find((q) => alike(q.question, question));
    const next = { question: before?.question ?? question, times: Math.min(9999, (before?.times ?? 0) + 1), at: now };
    out = [next, ...out.filter((q) => q !== before)];
  }
  return out.slice(0, ASKED_SHORT_MAX);
}

export const dropAsked = (list: readonly AskedShort[], questions: readonly string[]): AskedShort[] => {
  const gone = new Set(questions.map(askKey));
  return list.filter((q) => !gone.has(askKey(q.question)));
};

/** Without those answered since; what most forms asked comes first. */
export const stillAsked = (list: readonly AskedShort[], known: { commonAnswers?: readonly CommonAnswer[] | undefined; siteAnswers?: readonly SiteAnswer[] | undefined }): AskedShort[] =>
  list.filter((q) => !answeredBefore(q.question, known, null)).sort((a, b) => b.times - a.times || b.at - a.at);
