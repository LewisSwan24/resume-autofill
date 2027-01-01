/// <reference types="chrome" />
// Changed once, done that way from then on: a box put otherwise, an option picked where the list had none, a box emptied.
// Kept only when ticked, followed on the next form, taken back on the settings page.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { fillFixture, waitForSeed } from './helpers';
import { shots } from './shots';

const TEXT = {
  zh: {
    fixture: 'questions-zh', locale: 'zh-CN', boxes: ['职位名称', '所学专业', '微信号'], to: '数据分析实习', options: ['工学', '理学'], read: '看看我填了什么', word: '照你说的留空', library: '答案库', list: /^记住的改法/, drop: '全部删除', again: /^重试 \d+ 格/, save: /^保存 \d+ 项/,
  },
  en: {
    fixture: 'native', locale: 'en-AU', boxes: ['Preferred name', 'Major', 'LinkedIn'], to: 'Zhiyuan', options: ['Engineering', 'Arts'], read: 'See what I typed', word: 'Left empty, as you asked', library: 'Answers', list: /^Changes to repeat/, drop: 'Delete all', again: /^Retry \(\d+\)/, save: /^Save \d+/,
  },
} as const;

for (const lang of ['zh', 'en'] as const) {
  test(`a change made after the fill is made again on the next form (${lang})`, async ({ context, serviceWorker, extensionId }) => {
    // Three forms filled, one after the other.
    test.setTimeout(90_000);
    const x = TEXT[lang];
    await waitForSeed(serviceWorker);
    await serviceWorker.evaluate(async (uiLanguage) => {
      const { profile } = (await chrome.storage.local.get('profile')) as { profile: any };
      await chrome.storage.local.set({ profile: { ...profile, settings: { ...profile.settings, uiLanguage } } });
    }, lang);
    const form = `<form id="raf-own"><div><label for="raf-1">${x.boxes[0]}</label><input id="raf-1"></div>
      <div><label for="raf-2">${x.boxes[1]}</label><select id="raf-2"><option value="">--</option><option value="1">${x.options[0]}</option><option value="2">${x.options[1]}</option></select></div>
      <div><label for="raf-3">${x.boxes[2]}</label><input id="raf-3"></div></form>`;
    const only = async (p: Page) => {
      await p.evaluate((html) => {
        document.querySelectorAll('form').forEach((f) => f.remove());
        document.body.insertAdjacentHTML('afterbegin', html);
      }, form);
      return { snapshot: {}, readings: {}, coverage: {} };
    };
    const first = await fillFixture(context, serviceWorker, x.fixture, x.locale, { beforeFill: only });
    await expect(first.page.locator('#raf-1')).not.toHaveValue('');
    await expect(first.page.locator('#raf-3')).not.toHaveValue('');
    await expect(first.page.locator('#raf-2')).toHaveValue('');
    await first.page.locator('#raf-1').fill(x.to);
    await first.page.locator('#raf-2').selectOption('1');
    await first.page.locator('#raf-3').fill('');

    const panel = await context.newPage();
    await panel.setViewportSize({ width: 380, height: 900 });
    await panel.goto(`chrome-extension://${extensionId}/sidepanel.html?tabId=${first.tabId}`);
    await panel.getByRole('button', { name: x.read }).click();
    const card = panel.locator('.raf-typed');
    await expect(card.locator('li')).toHaveCount(3);
    await expect(card.getByRole('checkbox', { checked: true })).toHaveCount(0);
    for (const c of await card.locator('li > label input[type=checkbox]').all()) await c.check();
    await shots(panel, `taught-card-${lang}`, [['side', 380]]);
    await panel.getByRole('button', { name: x.save }).click();
    await expect.poll(async () => serviceWorker.evaluate(async () => ((await chrome.storage.local.get('profile')) as { profile: any }).profile.taught?.length ?? 0)).toBe(3);
    await panel.close();
    await first.page.close();

    const next = await fillFixture(context, serviceWorker, x.fixture, x.locale, { beforeFill: only });
    await expect(next.page.locator('#raf-1')).toHaveValue(x.to);
    await expect(next.page.locator('#raf-2')).toHaveValue('1');
    await expect(next.page.locator('#raf-3')).toHaveValue('');
    const again = await context.newPage();
    await again.setViewportSize({ width: 380, height: 900 });
    await again.goto(`chrome-extension://${extensionId}/sidepanel.html?tabId=${next.tabId}`);
    await expect(again.getByText(x.word).first()).toBeVisible();
    // It is the way they want it: nothing to try again, nothing to add to the resume.
    await expect(again.getByText(x.again)).toHaveCount(0);
    await expect(again.locator('.raf-chip[data-group=nodata]')).toContainText(x.word);
    await shots(again, `taught-report-${lang}`, [['side', 380]]);
    await again.close();
    await next.page.close();

    const options = await context.newPage();
    await options.setViewportSize({ width: 1280, height: 900 });
    await options.goto(`chrome-extension://${extensionId}/options.html`);
    await options.getByRole('tab', { name: x.library, exact: true }).or(options.getByRole('button', { name: x.library, exact: true })).first().click();
    await options.getByText(x.list).click();
    await shots(options, `taught-list-${lang}`, [['phone', 390], ['desk', 1280]]);
    await options.getByRole('button', { name: x.drop }).click();
    const last = await fillFixture(context, serviceWorker, x.fixture, x.locale, { beforeFill: only });
    await expect(last.page.locator('#raf-1')).not.toHaveValue(x.to);
    await expect(last.page.locator('#raf-3')).not.toHaveValue('');
  });
}
