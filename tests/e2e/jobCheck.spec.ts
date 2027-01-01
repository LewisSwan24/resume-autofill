/// <reference types="chrome" />
// The check before sending, with the extension loaded: the answers on the page beside what the saved job asks for.
import { expect, test } from './fixtures';
import { fillFixture, fixtureUrl, waitForSeed } from './helpers';
import { shots } from './shots';

for (const lang of ['zh', 'en'] as const) {
  test(`the check before sending names the answers that go against the job (${lang})`, async ({ context, serviceWorker, extensionId }) => {
    test.setTimeout(120_000);
    const zh = lang === 'zh';
    await waitForSeed(serviceWorker);
    await serviceWorker.evaluate(
      async ([url, uiLanguage]) => {
        const at = Date.now();
        const { profile } = (await chrome.storage.local.get('profile')) as { profile: Record<string, unknown> };
        await chrome.storage.local.set({
          profile: { ...profile, settings: { ...(profile.settings as object), uiLanguage } },
          extensionTracker: [
            {
              id: 'one', url, host: new URL(url!).host, company: '北辰海洋科技', companyGuessed: false, position: '运维实习生', status: 'filling', statusAt: at, remind: false, notes: '', createdAt: at, openedAt: at, updatedAt: at, history: [],
              job: { text: '任职要求：\n实习期间每周至少到岗4天，连续实习3个月以上\n能接受倒班\n能适应短期出差', city: '', salary: '', savedAt: at },
            },
          ],
        });
      },
      [fixtureUrl('questions-zh'), lang] as const,
    );
    const { page, tabId } = await fillFixture(context, serviceWorker, 'questions-zh', 'zh-CN');
    const days = page.getByLabel('每周可实习天数');
    await days.selectOption('3天');
    const panel = await context.newPage();
    await panel.setViewportSize({ width: 380, height: 900 });
    await panel.goto(`chrome-extension://${extensionId}/sidepanel.html?tabId=${tabId}`);
    await panel.getByRole('button', { name: zh ? '检查这一页' : 'Check this page' }).click();
    await expect(panel.getByText(zh ? '和“北辰海洋科技 · 运维实习生”的岗位要求对不上（2）' : 'Does not match what “北辰海洋科技 · 运维实习生” asks for (2)')).toBeVisible();
    await expect(panel.getByText(zh ? '岗位写：每周到岗 4 天以上；你填的是：3天' : 'The job says: 4+ days a week. You put: 3天')).toBeVisible();
    await expect(panel.getByText(zh ? '岗位写：能接受倒班；你填的是：不可以' : 'The job says: 能接受倒班. You put: 不可以')).toBeVisible();
    await shots(panel, `jobcheck-${lang}`);
    // Put right on the page, and looked at again.
    await days.selectOption('4天');
    await page.getByLabel('是否接受轮班').selectOption('1');
    await panel.getByRole('button', { name: zh ? '再查一遍' : 'Check again' }).click();
    await expect(panel.getByText(zh ? '和“北辰海洋科技 · 运维实习生”的岗位要求对过 4 处，没有对不上的。' : 'Checked against what “北辰海洋科技 · 运维实习生” asks for: 4. Nothing goes against it.')).toBeVisible();
  });
}
