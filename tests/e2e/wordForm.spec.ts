// A Word application form, filled in the settings page: chosen, looked over, changed and saved as a new file.
import { readFile, writeFile } from 'node:fs/promises';
import { expect, test } from './fixtures';
import { waitForSeed } from './helpers';
import { docx, p, table } from '../unit/wordForm/make';
import { pdfForm } from '../unit/wordForm/makePdf';
import { openZip, textOf } from '../../src/wordForm/zip';

const FORM = () =>
  docx(
    p('应聘登记表') +
      table([
        ['姓 名', '', '性 别', '', { t: '贴照片处', merge: 'start' }],
        ['出生日期', '    年   月   日', '民 族', '', { merge: 'on' }],
        ['联系电话', '', '电子邮箱', '', { merge: 'on' }],
        ['是否服从调剂', { t: '□是  □否', span: 4 }],
      ]) +
      p('教育经历') +
      table([
        ['起止时间', '学校', '专业', '学历'],
        ['', '', '', ''],
        ['', '', '', ''],
      ]),
  );

test('a Word form is filled from the resume, changed by hand and saved as a new file', async ({ context, serviceWorker, extensionId }) => {
  await waitForSeed(serviceWorker);
  await serviceWorker.evaluate(() => {
    const at = Date.now();
    return chrome.storage.local.set({ extensionTracker: [{ id: 'a', url: 'https://jobs.example.com/a', host: 'jobs.example.com', company: '北辰科技', companyGuessed: false, position: '后端开发工程师', status: 'submitted', statusAt: at, remind: false, notes: '', createdAt: at, openedAt: at, updatedAt: at, history: [] }] });
  });
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/options.html`);
  await page.getByRole('tab', { name: /登记表|form file/ }).click();
  const form = { name: '应聘登记表.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: Buffer.from(await FORM()) };
  await page.locator('input[type=file][accept*=".docx"]').setInputFiles(form);
  await expect(page.getByLabel('姓名', { exact: true })).toHaveValue('林知远');
  await expect(page.getByLabel('出生日期', { exact: true })).toHaveValue('2002年3月15日');
  await page.getByLabel('联系电话', { exact: true }).fill('13900139000');
  await page.getByLabel('是否服从调剂', { exact: true }).selectOption('是');
  if (process.env.RAF_SHOTS) {
    for (const [name, width, scheme] of [['wide', 1280, 'light'], ['narrow', 420, 'light'], ['dark', 1280, 'dark']] as const) {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ colorScheme: scheme });
      await page.screenshot({ path: `${process.env.RAF_SHOTS}/word-${name}.png`, fullPage: true });
    }
  }
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /保存填好的登记表|Save the filled form/ }).click()]);
  expect(download.suggestedFilename()).toBe('应聘登记表-林知远.docx');
  const parts = openZip(new Uint8Array(await readFile(await download.path())));
  const xml = await textOf(parts.find((x) => x.name === 'word/document.xml')!);
  for (const said of ['林知远', '2002年3月15日', '13900139000', '☑']) expect(xml).toContain(said);
  expect(xml).not.toContain('13800138000');

  // Kept with the application it was for, as the person picks it.
  const pick = page.getByLabel(/是哪一份申请|Which application/);
  await expect(pick).toHaveValue('');
  await expect(page.getByRole('button', { name: /留一份答案|Keep a copy/ })).toBeDisabled();
  await pick.selectOption({ label: '北辰科技 · 后端开发工程师' });
  if (process.env.RAF_SHOTS) {
    await page.setViewportSize({ width: 1280, height: 900 });
    await pick.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${process.env.RAF_SHOTS}/word-copy.png` });
  }
  await page.getByRole('button', { name: /留一份答案|Keep a copy/ }).click();
  await expect(pick).toHaveCount(0);
  const stored = await serviceWorker.evaluate(() => chrome.storage.local.get(null));
  expect(JSON.stringify(stored)).toContain('是否服从调剂');
});

test('a PDF form is filled and saved, Chinese answers included', async ({ context, serviceWorker, extensionId }) => {
  await waitForSeed(serviceWorker);
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/options.html`);
  await page.getByRole('tab', { name: /登记表|form file/ }).click();
  const labels = ['Full name', 'Email', 'Phone', 'Date of birth', 'Preferred name in Chinese'];
  const buffer = Buffer.from(pdfForm([{ t: 'EMPLOYMENT APPLICATION FORM', x: 40, y: 800, size: 16 }, ...labels.map((t, i) => ({ t, x: 40, y: 760 - i * 30 }))], labels.map((_, i) => ({ name: `Text${i}`, x: 200, y: 756 - i * 30 }))));
  await page.locator('input[type=file][accept*=".pdf"]').setInputFiles({ name: 'application.pdf', mimeType: 'application/pdf', buffer });
  await expect(page.getByLabel('Full name', { exact: true })).toHaveValue('Zhiyuan Lin');
  await expect(page.getByText(/pinyin|拼音/)).toHaveCount(0);
  await page.getByLabel('Preferred name in Chinese', { exact: true }).fill('林知远');
  await expect(page.getByText(/pinyin|拼音/)).toContainText('Preferred name in Chinese');
  if (process.env.RAF_SHOTS) await page.screenshot({ path: `${process.env.RAF_SHOTS}/pdf-wide.png`, fullPage: true });
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /保存填好的登记表|Save the filled form/ }).click()]);
  expect(download.suggestedFilename()).toMatch(/^application-.+\.pdf$/);
  const bytes = new Uint8Array(await readFile(await download.path()));
  if (process.env.RAF_SHOTS) await writeFile(`${process.env.RAF_SHOTS}/filled.pdf`, bytes);
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await pdfjs.getDocument({ data: bytes }).promise;
  const held = (await (await doc.getPage(1)).getAnnotations()).map((a: { fieldValue: unknown }) => a.fieldValue);
  expect(held).toEqual(['Zhiyuan Lin', 'zhiyuan.lin@example.com', '0412345678', '15/03/2002', '林知远']);
});

test('a PDF made to be printed gets the answers where its boxes are', async ({ context, serviceWorker, extensionId }) => {
  await waitForSeed(serviceWorker);
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/options.html`);
  await page.getByRole('tab', { name: /登记表|form file/ }).click();
  const labels = ['Full name', 'Email', 'Phone', 'Preferred name in Chinese'];
  const rows = labels.map((_, i) => 770 - i * 30);
  const rules = [...[...rows, 650].map((y): [number, number, number, number] => [40, y, 550, y]), ...[40, 200, 550].map((x): [number, number, number, number] => [x, 650, x, 770])];
  const buffer = Buffer.from(pdfForm([{ t: 'EMPLOYMENT APPLICATION FORM', x: 40, y: 800, size: 16 }, ...labels.map((t, i) => ({ t, x: 46, y: 750 - i * 30 }))], [], rules));
  await page.locator('input[type=file][accept*=".pdf"]').setInputFiles({ name: 'application.pdf', mimeType: 'application/pdf', buffer });
  await expect(page.getByLabel('Full name', { exact: true })).toHaveValue('Zhiyuan Lin');
  const chinese = page.getByLabel('Preferred name in Chinese', { exact: true });
  await chinese.fill('很长的名字'.repeat(60));
  await expect(page.getByText(/写不下|No room for/)).toContainText('Preferred name in Chinese');
  await chinese.fill('林知远');
  await expect(page.getByText(/写不下|No room for/)).toHaveCount(0);
  if (process.env.RAF_SHOTS) await page.screenshot({ path: `${process.env.RAF_SHOTS}/flat-wide.png`, fullPage: true });
  const save = async () => {
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /保存填好的登记表|Save the filled form/ }).click()]);
    return new Uint8Array(await readFile(await download.path()));
  };
  const bytes = await save();
  if (process.env.RAF_SHOTS) await writeFile(`${process.env.RAF_SHOTS}/flat.pdf`, bytes);
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await pdfjs.getDocument({ data: bytes }).promise;
  const stamps = (await (await doc.getPage(1)).getAnnotations()).map((a: { subtype: string; rect: number[] }) => [a.subtype, ...a.rect.map(Math.round)]);
  // Inside the second cell of each row, one under the other.
  expect(stamps).toEqual(rows.map((y) => ['Stamp', 203, y - 29, 547, y - 1]));
});

for (const kind of ['with boxes', 'made to be printed'] as const) {
  test(`a PDF ${kind}, half filled in, is still there after the page was closed`, async ({ context, serviceWorker, extensionId }) => {
    await waitForSeed(serviceWorker);
    const labels = ['Full name', 'Email', 'Phone', 'Reference number'];
    const flat = kind === 'made to be printed';
    const rows = labels.map((_, i) => 770 - i * 30);
    const rules = [...[...rows, 650].map((y): [number, number, number, number] => [40, y, 550, y]), ...[40, 200, 550].map((x): [number, number, number, number] => [x, 650, x, 770])];
    const words = labels.map((t, i) => ({ t, x: 46, y: 750 - i * 30 }));
    const buffer = Buffer.from(flat ? pdfForm(words, [], rules) : pdfForm(words, labels.map((_, i) => ({ name: `Text${i}`, x: 200, y: 746 - i * 30 }))));
    const openTab = async () => {
      const page = await context.newPage();
      await page.goto(`chrome-extension://${extensionId}/options.html`);
      await page.getByRole('tab', { name: /登记表|form file/ }).click();
      return page;
    };
    const first = await openTab();
    await first.locator('input[type=file][accept*=".pdf"]').setInputFiles({ name: 'application.pdf', mimeType: 'application/pdf', buffer });
    await first.getByRole('checkbox', { name: /关掉页面也留着|Keep/ }).check();
    await first.getByLabel('Reference number', { exact: true }).fill('REF-0042');
    await expect.poll(async () => JSON.stringify(await serviceWorker.evaluate(() => chrome.storage.local.get(null)))).toContain('REF-0042');
    await first.close();
    const second = await openTab();
    await second.getByRole('button', { name: /接着填|Carry on/ }).click();
    await expect(second.getByLabel('Reference number', { exact: true })).toHaveValue('REF-0042');
    await expect(second.getByLabel('Full name', { exact: true })).toHaveValue('Zhiyuan Lin');
    const [download] = await Promise.all([second.waitForEvent('download'), second.getByRole('button', { name: /保存填好的登记表|Save the filled form/ }).click()]);
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const doc = await pdfjs.getDocument({ data: new Uint8Array(await readFile(await download.path())) }).promise;
    const held = (await (await doc.getPage(1)).getAnnotations()) as { subtype: string; fieldValue?: unknown }[];
    if (flat) expect(held.map((a) => a.subtype)).toEqual(['Stamp', 'Stamp', 'Stamp', 'Stamp']);
    else expect(held.map((a) => a.fieldValue)).toEqual(['Zhiyuan Lin', 'zhiyuan.lin@example.com', '0412345678', 'REF-0042']);
    // Saved, so nothing of it is left behind.
    await expect.poll(async () => JSON.stringify(await serviceWorker.evaluate(() => chrome.storage.local.get(null)))).not.toContain('REF-0042');
  });
}

for (const lang of ['zh', 'en'] as const) {
  test(`a form dropped on the page offers what was written before, and what may fit a doubtful box (${lang})`, async ({ context, serviceWorker, extensionId }, info) => {
    await waitForSeed(serviceWorker);
    await serviceWorker.evaluate(async (uiLanguage) => {
      const { profile } = (await chrome.storage.local.get('profile')) as { profile: Record<string, unknown> };
      const at = Date.now();
      const saved = [['你最大的优势是什么？', '学得快，做事有头有尾。实习时独立接手过一个没有文档的服务，两周内补齐了测试。', ''], ['为什么想加入我们？', '青禾银行的数字化做得扎实，我想参与其中。', '青禾银行']];
      profile.answerLibrary = saved.map(([question, answer, company], i) => ({ id: `s${i}`, question, answer, company, tags: [], createdAt: at, updatedAt: at, uses: 0 }));
      profile.settings = { ...(profile.settings as object), uiLanguage };
      await chrome.storage.local.set({ profile });
    }, lang);
    const page = await context.newPage();
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`chrome-extension://${extensionId}/options.html`);
    await page.getByRole('tab', { name: /登记表|form file/ }).click();
    const shot = async (name: string, width: number, colorScheme: 'light' | 'dark' = 'light') => {
      if (!process.env.RAF_SHOTS) return;
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ colorScheme });
      await page.screenshot({ path: `${process.env.RAF_SHOTS}/${name}-${lang}.png`, fullPage: true, animations: 'disabled' });
    };
    await shot('drop', 1280);

    // Dropped as a person drops it, by the browser itself.
    const body = p('北辰科技应聘登记表') + table([['姓名', '', '性别', ''], ['邮箱', '', '手机', ''], ['前雇主', '', '前雇主电话', ''], ['你的优势是什么？', { t: '', span: 3 }], ['你为什么想加入我们公司？', { t: '', span: 3 }]]);
    const file = info.outputPath('登记表.docx');
    await writeFile(file, await docx(body));
    const zone = (await page.locator('.raf-upload').boundingBox())!;
    const cdp = await context.newCDPSession(page);
    const at = { x: zone.x + zone.width / 2, y: zone.y + zone.height / 2, data: { items: [], files: [file], dragOperationsMask: 1 } };
    await cdp.send('Input.dispatchDragEvent', { type: 'dragEnter', ...at });
    await cdp.send('Input.dispatchDragEvent', { type: 'dragOver', ...at });
    await expect(page.locator('.raf-upload.is-over')).toBeVisible();
    await shot('drop-over', 1280);
    await cdp.send('Input.dispatchDragEvent', { type: 'drop', ...at });

    await expect(page.getByLabel('姓名', { exact: true })).toHaveValue('林知远');
    const [open, before] = [page.getByLabel('你的优势是什么？', { exact: true }), page.getByLabel('前雇主', { exact: true })];
    await expect(open).toHaveValue('');
    await expect(before).toHaveValue('');
    await expect(page.getByText(/青禾银行.*(先改掉|Change the company)/)).toBeVisible();
    await shot('saved', 1280);
    await shot('saved-dark', 1280, 'dark');
    await shot('saved-narrow', 420);
    await page.getByRole('button', { name: /你最大的优势是什么？/ }).click();
    await expect(open).toHaveValue(/两周内补齐了测试/);
    await page.getByRole('button', { name: /上一家公司/ }).click();
    await expect(before).toHaveValue('腾讯');
    await shot('saved-after', 1280);
  });
}

test('the old .doc format says what to do instead', async ({ context, serviceWorker, extensionId }) => {
  await waitForSeed(serviceWorker);
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/options.html`);
  await page.getByRole('tab', { name: /登记表|form file/ }).click();
  await page.locator('input[type=file][accept*=".docx"]').setInputFiles({ name: 'old.doc', mimeType: 'application/msword', buffer: Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]) });
  await expect(page.getByRole('alert')).toContainText(/\.docx/);
});
