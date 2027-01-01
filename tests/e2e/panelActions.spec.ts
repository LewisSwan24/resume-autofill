/// <reference types="chrome" />
// The side panel's own fills with the extension loaded: "fill this one" writes the resume's answer over a box that held
// its own, and "retry" fills again a box the page named only after the fill. ("Use as" a candidate field is covered by
// tests/unit/sidepanel/panelActions.test.tsx: no synthetic page reliably asks a box of two possible fields.)
import { expect, test } from './fixtures';
import { fillFixture, fixtureUrl, storedReport, waitForSeed } from './helpers';
import { shots } from './shots';

test('side panel: fill this one, and retry a box named late', async ({ context, serviceWorker, extensionId }) => {
  const { page, tabId, report } = await fillFixture(context, serviceWorker, 'questions-zh', 'zh-CN', {
    beforeFill: async (p) => {
      await p.evaluate(() => {
        document.getElementById('application')!.insertAdjacentHTML(
          'beforeend',
          `<div><label for="raf-held">意向岗位</label><input id="raf-held" value="示例岗位"></div>
           <div><label id="raf-late-label" for="raf-late">附加栏目</label><input id="raf-late"></div>`,
        );
      });
      return { snapshot: {}, readings: {}, coverage: {} };
    },
  });

  const heldRow = report.fields.find((f) => f.label === '意向岗位');
  expect(heldRow, 'the box that held its own answer').toMatchObject({ outcome: 'needs_review', note: 'answer_held' });
  const lateRow = report.fields.find((f) => f.label === '附加栏目');
  expect(lateRow?.outcome, 'the box the page had not named yet').toBe('unmatched');
  await expect(page.locator('#raf-held')).toHaveValue('示例岗位');

  const panel = await context.newPage();
  await panel.setViewportSize({ width: 460, height: 900 });
  await panel.goto(`chrome-extension://${extensionId}/sidepanel.html?tabId=${tabId}`);

  // Fill this one: the resume's answer goes over the page's.
  const held = panel.getByRole('listitem').filter({ hasText: '意向岗位' });
  await held.locator('summary').click();
  await held.getByRole('button', { name: /填入这一格|Fill this one/ }).click();
  await expect(page.locator('#raf-held')).toHaveValue(heldRow!.value!);
  await expect.poll(async () => (await storedReport(serviceWorker, tabId))?.fields.find((f) => f.fieldId === heldRow!.fieldId)?.outcome).toBe('filled');

  // Retry: the page names the box now, and only the boxes left over are filled again. (Not 邮箱: after the referral
  // questions that could be the referrer's as well, and rightly waits for the applicant.)
  await page.evaluate(() => {
    document.getElementById('raf-late-label')!.textContent = '民族';
  });
  const filledBefore = (await storedReport(serviceWorker, tabId))!.counts.filled;
  await panel.getByRole('button', { name: /重试 \d+ 格|Retry \(\d+\)/ }).click();
  await expect.poll(async () => (await storedReport(serviceWorker, tabId))?.fields.find((f) => f.fieldId === lateRow!.fieldId)?.outcome).toBe('filled');
  await expect(page.locator('#raf-late')).toHaveValue('汉族');
  const after = (await storedReport(serviceWorker, tabId))!;
  expect(after.fields).toHaveLength(report.fields.length);
  expect(after.counts.filled).toBe(filledBefore + 1);
  await expect(page.locator('#raf-held')).toHaveValue(heldRow!.value!);
});

test('side panel: the questions the resume cannot answer are asked together, filled in, and kept only when ticked', async ({ context, serviceWorker, extensionId }) => {
  const { page, tabId } = await fillFixture(context, serviceWorker, 'questions-zh', 'zh-CN', {
    beforeFill: async (p) => {
      await p.evaluate(() => {
        document.getElementById('application')!.insertAdjacentHTML(
          'beforeend',
          `<div><label for="raf-team">最想加入的小组</label><input id="raf-team"></div>
           <div><label for="raf-shift">能否接受轮换安排</label><select id="raf-shift"><option value="">请选择</option><option value="1">可以接受</option><option value="2">不能接受</option></select></div>
           <div><label for="raf-visit">参观工厂的日期</label><input id="raf-visit" type="date"></div>
           <div><label for="raf-more">附加栏目</label><input id="raf-more"></div>`,
        );
      });
      return { snapshot: {}, readings: {}, coverage: {} };
    },
  });
  const panel = await context.newPage();
  await panel.setViewportSize({ width: 380, height: 900 });
  await panel.goto(`chrome-extension://${extensionId}/sidepanel.html?tabId=${tabId}`);
  const card = panel.getByRole('region', { name: /缺的一次答完|Answer the rest here/ });
  await card.getByRole('button', { name: /一次答完|Answer them here/ }).click();
  await card.getByLabel('最想加入的小组').fill('海洋观测');
  await card.getByLabel('能否接受轮换安排').selectOption({ label: '不能接受' });
  await card.getByLabel('参观工厂的日期').fill('2027-03-09');
  await shots(panel, 'ask-open');
  await card.getByRole('button', { name: /填进网页（3）|Fill in \(3\)/ }).click();

  await expect(page.locator('#raf-team')).toHaveValue('海洋观测');
  await expect(page.locator('#raf-shift')).toHaveValue('2');
  await expect(page.locator('#raf-visit')).toHaveValue('2027-03-09');
  await expect(page.locator('#raf-more')).toHaveValue('');
  await expect(card.getByLabel('附加栏目')).toBeVisible();
  await shots(panel, 'ask-keep');
  const saved = () => serviceWorker.evaluate(async () => JSON.stringify(await chrome.storage.local.get(null)));
  expect(await saved()).not.toContain('海洋观测');
  await card.getByRole('checkbox', { name: /最想加入的小组/ }).check();
  await card.getByRole('button', { name: /^保存|^Save \d/ }).click();
  await expect.poll(saved).toContain('海洋观测');
  expect(await saved()).not.toContain('不能接受');
});

test('side panel: what differs from the copy kept of an earlier application to the same company', async ({ context, serviceWorker, extensionId }) => {
  await waitForSeed(serviceWorker);
  await serviceWorker.evaluate((url) => {
    const at = Date.now() - 30 * 86_400_000;
    const record = (id: string, address: string, company: string, more: object) => ({ id, url: address, host: new URL(address).host, company, companyGuessed: false, position: '数据分析师', status: 'submitted', statusAt: at, remind: false, notes: '', createdAt: at, openedAt: at, updatedAt: at, history: [], ...more });
    const kept = (rows: Record<string, string>) => ({ sent: { rows: Object.entries(rows).map(([label, value]) => ({ label, value })), updatedAt: at } });
    return chrome.storage.local.set({
      extensionTracker: [
        record('now', url, '北辰海洋科技', { status: 'filling' }),
        record('before', 'https://jobs.example.com/b', '北辰海洋科技有限公司', kept({ 每周可实习天数: '4天', 是否接受加班: '否', 工作年限: '0', 期望工作城市: '杭州' })),
        record('other', 'https://jobs.example.com/c', '青禾银行', kept({ 工作年限: '7' })),
      ],
    });
  }, fixtureUrl('questions-zh'));
  const { page, tabId } = await fillFixture(context, serviceWorker, 'questions-zh', 'zh-CN');
  const panel = await context.newPage();
  await panel.setViewportSize({ width: 380, height: 900 });
  await panel.goto(`chrome-extension://${extensionId}/sidepanel.html?tabId=${tabId}`);
  await panel.getByRole('button', { name: /^中/ }).click();
  const card = panel.getByRole('region', { name: '和上次填的对一对' });
  await card.getByRole('button', { name: '和上次对一对' }).click();
  await expect(card.getByText('两次都问到 3 题，这 2 题不一样')).toBeVisible();
  await expect(card.getByText('青禾银行')).toHaveCount(0);
  await shots(panel, 'diff');

  // A list, and a pair of answer buttons.
  const days = page.getByLabel('每周可实习天数');
  await expect(days).toHaveValue('5天');
  await card.getByRole('button', { name: '改成上次的 每周可实习天数' }).click();
  await expect(days).toHaveValue('4天');
  await card.getByRole('button', { name: '改回来 每周可实习天数' }).click();
  await expect(days).toHaveValue('5天');
  const no = page.getByRole('group', { name: '是否接受加班' }).getByRole('button', { name: '否' });
  await expect(no).toHaveAttribute('aria-pressed', 'false');
  await card.getByRole('button', { name: '改成上次的 是否接受加班' }).click();
  await expect(no).toHaveAttribute('aria-pressed', 'true');
});

for (const lang of ['zh', 'en'] as const) {
  test(`side panel: a Chinese resume on an English form, box by box (${lang})`, async ({ context, serviceWorker, extensionId }) => {
    const { page, tabId } = await fillFixture(context, serviceWorker, 'questions-en', 'zh-CN', {
      beforeFill: async (p) => {
        await p.evaluate(() => {
          document.getElementById('application')!.insertAdjacentHTML(
            'beforeend',
            `<h2>Work experience</h2><div><label for="raf-co">Company</label><input id="raf-co"></div><div><label for="raf-job">Job title</label><input id="raf-job"></div>
             <div><label for="raf-why">Reason for leaving</label><input id="raf-why"></div>`,
          );
        });
        return { snapshot: {}, readings: {}, coverage: {} };
      },
    });
    const was = await page.locator('#raf-co').inputValue();
    expect(was).toMatch(/\p{Script=Han}/u);
    const panel = await context.newPage();
    await panel.setViewportSize({ width: 380, height: 900 });
    await panel.goto(`chrome-extension://${extensionId}/sidepanel.html?tabId=${tabId}`);
    // The browser of these tests asks for English.
    if (lang === 'zh') await panel.getByRole('button', { name: /^中/ }).click();
    const card = panel.getByRole('region', { name: lang === 'zh' ? '中英文看一眼' : 'Check the language' });
    await card.getByRole('button').click();
    await shots(panel, `lang-${lang}`);
    await expect(page.locator('#raf-co')).toHaveValue(was);
    await card.getByRole('button', { name: /^(换成这个|Use this) Company/ }).click();
    await expect(page.locator('#raf-co')).toHaveValue(/^[^\p{Script=Han}]+$/u);
    await card.getByRole('button', { name: /^(改回来|Change it back) Company/ }).click();
    await expect(page.locator('#raf-co')).toHaveValue(was);
  });
}
