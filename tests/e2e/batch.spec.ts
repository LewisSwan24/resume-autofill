/// <reference types="chrome" />
// Several jobs at one company within days, with the extension loaded: on the new form only what is not as on the others,
// and the same in the record afterwards.
import { expect, test } from './fixtures';
import { fillFixture, fixtureUrl, waitForSeed } from './helpers';
import { shots } from './shots';

for (const lang of ['zh', 'en'] as const) {
  test(`only what differs from the forms just sent to the same company (${lang})`, async ({ context, serviceWorker, extensionId }) => {
    test.setTimeout(120_000);
    const zh = lang === 'zh';
    await waitForSeed(serviceWorker);
    await serviceWorker.evaluate(
      async ([url, uiLanguage]) => {
        const at = Date.now() - 86_400_000;
        const { profile } = (await chrome.storage.local.get('profile')) as { profile: Record<string, unknown> };
        const record = (id: string, address: string, position: string, more: object) => ({ id, url: address, host: new URL(address).host, company: '北辰海洋科技', companyGuessed: false, position, status: 'submitted', statusAt: at, remind: false, notes: '', createdAt: at, openedAt: at, updatedAt: at, history: [], ...more });
        const kept = (rows: Record<string, string>) => ({ sent: { rows: Object.entries(rows).map(([label, value]) => ({ label, value })), updatedAt: at } });
        await chrome.storage.local.set({
          profile: { ...profile, settings: { ...(profile.settings as object), uiLanguage } },
          extensionTracker: [
            record('now', url!, '后端开发工程师', { status: 'filling', ...kept({ 每周可实习天数: '5天', 工作年限: '0', 代码仓库: 'https://example.com/code' }) }),
            record('one', 'https://jobs.example.com/b', '数据分析师', kept({ 每周可实习天数: '4天', 是否接受加班: '否', 工作年限: '0' })),
            record('two', 'https://jobs.example.com/c', '算法工程师', kept({ 每周可实习天数: '5天', 工作年限: '0' })),
          ],
        });
      },
      [fixtureUrl('questions-zh'), lang] as const,
    );
    const { page, tabId } = await fillFixture(context, serviceWorker, 'questions-zh', 'zh-CN', {
      beforeFill: async (at) => {
        await at.evaluate(() =>
          document.getElementById('application')!.insertAdjacentHTML('beforeend', '<div><label for="raf-why">你为什么适合这个岗位</label><textarea id="raf-why">我一直想做数据分析师</textarea></div>'),
        );
        return { snapshot: {}, readings: {}, coverage: {} };
      },
    });
    const panel = await context.newPage();
    await panel.setViewportSize({ width: 380, height: 900 });
    await panel.goto(`chrome-extension://${extensionId}/sidepanel.html?tabId=${tabId}`);
    const card = panel.getByRole('region', { name: zh ? '同一批岗位' : 'Jobs at the same company' });
    await expect(panel.getByRole('region', { name: zh ? '和上次填的对一对' : 'Compare with last time' })).toHaveCount(0);
    await card.getByRole('button', { name: zh ? '只看不同的' : 'Show only what differs' }).click();
    await expect(card.getByText(zh ? '里面有“数据分析师”，那是你投的另一个岗位。' : 'It says “数据分析师”, the other job you applied for.')).toBeVisible();
    // Asked by all and answered the same: only counted.
    await expect(card.getByRole('listitem').filter({ hasText: '工作年限' })).toHaveCount(0);
    await shots(panel, `batch-${lang}`);
    const days = page.getByLabel('每周可实习天数');
    await expect(days).toHaveValue('5天');
    await card.getByRole('button', { name: zh ? '改成那边的 每周可实习天数' : 'Use that answer 每周可实习天数' }).click();
    await expect(days).toHaveValue('4天');
    await expect(page.locator('#raf-why')).toHaveValue('我一直想做数据分析师');
    await panel.close();

    const options = await context.newPage();
    await options.setViewportSize({ width: 1280, height: 900 });
    await options.goto(`chrome-extension://${extensionId}/options.html`);
    await options.getByRole('tab', { name: zh ? /投递记录/ : /Applications/ }).click();
    const item = options.getByRole('listitem').filter({ hasText: '后端开发工程师' }).last();
    await item.getByRole('button', { name: /北辰海洋科技/ }).first().click();
    await item.locator('summary', { hasText: zh ? '我填给对方的内容' : /What I told them|told/i }).click();
    await item.getByRole('checkbox', { name: zh ? /只看和/ : /Show only what differs/ }).check();
    await expect(item.getByText('代码仓库', { exact: true })).toBeVisible();
    await expect(item.getByText('工作年限', { exact: true })).toHaveCount(0);
    await shots(options, `batch-record-${lang}`, [['narrow', 420], ['wide', 1280]]);
  });
}
