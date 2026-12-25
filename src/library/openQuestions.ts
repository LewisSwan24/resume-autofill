// Questions a form asked that nothing here could answer: written down when a fill ends, so that they can be answered once
// at leisure and are ready for the next form. Only the question and the site, never what was typed on the page. Pure.
import { z } from 'zod';
import { matchAnswers } from './match';
import { QUESTION_MAX, type SavedAnswer } from './schema';
import { topicOf } from './topics';

export const OPEN_QUESTIONS_MAX = 60;

export const OpenQuestionSchema = z.object({
  question: z.string().min(1).max(QUESTION_MAX),
  /** The site that asked last. */
  host: z.string().max(260).default(''),
  at: z.number().int().nonnegative(),
  /** How many fills met it. */
  times: z.number().int().min(1).max(9999).default(1),
});
export type OpenQuestion = z.infer<typeof OpenQuestionSchema>;

export function readOpenQuestions(raw: unknown): OpenQuestion[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((x) => {
    const parsed = OpenQuestionSchema.safeParse(x);
    return parsed.success ? [parsed.data] : [];
  });
}

const keyOf = (question: string): string => question.normalize('NFKC').replace(/[\s\p{P}\p{S}]+/gu, '').toLowerCase();

/** Asks for words of one's own, not for a value: 请描述…, Why…?, Tell us about… */
const ASKS = /[?？]|^\s*(?:why|how|what|describe|explain|tell us|give (?:an|us)|please (?:describe|explain|tell|share|provide an))\b|请(?:您|你)?(?:简要|简单|详细)?(?:描述|说明|介绍|简述|谈谈|列举|阐述|分享)|(?:谈谈|说说|简述|如何看待|为什么|为何)/i;
/** A yes or no, a date, a number or a consent is the form's own business. */
const NOT_WORDS = /^\s*(?:do|does|did|are|is|have|has|will|would|can|could)\s+(?:you|your)\b|是否|有无|同意|声明|承诺|验证码|\b(?:agree|consent|acknowledge|captcha|how many|how much|which|when|what is your (?:name|email|phone|salary|expected|current|gpa|date))\b|多少|哪(?:一)?(?:天|年|个|些)|几(?:年|个|月)/i;

/** The label asks for the applicant's own words. */
export const isWrittenQuestion = (label: string): boolean => {
  const n = [...label].length;
  if (n < 4 || n > QUESTION_MAX || NOT_WORDS.test(label)) return false;
  return ASKS.test(label) || topicOf(label) !== null;
};

export interface AskedField {
  label: string;
  fieldKey: string | null;
  outcome: string;
}

/** The written questions a fill left open and the library has no answer to. */
export function questionsLeft(fields: readonly AskedField[], library: readonly SavedAnswer[]): string[] {
  const seen = new Set<string>();
  return fields
    .filter((f) => f.fieldKey === null && f.outcome !== 'filled')
    .map((f) => f.label.replace(/\s+/g, ' ').replace(/^[*＊\s]+|[*＊\s]+$/g, '').trim())
    .filter((label) => {
      const key = keyOf(label);
      if (!isWrittenQuestion(label) || seen.has(key) || matchAnswers(label, library, { limit: 1 }).length > 0) return false;
      seen.add(key);
      return true;
    });
}

/** The latest first. The same list when there is nothing new to note. */
export function noteQuestions(list: readonly OpenQuestion[], questions: readonly string[], host: string, now: number): OpenQuestion[] {
  if (questions.length === 0) return list as OpenQuestion[];
  const keys = new Set(questions.map(keyOf));
  const before = new Map(list.map((q) => [keyOf(q.question), q]));
  const asked = questions.map((question) => ({ question, host: host.slice(0, 260), at: now, times: Math.min(9999, (before.get(keyOf(question))?.times ?? 0) + 1) }));
  return [...asked, ...list.filter((q) => !keys.has(keyOf(q.question)))].slice(0, OPEN_QUESTIONS_MAX);
}

export const dropQuestion = (list: readonly OpenQuestion[], question: string): OpenQuestion[] => list.filter((q) => keyOf(q.question) !== keyOf(question));

/** Without those answered since; what several forms asked comes first. */
export const stillOpen = (list: readonly OpenQuestion[], library: readonly SavedAnswer[]): OpenQuestion[] =>
  list.filter((q) => matchAnswers(q.question, library, { limit: 1 }).length === 0).sort((a, b) => b.times - a.times || b.at - a.at);
