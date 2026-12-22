import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test as base, chromium, type BrowserContext, type Worker } from '@playwright/test';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
// RAF_EXT_DIR lets parallel workers test a private copy of the build output.
export const EXT = process.env.RAF_EXT_DIR
  ? path.resolve(process.env.RAF_EXT_DIR)
  : path.join(ROOT, '.output', 'chrome-mv3');

interface ExtensionFixtures {
  /** Chromium's own interface language (`--lang`), for pictures whose browser parts must match: unset keeps the machine's. */
  browserLang: string | undefined;
  context: BrowserContext;
  serviceWorker: Worker;
  extensionId: string;
}

export const test = base.extend<ExtensionFixtures>({
  browserLang: [undefined, { option: true }],
  // Extensions need a persistent context and the full (new-headless) Chromium,
  // not the headless shell: hence channel 'chromium'.
  context: async ({ headless, browserLang }, use) => {
    // RAF_CHROME names another Chrome to run in, such as the oldest one we promise. Its new headless mode has to be
    // asked for by hand: Playwright's own switch would start the old one, which has no extensions.
    const old = process.env.RAF_CHROME;
    const context = await chromium.launchPersistentContext('', {
      ...(old ? { executablePath: old } : { channel: 'chromium' }),
      // `headless` is Playwright's built-in option (false with --headed); HEADED=1 also forces a window.
      headless: headless && !process.env.HEADED && !old,
      args: [...(old ? ['--headless=new'] : []), `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, ...(browserLang ? [`--lang=${browserLang}`] : [])],
      ...(browserLang ? { locale: browserLang } : {}),
    });
    await use(context);
    await context.close();
  },
  serviceWorker: async ({ context }, use) => {
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
    // An old Chrome hands the worker over a moment before its extension API is there.
    await base.expect.poll(() => worker.evaluate(() => typeof chrome !== 'undefined' && !!chrome.storage?.local), { timeout: 10_000 }).toBe(true);
    await use(worker);
  },
  extensionId: async ({ serviceWorker }, use) => {
    // Worker URL: chrome-extension://<id>/background.js
    const id = new URL(serviceWorker.url()).host;
    await use(id);
  },
});

export const expect = test.expect;
