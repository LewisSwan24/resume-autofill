// Practising out loud before an interview: which question comes next, and how each one went by the applicant's own word.
// Nothing is recorded but that word, the day and how long the answer took. Pure.
import { PRACTICE_MAX, type PracticeLevel, type PracticeMark } from '../tracker/schema';
import type { InterviewSheet } from './sheet';

export interface PracticeCard {
  question: string;
  /** What was written for it before, to compare with afterwards. */
  answer: string;
  /** Who asked it, when it comes from a real interview. */
  company: string;
  mark: PracticeMark | null;
}

const keyOf = (question: string): string => question.replace(/[\s\p{P}]+/gu, '').toLowerCase();
const ORDER: Record<PracticeLevel, number> = { again: 0, close: 1, good: 2 };

/** Never practised first, then what went badly, then the longest ago. */
export function practiceDeck(sheet: InterviewSheet, marks: readonly PracticeMark[] | undefined): PracticeCard[] {
  const byKey = new Map((marks ?? []).map((m) => [keyOf(m.question), m]));
  const seen = new Set<string>();
  const cards: PracticeCard[] = [];
  const add = (question: string, answer: string, company: string) => {
    const key = keyOf(question);
    if (!key || seen.has(key)) return;
    seen.add(key);
    cards.push({ question, answer, company, mark: byKey.get(key) ?? null });
  };
  for (const q of sheet.questions) add(q.question, q.answer?.answer ?? '', '');
  for (const q of sheet.likely) add(q.question, q.answer?.answer ?? '', '');
  for (const round of sheet.rounds) for (const a of round.asked ?? []) add(a.question, a.note, '');
  for (const a of sheet.asked) add(a.question, a.note, a.company);
  return cards
    .map((card, i) => ({ card, i }))
    .sort((a, b) => {
      const [x, y] = [a.card.mark, b.card.mark];
      if (!x || !y) return x ? 1 : y ? -1 : a.i - b.i;
      return ORDER[x.level] - ORDER[y.level] || x.at - y.at;
    })
    .map((x) => x.card);
}

/** One mark for each question: the latest. */
export function withMark(marks: readonly PracticeMark[] | undefined, mark: PracticeMark): PracticeMark[] {
  const key = keyOf(mark.question);
  return [...(marks ?? []).filter((m) => keyOf(m.question) !== key), mark].slice(-PRACTICE_MAX);
}

export const countGood = (cards: readonly PracticeCard[]): number => cards.filter((c) => c.mark?.level === 'good').length;

export const clockOf = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
/** Longer than this and an interviewer stops listening. */
export const LONG_ANSWER_S = 150;
