/// <reference types="chrome" />
// Phone numbers and addresses stay out of what is kept unless ticked, and those from before go when the person says so.
import { expect, test } from './fixtures';
import { fillFixture, fixtureUrl, waitForSeed } from './helpers';
import { shots } from './shots';
import { docx, p, table } from '../unit/wordForm/make';

for (const lang of ['zh', 'en'] as const) {
  test(`phone numbers and addresses are kept only when asked for (${lang})`, async ({ context, serviceWorker, extensionId }) => {
    test.setTimeout(150_000);
    const zh = lang === 'zh';
    await waitForSeed(serviceWorker);
    await serviceWorker.evaluate(
      async ([url, uiLanguage]) => {
        const at = Date.now();
        const { profile } = (await chrome.storage.local.get('profile')) as { profile: Record<string, unknown> };
        const record = (id: string, address: string, company: string, more: object = {}) => ({ id, url: address, host: new URL(address).host, company, companyGuessed: false, position: '后端开发工程师', status: 'filling', statusAt: at, remind: false, notes: '', createdAt: at, openedAt: at, updatedAt: at, history: [], ...more });
        const old = { sent: { rows: [{ label: '手机号码', value: '13855556666' }, { label: '家庭住址', value: '示例路 1 号' }, { label: '期望月薪', value: '15000' }], updatedAt: at } };
        await chrome.storage.local.set({
          profile: { ...profile, settings: { ...(profile.settings as object), uiLanguage } },
          extensionTracker: [record('now', url!, '北辰海洋科技'), record('old', 'https://jobs.example.com/b', '青禾银行', old)],
        });
      },
      [fixtureUrl('native'), lang] as const,
    );
    type Copy = { rows: { label: string; value: string }[]; phones?: true } | undefined;
    const kept = (id: string) =>
      serviceWorker.evaluate(async (one) => ((await chrome.storage.local.get('extensionTracker')) as { extensionTracker: { id: string; sent?: unknown }[] }).extensionTracker.find((r) => r.id === one)?.sent, id) as Promise<Copy>;
    const { page, tabId } = await fillFixture(context, serviceWorker, 'native', 'en-AU');
    const phone = page.locator('input[name=phone_number]');
    const number = (await phone.inputValue()).trim();
    expect(number.length).toBeGreaterThan(6);

    const panel = await context.newPage();
    await panel.setViewportSize({ width: 380, height: 900 });
    await panel.goto(`chrome-extension://${extensionId}/sidepanel.html?tabId=${tabId}`);
    const card = panel.getByRole('region', { name: zh ? '我填给对方的内容' : 'What I told them' });
    const keep = card.getByRole('button', { name: zh ? '留一份答案' : 'Keep a copy' });
    await keep.click();
    await expect.poll(async () => (await kept('now'))?.rows.length ?? 0).toBeGreaterThan(2);
    const first = (await kept('now'))!;
    expect(JSON.stringify(first)).not.toContain(number);
    expect(first.phones).toBeUndefined();
    await shots(panel, `keepless-${lang}`);
    await card.getByRole('checkbox', { name: zh ? '电话和地址也留' : 'Keep phone numbers and addresses too' }).check();
    await keep.click();
    await expect.poll(async () => (await kept('now'))?.phones).toBe(true);
    expect(JSON.stringify(await kept('now'))).toContain(number);
    await panel.close();

    const options = await context.newPage();
    await options.setViewportSize({ width: 1280, height: 900 });
    await options.goto(`chrome-extension://${extensionId}/options.html`);
    await options.getByRole('tab', { name: zh ? /投递记录/ : /Applications/ }).click();
    const notice = options.getByRole('region', { name: zh ? '以前留下的电话和地址' : 'Phone numbers and addresses from before' });
    // Only the copy nobody was asked about; nothing has gone from it on its own.
    await expect(notice).toContainText('青禾银行');
    await expect(notice).not.toContainText('北辰海洋科技');
    expect((await kept('old'))!.rows).toHaveLength(3);
    await shots(options, `keptphones-${lang}`, [['narrow', 420], ['wide', 1280]]);
    const clear = zh ? '清掉电话和地址' : 'Remove phones and addresses';
    await notice.getByRole('button', { name: clear }).click();
    await expect.poll(async () => (await kept('old'))!.rows.map((r) => r.label)).toEqual(['期望月薪']);
    expect(JSON.stringify(await kept('now'))).toContain(number);
    await options.getByRole('button', { name: zh ? '撤销' : 'Undo' }).click();
    await expect.poll(async () => (await kept('old'))!.rows.length).toBe(3);
    await notice.getByRole('button', { name: clear }).click();
    await expect(notice).toHaveCount(0);

    // A form file left half done: the number typed by hand is not on the disk, and is asked for again.
    await options.getByRole('tab', { name: zh ? /登记表/ : /form file/ }).click();
    const file = Buffer.from(await docx(p('应聘登记表') + table([['姓名', '', '紧急联系人电话', ''], ['手机', '', '报名序号', '']])));
    await options.locator('input[type=file][accept*=".docx"]').setInputFiles({ name: 'form.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: file });
    await options.getByRole('checkbox', { name: zh ? /关掉页面也留着/ : /Keep it when I close/ }).check();
    await options.getByLabel('手机', { exact: true }).fill('13977778888');
    await options.getByLabel('报名序号', { exact: true }).fill('REF-0042');
    const disk = async () => JSON.stringify(await serviceWorker.evaluate(() => chrome.storage.local.get(null)));
    await expect.poll(disk).toContain('REF-0042');
    expect(await disk()).not.toContain('13977778888');
    await options.close();
    const again = await context.newPage();
    await again.setViewportSize({ width: 1280, height: 900 });
    await again.goto(`chrome-extension://${extensionId}/options.html`);
    await again.getByRole('tab', { name: zh ? /登记表/ : /form file/ }).click();
    await again.getByRole('button', { name: zh ? '接着填' : 'Carry on' }).click();
    await expect(again.getByLabel('报名序号', { exact: true })).toHaveValue('REF-0042');
    await expect(again.getByLabel('手机', { exact: true })).toHaveValue('');
    await expect(again.getByText(zh ? /这 1 格要再填一次：手机/ : /fill these in again \(1\): 手机/)).toBeVisible();
    await shots(again, `stayphones-${lang}`, [['narrow', 420], ['wide', 1280]]);
  });
}
