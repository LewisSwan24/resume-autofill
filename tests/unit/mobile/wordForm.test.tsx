// A Word application form on the phone: shared to the app or picked in the settings, looked over, saved.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App, { type Platform } from '../../../mobile/app/src/App';
import type { IncomingEvent } from '../../../mobile/app/src/resumeImport/incoming';
import { DOCX_MIME, XLSX_MIME, type ResumeReader } from '../../../mobile/app/src/resumeImport/types';
import { createMemoryAppStateStore } from '../../../mobile/app/src/store/appStateStore';
import { createMemoryFileStore } from '../../../mobile/app/src/store/fileStore';
import { createLocalStorageFormKeeper } from '../../../mobile/app/src/store/formDraftStore';
import { createMemoryStore } from '../../../mobile/app/src/store/profileStore';
import { createStoreWiper } from '../../../mobile/app/src/store/wipe';
import { setLanguage } from '../../../src/i18n';
import { createSampleProfile } from '../../../src/schema';
import type { FormKeeper } from '../../../src/wordForm/kept';
import { openZip, textOf } from '../../../src/wordForm/zip';
import { usePdf, type PdfFormLoader, type WithPdf } from '../../../src/wordForm';
import { docx, p, table } from '../wordForm/make';
import { pdfForm } from '../wordForm/makePdf';
import { xlsx } from '../wordForm/makeSheet';

const withPdf: WithPdf = async (data, use) => usePdf((await import('pdfjs-dist/legacy/build/pdf.min.mjs')).getDocument as PdfFormLoader, data, use);
const WAIT = { timeout: 5000 };
const FORM = p('应聘登记表') + table([['姓名', '', '性别', ''], ['出生日期', '', '民族', ''], ['手机', '', '邮箱', '']]);

async function start(body: string | Uint8Array, name = '登记表.docx', applications: object[] = [], answers: [string, string, string?][] = [], formKeeper?: FormKeeper) {
  let emit: (event: IncomingEvent) => void = () => {};
  const saved = vi.fn(async (_: { name: string; mimeType: string; bytes: Uint8Array }) => 'saved' as const);
  const reader = vi.fn<ResumeReader>(async () => ({ ok: false, reason: 'nothing_found' }));
  const platform: Platform = { onBack: () => () => {}, onPause: () => () => {}, incoming: { subscribe: (h) => ((emit = h), () => {}) }, saveDocument: saved };
  const profile = createSampleProfile();
  profile.settings.uiLanguage = 'zh';
  if (answers.length > 0) profile.answerLibrary = answers.map(([question, answer, company = ''], i) => ({ id: `a${i}`, question, answer, tags: [], company, createdAt: 1, updatedAt: 1, uses: 0 }));
  const store = createMemoryStore(profile);
  const files = createMemoryFileStore();
  const appState = createMemoryAppStateStore({ version: applications.length > 0 ? 2 : 1, onboardingDone: true, ...(applications.length > 0 ? { applications } : {}) } as never);
  const bytes = typeof body === 'string' ? await docx(body) : body;
  render(<App store={store} files={files} appState={appState} formKeeper={formKeeper} wiper={createStoreWiper({ profile: store, files, appState, ...(formKeeper ? { formKeeper } : {}) })} platform={platform} resumeReader={reader} withPdf={withPdf} />);
  await screen.findByRole('navigation', undefined, WAIT);
  const share = () => emit({ kind: 'file', file: { name, mimeType: name.endsWith('pdf') ? 'application/pdf' : name.endsWith('xlsx') ? XLSX_MIME : DOCX_MIME, bytes, source: 'send' } });
  await waitFor(() => expect(emit.length).toBe(1), WAIT);
  return { share, saved, reader, store, appState };
}

beforeEach(() => setLanguage('zh'));
afterEach(cleanup);

describe('a Word form on the phone', () => {
  it('is offered to be filled when another app shares it, keeps what was typed, and is saved', async () => {
    const { share, saved, reader } = await start(FORM);
    share();
    const ask = await screen.findByRole('dialog', { name: '这是一份要填的登记表吗？' }, WAIT);
    fireEvent.click(within(ask).getByRole('button', { name: '填这张表' }));
    const sheet = await screen.findByRole('dialog', { name: '填公司发来的登记表' }, WAIT);
    expect((within(sheet).getByLabelText('姓名') as HTMLInputElement).value).toBe('林知远');
    fireEvent.change(within(sheet).getByLabelText('手机'), { target: { value: '13900139000' } });
    // Closed by mistake and opened again from the settings.
    fireEvent.click(within(sheet).getByRole('button', { name: '关闭' }));
    fireEvent.click(within(screen.getByRole('navigation')).getByRole('button', { name: /设置/ }));
    fireEvent.click(await screen.findByRole('button', { name: /填公司发来的登记表/ }, WAIT));
    const again = await screen.findByRole('dialog', { name: '填公司发来的登记表' }, WAIT);
    expect((within(again).getByLabelText('手机') as HTMLInputElement).value).toBe('13900139000');
    fireEvent.click(within(again).getByRole('button', { name: '保存填好的登记表' }));
    await waitFor(() => expect(saved).toHaveBeenCalledTimes(1), WAIT);
    const file = saved.mock.calls[0]![0];
    expect(file).toMatchObject({ name: '登记表-林知远.docx', mimeType: DOCX_MIME });
    const xml = await textOf(openZip(file.bytes).find((x) => x.name === 'word/document.xml')!);
    expect(xml).toContain('林知远');
    expect(xml).toContain('13900139000');
    expect(reader).not.toHaveBeenCalled();
  });

  it.each([false, true])('kept when asked, it is there after the app was closed; a phone number typed in only when that is ticked (%s)', async (ticked) => {
    localStorage.clear();
    const keeper = createLocalStorageFormKeeper(localStorage);
    const { share } = await start(FORM, '登记表.docx', [], [], keeper);
    share();
    fireEvent.click(await screen.findByRole('button', { name: '填这张表' }, WAIT));
    const sheet = await screen.findByRole('dialog', { name: '填公司发来的登记表' }, WAIT);
    fireEvent.click(within(sheet).getByRole('checkbox', { name: /关掉页面也留着/ }));
    if (ticked) fireEvent.click(await within(sheet).findByRole('checkbox', { name: /手填的电话和地址也留/ }, WAIT));
    fireEvent.change(within(sheet).getByLabelText('手机'), { target: { value: '13900139000' } });
    await waitFor(async () => {
      const kept = await keeper.load();
      expect([kept?.typed.map(([, v]) => v), kept?.left?.length ?? 0]).toEqual(ticked ? [['13900139000'], 0] : [[], 1]);
    }, WAIT);
    expect(atob(localStorage.getItem('raf.form-draft')!).includes('13900139000')).toBe(ticked);
    cleanup();
    await start(FORM, '登记表.docx', [], [], keeper);
    fireEvent.click(within(screen.getByRole('navigation')).getByRole('button', { name: /设置/ }));
    fireEvent.click(await screen.findByRole('button', { name: /填公司发来的登记表/ }, WAIT));
    const again = await screen.findByRole('dialog', { name: '填公司发来的登记表' }, WAIT);
    fireEvent.click(await within(again).findByRole('button', { name: '接着填' }, WAIT));
    await waitFor(() => expect((within(again).getByLabelText('手机') as HTMLInputElement).value).toBe(ticked ? '13900139000' : ''), WAIT);
    expect(within(again).queryByText(/这 1 格要再填一次：手机/) !== null).toBe(!ticked);
    localStorage.clear();
  });

  it('adds the lines a list is short of, and keeps what was typed', async () => {
    const { share } = await start(FORM + p('教育经历') + table([['起止时间', '学校', '专业'], ['', '', '']]) + p('其他') + table([['报名序号', '', '籍贯', '']]));
    share();
    fireEvent.click(await screen.findByRole('button', { name: '填这张表' }, WAIT));
    const sheet = await screen.findByRole('dialog', { name: '填公司发来的登记表' }, WAIT);
    fireEvent.change(within(sheet).getByLabelText('报名序号'), { target: { value: '0042' } });
    fireEvent.click(within(sheet).getByRole('button', { name: '在表里加 1 行' }));
    expect(((await within(sheet).findByLabelText('第 2 行 · 学校', undefined, WAIT)) as HTMLInputElement).value).toBe('澳大利亚国立大学');
    expect((within(sheet).getByLabelText('报名序号') as HTMLInputElement).value).toBe('0042');
    expect(within(sheet).queryByRole('button', { name: /在表里加/ })).toBeNull();
  });

  it.each([false, true])('keeps the answers with the application the form names, once it is saved; the phone number only when ticked (%s)', async (ticked) => {
    const record = (id: string, company: string) => ({ id, url: `https://jobs.example.com/${id}`, host: 'jobs.example.com', company, companyGuessed: false, position: '后端开发工程师', status: 'submitted', statusAt: 1, remind: false, notes: '', createdAt: 1, openedAt: 1, updatedAt: 1, history: [] });
    const { share, saved, appState } = await start(p('北辰科技有限公司应聘登记表') + table([['姓名', '', '性别', ''], ['邮箱', '', '身份证号', ''], ['手机', '', '民族', '']]), '登记表.docx', [record('b', '青禾银行'), record('a', '北辰科技')]);
    share();
    fireEvent.click(await screen.findByRole('button', { name: '填这张表' }, WAIT));
    const sheet = await screen.findByRole('dialog', { name: '填公司发来的登记表' }, WAIT);
    expect(within(sheet).queryByLabelText('是哪一份申请')).toBeNull();
    fireEvent.change(within(sheet).getByLabelText('身份证号'), { target: { value: '11010519491231002X' } });
    fireEvent.click(within(sheet).getByRole('button', { name: '保存填好的登记表' }));
    await waitFor(() => expect(saved).toHaveBeenCalledTimes(1), WAIT);
    const pick = (await within(sheet).findByLabelText('是哪一份申请', undefined, WAIT)) as HTMLSelectElement;
    await waitFor(() => expect(pick.value).toBe('a'), WAIT);
    if (ticked) fireEvent.click(within(sheet).getByRole('checkbox', { name: '电话和地址也留' }));
    fireEvent.click(within(sheet).getByRole('button', { name: '留一份答案' }));
    await waitFor(async () => expect(JSON.stringify(await appState.load())).toContain('林知远'), WAIT);
    const kept = (await appState.load()) as unknown as { applications: { id: string; sent?: { rows: { label: string; value: string }[] } }[] };
    expect(kept.applications.find((r) => r.id === 'b')!.sent).toBeUndefined();
    expect(kept.applications.find((r) => r.id === 'a')!.sent!.rows.map((r) => r.label)).toEqual(['姓名', '性别', '邮箱', ...(ticked ? ['手机'] : []), '民族']);
    expect(within(sheet).queryByLabelText('是哪一份申请')).toBeNull();
  });

  it('offers what was written before under an open question, and puts it in only when asked', async () => {
    const body = p('北辰科技应聘登记表') + table([['姓名', '', '性别', ''], ['邮箱', '', '手机', ''], ['你为什么想加入我们公司', { t: '', span: 3 }], ['你最大的优势是什么', { t: '', span: 3 }], ['备注', { t: '', span: 3 }]]);
    const { share, saved } = await start(body, '登记表.docx', [], [['为什么想加入我们？', '青禾银行的数字化让我向往。', '青禾银行'], ['你的优势是什么？', '学得快，做事有头有尾。'], ['姓名的由来', '不该出现']]);
    share();
    fireEvent.click(await screen.findByRole('button', { name: '填这张表' }, WAIT));
    const sheet = await screen.findByRole('dialog', { name: '填公司发来的登记表' }, WAIT);
    const box = within(sheet).getByLabelText('你最大的优势是什么') as HTMLTextAreaElement;
    expect(box.value).toBe('');
    // Written for a bank, on another company's form.
    expect(within(sheet).getByText(/这条是写给青禾银行的/)).toBeTruthy();
    expect(within(sheet).queryByText(/不该出现/)).toBeNull();
    fireEvent.click(within(sheet).getByRole('button', { name: '填入「你的优势是什么？」的答案' }));
    // The same box, and nothing offered any more.
    expect(within(sheet).getByLabelText('你最大的优势是什么')).toBe(box);
    expect(box.value).toBe('学得快，做事有头有尾。');
    expect(within(sheet).queryByRole('button', { name: '填入「你的优势是什么？」的答案' })).toBeNull();
    fireEvent.click(within(sheet).getByRole('button', { name: '保存填好的登记表' }));
    await waitFor(() => expect(saved).toHaveBeenCalledTimes(1), WAIT);
    const xml = await textOf(openZip(saved.mock.calls[0]![0].bytes).find((x) => x.name === 'word/document.xml')!);
    expect(xml).toContain('学得快，做事有头有尾。');
    expect(xml).not.toContain('青禾银行');
    // It is in the library already, so there is nothing to keep.
    expect(within(sheet).queryByRole('button', { name: /保存 \d+ 项/ })).toBeNull();
  });

  it('fills a PDF with boxes to type in, and leaves other PDFs to be read as resumes', async () => {
    const labels = ['Full name', 'Email', 'Phone', 'Date of birth', 'Address'];
    const words = labels.map((t, i) => ({ t, x: 40, y: 760 - i * 30 }));
    const { share, saved, reader } = await start(pdfForm(words, labels.map((_, i) => ({ name: `Text${i}`, x: 140, y: 756 - i * 30 }))), 'application.pdf');
    share();
    fireEvent.click(await screen.findByRole('button', { name: '填这张表' }, WAIT));
    const sheet = await screen.findByRole('dialog', { name: '填公司发来的登记表' }, WAIT);
    expect((within(sheet).getByLabelText('Full name') as HTMLInputElement).value).toBe('Zhiyuan Lin');
    // Its font may have no Chinese, and then the other side sees nothing.
    expect(within(sheet).queryByText(/拼音/)).toBeNull();
    fireEvent.change(within(sheet).getByLabelText('Address'), { target: { value: '杭州' } });
    expect(within(sheet).getByText(/拼音/).textContent).toContain('Address');
    fireEvent.click(within(sheet).getByRole('button', { name: '保存填好的登记表' }));
    await waitFor(() => expect(saved).toHaveBeenCalledTimes(1), WAIT);
    expect(saved.mock.calls[0]![0]).toMatchObject({ mimeType: 'application/pdf' });
    expect(saved.mock.calls[0]![0].name).toMatch(/\.pdf$/);
    expect(reader).not.toHaveBeenCalled();
    cleanup();
    const plain = await start(pdfForm(words, []), 'resume.pdf');
    plain.share();
    await waitFor(() => expect(plain.reader).toHaveBeenCalled(), WAIT);
  }, 20_000);

  it('offers to keep what had to be typed, and fills it in the next time', async () => {
    const body = p('应聘登记表') + table([['姓名', '', '性别', ''], ['手机', '', '邮箱', ''], ['身高（cm）', '', '报名序号', '']]);
    const { share, saved, store } = await start(body);
    const openIt = async () => {
      share();
      fireEvent.click(await screen.findByRole('button', { name: '填这张表' }, WAIT));
      return screen.findByRole('dialog', { name: '填公司发来的登记表' }, WAIT);
    };
    const sheet = await openIt();
    fireEvent.change(within(sheet).getByLabelText('身高（cm）'), { target: { value: '178' } });
    fireEvent.change(within(sheet).getByLabelText('报名序号'), { target: { value: '0042' } });
    // One changed by hand is this form's own, and the resume keeps what it says.
    fireEvent.change(within(sheet).getByLabelText('手机'), { target: { value: '13900139000' } });
    fireEvent.click(within(sheet).getByRole('button', { name: '保存填好的登记表' }));
    await waitFor(() => expect(saved).toHaveBeenCalledTimes(1), WAIT);
    fireEvent.click(await within(sheet).findByRole('button', { name: '保存 1 项' }, WAIT));
    await waitFor(async () => expect((await store.load())?.resumes.find((r) => r.id === 'sample-zh')?.basics.height).toBeTruthy(), WAIT);
    expect((await store.load())!.resumes.find((r) => r.id === 'sample-zh')!.contact.phone).toBe('13800138000');
    const again = await openIt();
    expect((within(again).getByLabelText('身高（cm）') as HTMLInputElement).value).toMatch(/178/);
  });

  it('is saved as Excel when it came as Excel, which is never taken for a resume', async () => {
    const { share, saved } = await start(await xlsx({ rows: [['姓名', '', '手机', '']] }), '登记表.xlsx');
    share();
    const ask = await screen.findByRole('dialog', { name: '这是一份要填的登记表吗？' }, WAIT);
    expect(within(ask).queryByRole('button', { name: '这是我的简历，导入' })).toBeNull();
    fireEvent.click(within(ask).getByRole('button', { name: '填这张表' }));
    fireEvent.click(await screen.findByRole('button', { name: '保存填好的登记表' }, WAIT));
    await waitFor(() => expect(saved).toHaveBeenCalledTimes(1), WAIT);
    expect(saved.mock.calls[0]![0]).toMatchObject({ name: '登记表-林知远.xlsx', mimeType: XLSX_MIME });
  });

  it('is imported as a resume when the person says it is one, and a resume is never asked about', async () => {
    const { share, reader } = await start(FORM);
    share();
    fireEvent.click(await screen.findByRole('button', { name: '这是我的简历，导入' }, WAIT));
    await waitFor(() => expect(reader).toHaveBeenCalledTimes(1), WAIT);
    cleanup();
    const own = await start(p('陈一鸣') + p('手机：13700137000  邮箱：chen@example.com') + table([['教育经历', '示例大学 计算机 本科'], ['技能', '']]));
    own.share();
    await waitFor(() => expect(own.reader).toHaveBeenCalledTimes(1), WAIT);
  });
});
