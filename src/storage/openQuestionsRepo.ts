// The questions fills left open, on this computer only.
import { browser } from 'wxt/browser';
import { dropQuestion, noteQuestions, readOpenQuestions, type OpenQuestion } from '../library/openQuestions';

export const OPEN_QUESTIONS_KEY = 'openQuestions';

export const loadOpenQuestions = async (): Promise<OpenQuestion[]> => readOpenQuestions((await browser.storage.local.get(OPEN_QUESTIONS_KEY))[OPEN_QUESTIONS_KEY]);

export async function addOpenQuestions(questions: readonly string[], host: string): Promise<void> {
  if (questions.length === 0) return;
  await browser.storage.local.set({ [OPEN_QUESTIONS_KEY]: noteQuestions(await loadOpenQuestions(), questions, host, Date.now()) });
}

export async function forgetOpenQuestion(question: string): Promise<void> {
  await browser.storage.local.set({ [OPEN_QUESTIONS_KEY]: dropQuestion(await loadOpenQuestions(), question) });
}
