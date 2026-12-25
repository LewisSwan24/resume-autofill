// The keyboard shortcuts of the manifest: fill the page in front, open the side panel, go to the next box to fill in.
import { browser } from 'wxt/browser';
import { runFillRequest } from './fill';
import { goToNextBox } from './nextBox';

export function registerShortcuts(): void {
  browser.commands?.onCommand?.addListener((command, tab) => {
    const tabId = tab?.id;
    if (tabId === undefined) return;
    if (command === 'open-panel') {
      // No `await` before this call: it needs the key press.
      browser.sidePanel?.open?.({ tabId })?.catch(() => undefined);
    } else if (command === 'fill-page') {
      // The same as the button on the page: a preview first when the applicant wants one.
      void runFillRequest(tabId).catch(() => undefined);
    } else if (command === 'next-box') {
      void goToNextBox(tabId).catch(() => undefined);
    }
  });
}
