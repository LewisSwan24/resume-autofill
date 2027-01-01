// The short questions fills left open, on this computer only. The key is there while the applicant has it switched on;
// switching it off takes the list along.
import { browser } from 'wxt/browser';
import { dropAsked, noteAsked, readAskedShort, type AskedShort } from '../library/askedShort';

export const ASKED_SHORT_KEY = 'askedShort';

export const loadAskedShort = async (): Promise<AskedShort[] | null> => readAskedShort((await browser.storage.local.get(ASKED_SHORT_KEY))[ASKED_SHORT_KEY], Date.now());

export async function setAskedShortOn(on: boolean): Promise<void> {
  if (!on) return browser.storage.local.remove(ASKED_SHORT_KEY);
  if ((await loadAskedShort()) === null) await browser.storage.local.set({ [ASKED_SHORT_KEY]: [] });
}

export async function addAskedShort(questions: readonly string[]): Promise<void> {
  const list = questions.length === 0 ? null : await loadAskedShort();
  if (list) await browser.storage.local.set({ [ASKED_SHORT_KEY]: noteAsked(list, questions, Date.now()) });
}

export async function forgetAskedShort(questions: readonly string[]): Promise<void> {
  const list = await loadAskedShort();
  if (list) await browser.storage.local.set({ [ASKED_SHORT_KEY]: dropAsked(list, questions) });
}
