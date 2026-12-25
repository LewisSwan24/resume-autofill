// The next box that still needs the applicant: a required one left empty, or one the page refuses. From the keyboard,
// again and again, until there are none.
import { browser } from 'wxt/browser';
import { checkTab, focusChecked } from './pageCheck';

/** Where the last press went, per tab. Gone with the worker, and then it starts from the top. */
const last = new Map<number, string>();
const SAID_MS = 2500;

/** A word on the toolbar button of this tab, which then shows what it showed before. */
async function say(tabId: number, text: string): Promise<void> {
  await browser.action?.setBadgeText?.({ tabId, text });
  setTimeout(() => void browser.action?.setBadgeText?.({ tabId, text: null as unknown as string })?.catch?.(() => undefined), SAID_MS);
}

export async function goToNextBox(tabId: number): Promise<void> {
  const boxes = (await checkTab(tabId))?.filter((b) => b.state !== 'ok');
  if (!boxes) return say(tabId, '?');
  const keyOf = (b: (typeof boxes)[number]) => `${b.frameId}:${b.id}`;
  const at = boxes.findIndex((b) => keyOf(b) === last.get(tabId));
  // Going round: what comes after the last one, then from the top.
  for (const box of [...boxes.slice(at + 1), ...boxes.slice(0, at + 1)]) {
    if (!(await focusChecked(tabId, box.frameId, box.id))) continue;
    last.set(tabId, keyOf(box));
    return say(tabId, String(boxes.length));
  }
  last.delete(tabId);
  return say(tabId, '✓');
}

export function forgetNextBox(tabId: number): void {
  last.delete(tabId);
}
