/// <reference types="chrome" />
// Short questions, answered once: what one form left open is noted (only when switched on), answered on the settings page, and
// used on the next form: word for word by the fill where that was ticked, in other words only when pressed.
import { expect, test } from './fixtures';
import { fillFixture, waitForSeed } from './helpers';
import { shots } from './shots';

const TEXT = {
  zh: {
    fixture: 'questions-zh', locale: 'zh-CN', library: '答案库', book: /^常答的短问题/, note: '填完表后，记下没答上的短问题', save: '存好答了的（2）', place: '先放好以前的答案', fill: '填进网页（1）', card: '缺的一次答完',
    smoke: '是否吸烟', smokeAgain: '您是否抽烟', no: '不会', options: ['是', '否'], commute: '通勤时间多久', auto: '「通勤时间多久」问得一字不差就直接填', asked: '那次问的是「是否吸烟」',
  },
  en: {
    fixture: 'native', locale: 'en-AU', library: 'Answers', book: /^Common short questions/, note: 'After a fill, note short questions left unanswered', save: 'Save the answered ones (2)', place: 'Start from my earlier answers', fill: 'Fill in (1)', card: 'Answer the rest here',
    smoke: 'Do you smoke?', smokeAgain: 'Are you a smoker?', no: 'No, I do not', options: ['Yes', 'No'], commute: 'How long is your commute?', auto: 'Fill in “How long is your commute?” when asked word for word', asked: 'It was asked as “Do you smoke?”',
  },
} as const;

for (const lang of ['zh', 'en'] as const) {
  test(`a short question is answered once for every form (${lang})`, async ({ context, serviceWorker, extensionId }) => {
    const x = TEXT[lang];
    await waitForSeed(serviceWorker);
    await serviceWorker.evaluate(async (uiLanguage) => {
      const { profile } = (await chrome.storage.local.get('profile')) as { profile: Record<string, unknown> };
      await chrome.storage.local.set({ profile: { ...profile, settings: { ...(profile.settings as object), uiLanguage } } });
    }, lang);
    const add = (html: string) => async (p: import('@playwright/test').Page) => {
      await p.evaluate((more) => (document.getElementById('application') ?? document.querySelector('form'))!.insertAdjacentHTML('beforeend', more), html);
      return { snapshot: {}, readings: {}, coverage: {} };
    };
    const line = (id: string, label: string) => `<div><label for="${id}">${label}</label><input id="${id}"></div>`;
    const notes = () => serviceWorker.evaluate(async () => ((await chrome.storage.local.get('askedShort')) as { askedShort?: { question: string }[] }).askedShort?.map((q) => q.question));

    const options = await context.newPage();
    await options.setViewportSize({ width: 1280, height: 900 });
    await options.goto(`chrome-extension://${extensionId}/options.html#library`);
    const tab = options.getByRole('tab', { name: x.library, exact: true }).or(options.getByRole('button', { name: x.library, exact: true })).first();
    await tab.click();
    await options.getByText(x.book).click();
    expect(await notes()).toBeUndefined();
    // Ticked once it is stored, a moment after the click.
    await options.getByLabel(x.note).click();
    await expect(options.getByLabel(x.note)).toBeChecked();

    const first = await fillFixture(context, serviceWorker, x.fixture, x.locale, { beforeFill: add(line('raf-a', x.smoke) + line('raf-b', x.commute)) });
    await expect(first.page.locator('#raf-a')).toHaveValue('');
    const panel = await context.newPage();
    await panel.setViewportSize({ width: 380, height: 900 });
    await panel.goto(`chrome-extension://${extensionId}/sidepanel.html?tabId=${first.tabId}`);
    await expect.poll(async () => (await notes())?.filter((q) => q.startsWith(x.smoke.slice(0, 8)) || q.startsWith(x.commute.slice(0, 5))).length).toBe(2);
    await panel.close();
    await first.page.close();

    await options.bringToFront();
    await options.getByLabel(x.smoke, { exact: true }).fill(x.no);
    await options.getByLabel(x.commute, { exact: true }).fill('40');
    await shots(options, `common-asked-${lang}`, [['phone', 390], ['desk', 1280]]);
    await options.getByRole('button', { name: x.save }).click();
    await options.getByLabel(x.auto).check();
    await shots(options, `common-book-${lang}`, [['phone', 390], ['desk', 1280]]);

    const list = `<div><label for="raf-c">${x.smokeAgain}</label><select id="raf-c"><option value="">--</option>${x.options.map((o, i) => `<option value="${i + 1}">${o}</option>`).join('')}</select></div>`;
    const next = await fillFixture(context, serviceWorker, x.fixture, x.locale, { beforeFill: add(list + line('raf-b', x.commute)) });
    await expect(next.page.locator('#raf-b')).toHaveValue('40');
    await expect(next.page.locator('#raf-c')).toHaveValue('');
    const again = await context.newPage();
    await again.setViewportSize({ width: 380, height: 900 });
    await again.goto(`chrome-extension://${extensionId}/sidepanel.html?tabId=${next.tabId}`);
    const card = again.getByRole('region', { name: x.card });
    await card.getByRole('button', { name: x.place }).click();
    await expect(card.getByLabel(x.smokeAgain, { exact: true })).toHaveValue(x.options[1]);
    await expect(card.getByText(x.asked)).toBeVisible();
    await expect(next.page.locator('#raf-c')).toHaveValue('');
    await shots(again, `common-card-${lang}`, [['side', 380]]);
    await card.getByRole('button', { name: x.fill }).click();
    await expect(next.page.locator('#raf-c')).toHaveValue('2');
  });
}
