// Changes to the list of saved answers. Pure: each returns a new list.
import { normalizeLabel } from '../dictionary/normalize';
import type { Resume } from '../schema/resume';
import { ANSWER_MAX, ANSWER_TAGS_MAX, ANSWERS_MAX, QUESTION_MAX, type SavedAnswer } from './schema';

const newId = (): string => `a-${globalThis.crypto.randomUUID()}`;

export interface AnswerInput {
  question: string;
  answer: string;
  tags?: readonly string[];
  company?: string;
}

const tidyTags = (tags: readonly string[]): string[] => [...new Set(tags.map((t) => t.trim().slice(0, 30)).filter(Boolean))].slice(0, ANSWER_TAGS_MAX);

const sameQuestion = (a: Pick<SavedAnswer, 'question' | 'company'>, question: string, company: string): boolean =>
  normalizeLabel(a.question) === normalizeLabel(question) && a.company.trim().toLowerCase() === company.trim().toLowerCase();

/** Save an answer. The same question for the same company is one answer, so it is replaced. */
export function keepAnswer(list: readonly SavedAnswer[], input: AnswerInput, now = Date.now()): SavedAnswer[] {
  const question = input.question.trim().slice(0, QUESTION_MAX);
  const answer = input.answer.trim().slice(0, ANSWER_MAX);
  const company = (input.company ?? '').trim().slice(0, 80);
  if (!question || !answer) return [...list];
  const old = list.find((a) => sameQuestion(a, question, company));
  if (old) return list.map((a) => (a === old ? { ...a, answer, tags: tidyTags([...a.tags, ...(input.tags ?? [])]), updatedAt: now } : a));
  const made: SavedAnswer = { id: newId(), question, answer, tags: tidyTags(input.tags ?? []), company, createdAt: now, updatedAt: now, uses: 0 };
  return [made, ...list].slice(0, ANSWERS_MAX);
}

export function editAnswer(list: readonly SavedAnswer[], id: string, input: AnswerInput, now = Date.now()): SavedAnswer[] {
  return list.map((a) =>
    a.id === id
      ? { ...a, question: input.question.trim().slice(0, QUESTION_MAX), answer: input.answer.trim().slice(0, ANSWER_MAX), tags: tidyTags(input.tags ?? a.tags), company: (input.company ?? a.company).trim().slice(0, 80), updatedAt: now }
      : a,
  );
}

export const dropAnswer = (list: readonly SavedAnswer[], id: string): SavedAnswer[] => list.filter((a) => a.id !== id);

export const usedAnswer = (list: readonly SavedAnswer[], id: string, now = Date.now()): SavedAnswer[] =>
  list.map((a) => (a.id === id ? { ...a, uses: a.uses + 1, usedAt: now } : a));

/** The questions and answers each resume carries, as saved answers; those already in the list are left out. */
export function answersInResumes(resumes: readonly Resume[], list: readonly SavedAnswer[]): AnswerInput[] {
  const out: AnswerInput[] = [];
  for (const r of resumes) {
    for (const { question, answer } of r.customAnswers) {
      if (!question.trim() || !answer.trim()) continue;
      if (list.some((a) => sameQuestion(a, question, '')) || out.some((a) => normalizeLabel(a.question) === normalizeLabel(question))) continue;
      out.push({ question, answer });
    }
  }
  return out;
}

/** Two devices' lists: every answer of both, and the newer writing of one that both have. */
export function mergeAnswers(mine: readonly SavedAnswer[], theirs: readonly SavedAnswer[]): SavedAnswer[] {
  const byId = new Map(mine.map((a) => [a.id, a]));
  for (const a of theirs) {
    const own = byId.get(a.id) ?? [...byId.values()].find((m) => sameQuestion(m, a.question, a.company));
    if (!own) byId.set(a.id, a);
    else if (a.updatedAt > own.updatedAt) byId.set(own.id, { ...a, id: own.id, uses: Math.max(a.uses, own.uses) });
  }
  return [...byId.values()].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, ANSWERS_MAX);
}

export const tagsIn = (list: readonly SavedAnswer[]): { tag: string; count: number }[] => {
  const counts = new Map<string, number>();
  for (const a of list) for (const tag of a.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  return [...counts].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
};
