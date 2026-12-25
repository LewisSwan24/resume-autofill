// Every question interviewers have asked, over all applications: what comes up again, and which of them the applicant
// has an answer to by now. Pure.
import { matchAnswers, type SavedAnswer } from '../library';
import type { ApplicationRecord } from '../tracker/schema';

export interface BankedQuestion {
  question: string;
  /** Who asked, the latest first. */
  companies: string[];
  times: number;
  /** The day it was last asked. */
  last: string;
  /** What was said, or would be said next time: the latest note that says anything. */
  note: string;
  /** The answer library has one to this very question, or to one much like it. */
  answered: boolean;
}

const keyOf = (question: string): string => question.normalize('NFKC').replace(/[\s\p{P}\p{S}]+/gu, '').toLowerCase();

/** What is still without an answer first, then what is asked most. */
export function questionBank(records: readonly ApplicationRecord[], library: readonly SavedAnswer[]): BankedQuestion[] {
  const asked = records
    .flatMap((r) => (r.events ?? []).flatMap((e) => (e.asked ?? []).map((a) => ({ question: a.question.trim(), note: a.note.trim(), company: r.company || r.host, date: e.date }))))
    .filter((a) => a.question)
    .sort((a, b) => b.date.localeCompare(a.date));
  const bank = new Map<string, BankedQuestion>();
  for (const a of asked) {
    const key = keyOf(a.question);
    const known = bank.get(key);
    if (!known) {
      const answered = matchAnswers(a.question, library, { limit: 1 }).some((m) => m.why !== 'topic');
      bank.set(key, { question: a.question, companies: [a.company], times: 1, last: a.date, note: a.note, answered });
      continue;
    }
    known.times++;
    if (!known.companies.includes(a.company)) known.companies.push(a.company);
    known.note ||= a.note;
  }
  return [...bank.values()].sort((a, b) => Number(a.answered) - Number(b.answered) || b.times - a.times || b.last.localeCompare(a.last));
}
