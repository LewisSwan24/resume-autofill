/// <reference types="chrome" />
// Chrome Web Store screenshots (`pnpm store:screenshots`): 1280 × 800 PNGs, Chinese and English, light and dark, of the
// extension on the synthetic fixtures with the sample the extension seeds itself (a made-up person, made-up schools and companies). Written to
// store/screenshots/, which is gitignored: upload them by hand. Not an assertion suite.
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { BrowserContext, Page, Worker } from '@playwright/test';
import { expect, test } from '../e2e/fixtures';
import { accessibleNames, fillFixture, waitForSeed } from '../e2e/helpers';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'store', 'screenshots');
const SIZE = { width: 1280, height: 800 };
/** The side panel's width in the store picture, beside the page it reports on. */
const PANEL_WIDTH = 400;
const SCHEMES = ['light', 'dark'] as const;
type Scheme = (typeof SCHEMES)[number];
/** One set per store listing language: the interface, the sample resume and a fixture in that language. */
const LANGUAGES = [
  { lang: 'zh', locale: 'zh-CN', fixture: 'antd', browserLang: 'zh-CN' },
  { lang: 'en', locale: 'en-AU', fixture: 'native', browserLang: 'en-US' },
] as const;

async function setInterfaceLanguage(worker: Worker, lang: 'zh' | 'en'): Promise<void> {
  await worker.evaluate(async (uiLanguage) => {
    const { profile } = (await chrome.storage.local.get('profile')) as { profile: { settings: Record<string, unknown> } };
    profile.settings = { ...profile.settings, uiLanguage };
    await chrome.storage.local.set({ profile });
  }, lang);
}

mkdirSync(OUT, { recursive: true });
const out = (name: string): string => path.join(OUT, name);

async function settle(page: Page): Promise<void> {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
}

async function open(context: BrowserContext, scheme: Scheme, url: string, size: { width: number; height: number }): Promise<Page> {
  const page = await context.newPage();
  await page.emulateMedia({ colorScheme: scheme });
  await page.setViewportSize(size);
  await page.goto(url);
  return page;
}

/** Two shots side by side in one 1280 × 800 picture: the page, then the side panel. */
async function sideBySide(context: BrowserContext, scheme: Scheme, left: Buffer, right: Buffer, file: string): Promise<void> {
  const page = await open(context, scheme, 'about:blank', SIZE);
  const src = (png: Buffer) => `data:image/png;base64,${png.toString('base64')}`;
  await page.setContent(
    `<body style="margin:0;display:flex;background:${scheme === 'dark' ? '#1c1c1f' : '#ffffff'}">` +
      `<img src="${src(left)}" width="${SIZE.width - PANEL_WIDTH}" height="${SIZE.height}">` +
      `<img src="${src(right)}" width="${PANEL_WIDTH}" height="${SIZE.height}" style="border-left:1px solid #8a8a8e">` +
      `</body>`,
  );
  await page.waitForFunction(() => Array.from(document.images).every((i) => i.complete));
  await page.screenshot({ path: out(file) });
  await page.close();
}

for (const { lang, locale, fixture, browserLang } of LANGUAGES) {
test.describe(`${lang}`, () => {
test.use({ browserLang });
for (const scheme of SCHEMES) {
  test(`store screenshots (${lang}, ${scheme})`, async ({ context, serviceWorker, extensionId }) => {
    for (const page of context.pages()) await page.emulateMedia({ colorScheme: scheme });
    context.on('page', (page) => void page.emulateMedia({ colorScheme: scheme }));
    await waitForSeed(serviceWorker, { keepSeed: true });
    await setInterfaceLanguage(serviceWorker, lang);

    // 1. A filled form with the summary card open.
    const filled = await fillFixture(context, serviceWorker, fixture, locale, { keepSeed: true });
    await filled.page.setViewportSize(SIZE);
    await expect
      .poll(async () => (await accessibleNames(filled.page)).some((n) => /^(Autofill result|填写结果)$/.test(n)), { timeout: 15_000 })
      .toBe(true);
    await filled.page.mouse.move(5, 5);
    await settle(filled.page);
    await filled.page.screenshot({ path: out(`extension-${lang}-1-filled-${scheme}.png`) });

    // 2. The same page beside its side panel report.
    await filled.page.setViewportSize({ width: SIZE.width - PANEL_WIDTH, height: SIZE.height });
    await settle(filled.page);
    const left = await filled.page.screenshot();
    const panel = await open(context, scheme, `chrome-extension://${extensionId}/sidepanel.html?tabId=${filled.tabId}`, {
      width: PANEL_WIDTH,
      height: SIZE.height,
    });
    await expect(panel.getByRole('listitem').first()).toBeVisible();
    await panel.mouse.move(PANEL_WIDTH - 1, SIZE.height - 1);
    await settle(panel);
    await sideBySide(context, scheme, left, await panel.screenshot(), `extension-${lang}-2-report-${scheme}.png`);
    await panel.close();
    await filled.page.close();

    // 3. The resume editor.
    const options = await open(context, scheme, `chrome-extension://${extensionId}/options.html`, SIZE);
    await expect(options.getByRole('heading', { level: 1 }).first()).toBeVisible();
    await settle(options);
    await options.screenshot({ path: out(`extension-${lang}-3-editor-${scheme}.png`) });
    await options.close();

    // 4. The help page at its privacy section.
    const help = await open(context, scheme, `chrome-extension://${extensionId}/help.html#privacy`, SIZE);
    await expect(help.getByRole('region').first()).toBeVisible();
    await help.locator('#privacy').scrollIntoViewIfNeeded();
    await settle(help);
    await help.screenshot({ path: out(`extension-${lang}-4-privacy-${scheme}.png`) });
    await help.close();
  });
}
});
}
