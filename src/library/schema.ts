// Answers the applicant has written once and may use again, shared by all resumes. Kept in the profile, so the vault,
// backups and moves between devices cover them as they do the resumes.
import { z } from 'zod';

export const ANSWERS_MAX = 500;
export const ANSWER_MAX = 8000;
export const QUESTION_MAX = 300;
export const ANSWER_TAGS_MAX = 12;

const cut = (max: number) => z.string().transform((s) => s.slice(0, max));

export const SavedAnswerSchema = z.object({
  id: z.string().min(1).max(64),
  question: cut(QUESTION_MAX),
  answer: cut(ANSWER_MAX),
  tags: z.array(cut(30)).default([]).transform((t) => t.slice(0, ANSWER_TAGS_MAX)),
  /** Written for one company: it names that company, so it is offered elsewhere only with a warning. */
  company: cut(80).default(''),
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
  /** The last time it went into a page, and how often. */
  usedAt: z.number().int().nonnegative().optional(),
  uses: z.number().int().nonnegative().default(0),
});

export type SavedAnswer = z.infer<typeof SavedAnswerSchema>;
