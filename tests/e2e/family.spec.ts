/// <reference types="chrome" />
// With the extension loaded: one message to ask the family what a form wants to know, their reply read back into the resume
// and onto the form; and a form file that is still there after its page was closed.
import type { Worker } from '@playwright/test';
import { docx, p, table } from '../unit/wordForm/make';
import { expect, test } from './fixtures';
import { fabBox, fillFixture, waitForSeed } from './helpers';
import { shots } from './shots';

const speak = (worker: Worker, uiLanguage: string) =>
  worker.evaluate(async (language) => {
    const { profile } = (await chrome.storage.local.get('profile')) as { profile: Record<string, unknown> };
    await chrome.storage.local.set({ profile: { ...profile, settings: { ...(profile.settings as object), uiLanguage: language } } });
  }, uiLanguage);
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

for (const lang of ['zh', 'en'] as const) {
  const zh = lang === 'zh';

  test(`what a page asks about the family is asked in one message, and the reply fills it in (${lang})`, async ({ context, serviceWorker, extensionId }) => {
    await waitForSeed(serviceWorker);
    await speak(serviceWorker, lang);
    const { page, tabId } = await fillFixture(context, serviceWorker, 'questions-zh', 'zh-CN', {
      beforeFill: async (at) => {
        await at.evaluate(() =>
          document.getElementById('application')!.insertAdjacentHTML(
            'beforeend',
            `<fieldset><legend>家庭成员</legend>
             ${[1, 2].map((n) => `<div class="member"><div><label for="raf-n${n}">成员姓名</label><input id="raf-n${n}"></div><div><label for="raf-r${n}">与本人关系</label><input id="raf-r${n}"></div>
             <div><label for="raf-u${n}">工作单位</label><input id="raf-u${n}"></div><div><label for="raf-p${n}">成员电话</label><input id="raf-p${n}"></div></div>`).join('')}</fieldset>`,
          ),
        );
        return { snapshot: {}, readings: {}, coverage: {} };
      },
    });
    await expect(page.locator('#raf-n2')).toHaveValue('王丽');
    await expect(page.locator('#raf-p2')).toHaveValue('');

    const panel = await context.newPage();
    await panel.setViewportSize({ width: 380, height: 900 });
    await panel.goto(`chrome-extension://${extensionId}/sidepanel.html?tabId=${tabId}`);
    const card = panel.getByRole('region', { name: zh ? '要问家里的' : 'Ask your family' });
    await card.getByRole('button', { name: zh ? '整理成一段话' : 'Write the message' }).click();
    // The father's number is in the resume, the mother's is not.
    await expect(card.locator('pre')).toHaveText(zh ? /妈妈\n电话：$/ : /Mum\nPhone:\s*$/);
    await expect(card.locator('pre')).not.toHaveText(/爸爸|Dad/);
    await card.getByRole('textbox').fill(zh ? '妈妈\n电话：13600136000\n在忙，晚点说' : 'Mum\nPhone: 13600136000\ntalk later');
    await card.getByRole('button', { name: zh ? '看看读到了什么' : 'See what it says' }).click();
    await expect(card.getByRole('listitem')).toHaveCount(1);
    await expect(card.getByText(zh ? /在忙，晚点说/ : /talk later/).last()).toBeVisible();
    await shots(panel, `family-${lang}`);
    const kept = () => serviceWorker.evaluate(async () => JSON.stringify((await chrome.storage.local.get('profile')).profile));
    expect(await kept()).not.toContain('13600136000');
    await card.getByRole('button', { name: zh ? '存进简历（1）' : 'Save to resume (1)' }).click();
    await expect.poll(kept).toContain('13600136000');
    await expect(card.getByRole('status')).toBeVisible();
    // The button on the page once more, as the card says.
    await page.bringToFront();
    const box = await fabBox(page);
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(page.locator('#raf-p2')).toHaveValue('13600136000');
    await expect(page.locator('#raf-p1')).toHaveValue('13900139000');
  });

  test(`a form file asks the family too, and is still there after the page was closed (${lang})`, async ({ context, serviceWorker, extensionId }) => {
    await waitForSeed(serviceWorker);
    await speak(serviceWorker, lang);
    const open = async () => {
      const page = await context.newPage();
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(`chrome-extension://${extensionId}/options.html`);
      await page.getByRole('tab', { name: /登记表|form file/ }).click();
      return page;
    };
    const disk = () => serviceWorker.evaluate(async () => JSON.stringify(await chrome.storage.local.get(['formDraft', 'formDraftFile'])));
    const page = await open();
    const body = p('应聘登记表') + table([['姓名', '', '报名序号', '']]) + p('家庭成员') + table([['姓名', '与本人关系', '出生年月', '工作单位'], ['', '', '', ''], ['', '', '', '']]);
    await page.locator('input[type=file][accept*=".docx"]').setInputFiles({ name: '应聘登记表.docx', mimeType: DOCX, buffer: Buffer.from(await docx(body)) });
    const ask = page.getByRole('region', { name: zh ? '要问家里的' : 'Ask your family' });
    await ask.getByRole('button').click();
    await ask.getByRole('textbox').fill(zh ? '爸爸\n出生年月：1970年4月\n妈妈\n出生年月：1972.8' : 'Dad\nMonth and year of birth: April 1970\nMum\nMonth and year of birth: Aug 1972');
    await ask.getByRole('button', { name: zh ? '看看读到了什么' : 'See what it says' }).click();
    await shots(page, `form-family-${lang}`, [['narrow', 420], ['wide', 1280]]);
    await ask.getByRole('button', { name: zh ? '存进简历（2）' : 'Save to resume (2)' }).click();
    const born = page.getByLabel(/出生年月/);
    await expect(born.first()).toHaveValue(/1970/);
    await expect(born.nth(1)).toHaveValue(/1972/);

    const stay = page.getByRole('checkbox', { name: zh ? /关掉页面也留着/ : /Keep it when I close/ });
    await expect(stay).not.toBeChecked();
    await page.getByLabel('报名序号', { exact: true }).fill('0042');
    expect(await disk()).toBe('{}');
    await stay.check();
    await expect.poll(disk).toContain('0042');
    await shots(page, `form-stay-${lang}`, [['narrow', 420], ['wide', 1280]]);
    await page.close();

    const again = await open();
    const waiting = again.getByRole('region', { name: zh ? '上次没填完的登记表' : 'A form you had not finished' });
    await expect(waiting.getByText(/应聘登记表\.docx/)).toBeVisible();
    await shots(again, `form-waiting-${lang}`, [['narrow', 420], ['wide', 1280]]);
    await waiting.getByRole('button', { name: zh ? '接着填' : 'Carry on' }).click();
    await expect(again.getByLabel('报名序号', { exact: true })).toHaveValue('0042');
    await expect(again.getByLabel('姓名', { exact: true }).first()).toHaveValue('林知远');
    await Promise.all([again.waitForEvent('download'), again.getByRole('button', { name: /保存填好的登记表|Save the filled form/ }).click()]);
    await expect.poll(disk).toBe('{}');
  });
}
