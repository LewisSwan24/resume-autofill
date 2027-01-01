/// <reference types="chrome" />
// A record tells which version of the resume was used, with the extension loaded, and saves that version as a file.
import { readFile } from 'node:fs/promises';
import mammoth from 'mammoth';
import { expect, test } from './fixtures';
import { waitForSeed } from './helpers';
import { shots } from './shots';

for (const lang of ['zh', 'en'] as const) {
  test(`which resume a company got, and what has changed since (${lang})`, async ({ context, serviceWorker, extensionId }) => {
    test.setTimeout(120_000);
    const zh = lang === 'zh';
    await waitForSeed(serviceWorker);
    await serviceWorker.evaluate(async (uiLanguage) => {
      const DAY = 86_400_000;
      const at = Date.now() - 10 * DAY;
      type Kept = { id: string; title: string; updatedAt: number; contact: object; skills: object[]; work: { position: string }[] };
      const { profile } = (await chrome.storage.local.get('profile')) as { profile: { resumes: Kept[]; settings: object } };
      const old = profile.resumes[0]!;
      const now = { ...old, updatedAt: at + 5 * DAY, contact: { ...old.contact, phone: '13911114444' }, work: old.work.map((w, i) => (i === 0 ? { ...w, position: '平台开发实习生' } : w)) };
      const record = (id: string, company: string, filledAt: number) => ({
        id, url: `https://jobs.example.com/${id}`, host: 'jobs.example.com', company, companyGuessed: false, position: '后端开发工程师', status: 'submitted', statusAt: at, remind: false, notes: '', createdAt: at, openedAt: at, updatedAt: at,
        history: [{ at: filledAt, resumeId: old.id, variantId: old.id, variantTitle: old.title, filled: 20, attention: 0, skipped: 0, undone: false }],
      });
      await chrome.storage.local.set({
        profile: { ...profile, resumes: [now, ...profile.resumes.slice(1)], settings: { ...profile.settings, uiLanguage } },
        resumeHistory: [{ id: 'v1', resumeId: old.id, at: at - DAY, kept: at + 2 * DAY, resume: { ...old, updatedAt: at - DAY } }],
        extensionTracker: [record('one', '北辰海洋科技', at), record('two', '青禾银行', at + 3 * DAY), record('three', '云帆物流', at + 6 * DAY)],
      });
    }, lang);
    const page = await context.newPage();
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`chrome-extension://${extensionId}/options.html`);
    await page.getByRole('tab', { name: zh ? /投递记录/ : /Applications/ }).click();
    const look = async (company: string) => {
      const item = page.getByRole('listitem').filter({ hasText: company }).last();
      await item.getByRole('button', { name: new RegExp(company) }).first().click();
      await item.locator('summary', { hasText: zh ? '投的是哪版简历' : 'Which resume they got' }).click();
      return item;
    };
    const one = await look('北辰海洋科技');
    await expect(one.getByText(zh ? /那以后改过 2 处/ : /Changed since: 2/)).toBeVisible();
    await expect(one.getByText(zh ? '现在：13911114444' : 'Now: 13911114444')).toBeVisible();
    await shots(page, `usedver-${lang}`, [['narrow', 420], ['wide', 1280]]);
    const [download] = await Promise.all([page.waitForEvent('download'), one.getByRole('button', { name: zh ? '存下当时那一版（Word）' : 'Save that version (Word)' }).click()]);
    const { value } = await mammoth.extractRawText({ buffer: await readFile(await download.path()) });
    expect(value).not.toContain('平台开发实习生');
    expect(value).not.toContain('13911114444');
    // Between the kept version and the one of now: not known, and not guessed.
    await expect((await look('青禾银行')).getByText(zh ? /说不准是哪一版/ : /cannot be told/)).toBeVisible();
    await expect((await look('云帆物流')).getByText(zh ? '那以后没有改过，和现在这份一样。' : 'It has not changed since.')).toBeVisible();
  });
}
