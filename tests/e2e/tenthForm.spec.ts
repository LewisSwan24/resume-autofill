/// <reference types="chrome" />
// The tenth form: what another employer asked in the same words is offered with the answer of that time. It goes into the
// list when pressed, to the page with the list, and never by the fill.
import { expect, test } from './fixtures';
import { fillFixture, waitForSeed } from './helpers';
import { shots } from './shots';

for (const lang of ['zh', 'en'] as const) {
  test(`an answer given to another employer is offered, never written by the fill (${lang})`, async ({ context, serviceWorker, extensionId }) => {
    const zh = lang === 'zh';
    const [q, no, yes] = zh ? ['能否接受轮换安排', '不能接受', '可以接受'] : ['Can you stand near loud machines', 'No, I cannot', 'Yes, I can'];
    const code = zh ? '每天通勤大概几分钟' : 'Minutes of your daily commute';
    await waitForSeed(serviceWorker);
    await serviceWorker.evaluate(
      async ([uiLanguage, asked, answer, line]) => {
        const { profile } = (await chrome.storage.local.get('profile')) as { profile: Record<string, unknown> };
        const at = Date.UTC(2026, 10, 3);
        const siteAnswers = [
          { site: 'a.example.com', question: asked, answer, at },
          { site: 'b.example.com', question: line, answer: '40', at },
        ];
        await chrome.storage.local.set({ profile: { ...profile, siteAnswers, settings: { ...(profile.settings as object), uiLanguage } } });
      },
      [lang, q, no, code] as const,
    );
    const { page, tabId } = await fillFixture(context, serviceWorker, zh ? 'questions-zh' : 'native', zh ? 'zh-CN' : 'en-AU', {
      beforeFill: async (p) => {
        await p.evaluate(
          ([asked, y, n, line]) => {
            (document.getElementById('application') ?? document.querySelector('form'))!.insertAdjacentHTML(
              'beforeend',
              `<div><label for="raf-shift">${asked}</label><select id="raf-shift"><option value="">--</option><option value="1">${y}</option><option value="2">${n}</option></select></div>
               <div><label for="raf-line">${line}</label><input id="raf-line"></div>`,
            );
          },
          [q, yes, no, code] as const,
        );
        return { snapshot: {}, readings: {}, coverage: {} };
      },
    });
    await expect(page.locator('#raf-shift')).toHaveValue('');
    await expect(page.locator('#raf-line')).toHaveValue('');
    const panel = await context.newPage();
    await panel.setViewportSize({ width: 380, height: 900 });
    await panel.goto(`chrome-extension://${extensionId}/sidepanel.html?tabId=${tabId}`);
    const card = panel.getByRole('region', { name: zh ? '缺的一次答完' : 'Answer the rest here' });
    await card.getByRole('button', { name: zh ? '一次答完' : 'Answer them here' }).click();
    await expect(card.getByText(zh ? `a.example.com 答的是「${no}」` : `On a.example.com`)).toBeVisible();
    await expect(card.getByLabel(q, { exact: true })).toHaveValue('');
    await shots(panel, `tenth-${lang}`, [['side', 380]]);
    await card.getByRole('button', { name: new RegExp(`^${zh ? '用这个' : 'Use this'} ${q}`) }).click();
    await expect(card.getByLabel(q, { exact: true })).toHaveValue(no);
    await expect(page.locator('#raf-shift')).toHaveValue('');
    await card.getByRole('button', { name: zh ? '填进网页（1）' : 'Fill in (1)' }).click();
    await expect(page.locator('#raf-shift')).toHaveValue('2');
    await expect(page.locator('#raf-line')).toHaveValue('');
  });
}
