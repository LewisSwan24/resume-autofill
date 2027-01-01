/// <reference types="chrome" />
// A phone number inside a long answer is asked about before the answer is kept; a form that contradicts itself, and one
// filled before the resume was changed, are pointed out.
import { expect, test } from './fixtures';
import { fillFixture, fixtureUrl, waitForSeed } from './helpers';
import { shots } from './shots';

const ESSAY = 'I led a team of five and wrote most of its documents. I like to turn what we did into notes, and to go over them with the others.';

for (const lang of ['zh', 'en'] as const) {
  test(`long answers, contradictions and forms to fill again (${lang})`, async ({ context, serviceWorker, extensionId }) => {
    test.setTimeout(150_000);
    const zh = lang === 'zh';
    await waitForSeed(serviceWorker);
    await serviceWorker.evaluate(
      async ([url, uiLanguage]) => {
        const at = Date.now();
        const { profile } = (await chrome.storage.local.get('profile')) as { profile: Record<string, unknown> };
        const record = { id: 'now', url, host: new URL(url!).host, company: '北辰海洋科技', companyGuessed: false, position: '后端开发工程师', status: 'filling', statusAt: at, remind: false, notes: '', createdAt: at, openedAt: at, updatedAt: at, history: [] };
        await chrome.storage.local.set({ profile: { ...profile, settings: { ...(profile.settings as object), uiLanguage } }, extensionTracker: [record] });
      },
      [fixtureUrl('native'), lang] as const,
    );
    const { page, tabId } = await fillFixture(context, serviceWorker, 'native', 'en-AU');
    const essay = page.locator('textarea').last();
    await essay.fill(`${ESSAY} Call me on 0400 000 000 to talk.`);
    const panel = await context.newPage();
    await panel.setViewportSize({ width: 380, height: 900 });
    await panel.goto(`chrome-extension://${extensionId}/sidepanel.html?tabId=${tabId}`);
    const kept = () => serviceWorker.evaluate(async () => JSON.stringify(((await chrome.storage.local.get('extensionTracker')) as { extensionTracker: { sent?: unknown }[] }).extensionTracker[0]!.sent ?? null));
    const card = panel.getByRole('region', { name: zh ? '我填给对方的内容' : 'What I told them' });
    await card.getByRole('button', { name: zh ? '留一份答案' : 'Keep a copy' }).click();
    await expect(card.getByText(/Call me on 0400 000 000 to talk/)).toBeVisible();
    expect(await kept()).toBe('null');
    await card.scrollIntoViewIfNeeded();
    if (process.env.RAF_SHOTS) await card.screenshot({ path: `${process.env.RAF_SHOTS}/longask-${lang}.png` });
    await card.getByRole('button', { name: zh ? '去掉再存' : 'Take it out and keep' }).click();
    await expect.poll(kept).toContain(ESSAY);
    expect(await kept()).not.toContain('0400 000 000');

    // The page now says that something ended before it began.
    await page.locator('input[type=month]').nth(1).fill('2010-01');
    const check = panel.getByRole('region', { name: zh ? '提交前检查' : 'Check before you send' });
    await check.getByRole('button', { name: zh ? '检查这一页' : 'Check this page' }).click();
    await expect(check.getByText(zh ? /填的是 2010-01，比「.+」的 .+ 还早/ : /is 2010-01, before “.+” \(/)).toBeVisible();
    await expect(check.getByText(zh ? '这张表自己前后对不上：1 处' : 'Answers that contradict each other: 1')).toBeVisible();
    if (process.env.RAF_SHOTS) await check.screenshot({ path: `${process.env.RAF_SHOTS}/ownclash-${lang}.png` });

    // A form filled three days ago, and the resume changed yesterday.
    await serviceWorker.evaluate(async () => {
      const DAY = 86_400_000;
      const now = Date.now();
      type Kept = { id: string; title: string; contact: object };
      const { profile, extensionTracker } = (await chrome.storage.local.get(['profile', 'extensionTracker'])) as { profile: { resumes: Kept[] }; extensionTracker: object[] };
      const old = profile.resumes[0]!;
      const filled = { ...extensionTracker[0]!, id: 'old', url: 'https://jobs.example.com/b', host: 'jobs.example.com', company: '青禾银行', sent: undefined, history: [{ at: now - 3 * DAY, resumeId: old.id, variantId: old.id, variantTitle: old.title, filled: 20, attention: 0, skipped: 0, undone: false }] };
      await chrome.storage.local.set({
        profile: { ...profile, resumes: [{ ...old, updatedAt: now - DAY, contact: { ...old.contact, phone: '13911114444' } }, ...profile.resumes.slice(1)] },
        resumeHistory: [{ id: 'v1', resumeId: old.id, at: now - 9 * DAY, kept: now - DAY, resume: { ...old, updatedAt: now - 9 * DAY } }],
        extensionTracker: [...extensionTracker, filled],
      });
    });
    const options = await context.newPage();
    await options.setViewportSize({ width: 1280, height: 900 });
    await options.goto(`chrome-extension://${extensionId}/options.html`);
    await options.getByRole('tab', { name: zh ? /投递记录/ : /Applications/ }).click();
    const again = options.getByRole('region', { name: zh ? '改过简历，这几张还是旧内容' : 'Filled before you changed your resume' });
    await expect(again).toContainText('青禾银行');
    await expect(again).not.toContainText('北辰海洋科技');
    await shots(options, `refill-${lang}`, [['narrow', 420], ['wide', 1280]]);
  });
}
