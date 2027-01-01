// A form file half filled in, closed and opened again.
import { reachInForm } from '../../../src/wordForm/lines';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { createLocalStorageFormKeeper } from '../../../mobile/app/src/store/formDraftStore';
import { setLanguage } from '../../../src/i18n';
import { createSampleProfile } from '../../../src/schema';
import { disableProfileVault, enableProfileVault, forgetProfileVault, lockProfileVault, saveProfile, unlockProfileVault } from '../../../src/storage';
import { FORM_DRAFT_FILE_KEY, FORM_DRAFT_KEY, forgetOldFormDraft, formDraftKeeper } from '../../../src/storage/formDraftRepo';
import { WordFormCard, type WordFormDraft } from '../../../src/ui/WordFormCard';
import { addLines, openForm, usePdf, writeForm, type OpenForm, type PdfFormLoader, type WithPdf } from '../../../src/wordForm';
import { FORM_KEPT_BYTES, keptFrom, reopen, type FormKeeper, type KeptForm } from '../../../src/wordForm/kept';
import { docx, p, table } from './make';
import { pdfForm } from './makePdf';
import { xlsx } from './makeSheet';

const DAY = 86_400_000;
const BODY = p('应聘登记表') + table([['姓名', '', '报名序号', '']]);
const withPdf: WithPdf = async (data, use) => usePdf((await import('pdfjs-dist/legacy/build/pdf.min.mjs')).getDocument as PdfFormLoader, data, use);
const opened = async (bytes: Uint8Array): Promise<OpenForm> => {
  const got = await openForm(bytes, withPdf);
  if ('problem' in got) throw new Error(got.problem);
  return got;
};
const kept = async (over: Partial<KeptForm> = {}): Promise<KeptForm> => {
  const open = await opened(await docx(BODY));
  const id = open.form.boxes.find((b) => b.label === '报名序号')!.id;
  return { ...(await keptFrom({ name: '登记表.docx', open, resumeId: null, typed: new Map([[id, '0042']]) }, Date.now()))!, ...over };
};
const disk = async () => JSON.stringify(await fakeBrowser.storage.local.get(null));

beforeEach(() => {
  fakeBrowser.reset();
  localStorage.clear();
  setLanguage('zh');
});
afterEach(cleanup);

describe('the form as it was', () => {
  it('comes back with the lines added to it and what was typed in them', async () => {
    const open = await opened(await docx(p('教育经历') + table([['起止时间', '学校', '专业'], ['', '', '']])));
    const grown = (await addLines(open, open.form.boxes[0]!.id, 2))!;
    const last = grown.open.form.boxes.at(-1)!.id;
    const again = await reopen((await keptFrom({ name: 'a.docx', open: grown.open, resumeId: 'r', typed: new Map([[last, '航海技术']]) }, 1))!);
    expect(again!.open.form.boxes).toHaveLength(9);
    expect([again!.resumeId, again!.typed.get(last)]).toEqual(['r', '航海技术']);
  });
  it('an Excel form too', async () => {
    const open = await opened(await xlsx({ name: '登记表', rows: [['姓名', '', '报名序号', '']] } as never));
    const id = open.form.boxes[0]!.id;
    expect((await reopen((await keptFrom({ name: 'a.xlsx', open, resumeId: null, typed: new Map([[id, 'x']]) }, 1))!))!.typed.get(id)).toBe('x');
  });
  const LABELS = ['Full name', 'Email', 'Reference number'];
  const fillable = (labels = LABELS) => pdfForm(labels.map((t, i) => ({ t, x: 40, y: 760 - i * 30 })), labels.map((_, i) => ({ name: `Text${i}`, x: 200, y: 756 - i * 30 })));
  // Lines only: made to be printed and written on.
  const printed = () => {
    const rows = LABELS.map((_, i) => 770 - i * 30);
    return pdfForm(LABELS.map((t, i) => ({ t, x: 46, y: 750 - i * 30 })), [], [...[...rows, 680].map((y): [number, number, number, number] => [40, y, 550, y]), ...[40, 200, 550].map((x): [number, number, number, number] => [x, 680, x, 770])]);
  };
  it.each([['with boxes to type in', fillable, false], ['made to be printed', printed, true]] as const)('a PDF %s comes back, and is saved with what was typed before', async (_, make, flat) => {
    const open = await opened(make());
    expect(Boolean(open.pdf?.flat)).toBe(flat);
    const id = open.form.boxes.find((b) => b.label === 'Reference number')!.id;
    // Through the store, as closing the page does.
    await formDraftKeeper.save((await keptFrom({ name: 'a.pdf', open, resumeId: null, typed: new Map([[id, 'REF-0042']]) }, Date.now()))!, false);
    const again = (await reopen((await formDraftKeeper.load())!, withPdf))!;
    expect([again.typed.get(id), again.open.form.boxes.map((b) => b.label)]).toEqual(['REF-0042', open.form.boxes.map((b) => b.label)]);
    // A page made to be printed is drawn on, which only a browser can: tests/e2e/wordForm.spec.ts saves that one.
    if (flat) return;
    type Page = { getAnnotations: () => Promise<{ fieldValue?: unknown }[]> };
    const held = await withPdf(await writeForm(again.open, again.typed), async (doc) => (await (doc as unknown as { getPage: (n: number) => Promise<Page> }).getPage(1)).getAnnotations());
    expect(held.map((a) => a.fieldValue)).toEqual(['', '', 'REF-0042']);
  });
  it('a PDF whose questions are others by now is not opened', async () => {
    const one = (await keptFrom({ name: 'a.pdf', open: await opened(fillable()), resumeId: null, typed: new Map() }, 1))!;
    expect(await reopen({ ...one, bytes: fillable(['Full name', 'Reference number', 'Email']) }, withPdf)).toBeNull();
  });
  it('is not opened when its questions are read otherwise by now, nor kept when it is very large', async () => {
    const one = await kept();
    expect(await reopen({ ...one, labels: ['姓名', '籍贯'] })).toBeNull();
    expect(await reopen({ ...one, bytes: new Uint8Array([1, 2, 3]) })).toBeNull();
    expect(await keptFrom({ name: 'a', open: await opened(one.bytes), resumeId: null, typed: new Map() }, 1, new Uint8Array(FORM_KEPT_BYTES + 1))).toBeNull();
  });
});

describe.each<[string, FormKeeper]>([['the extension', formDraftKeeper], ['the phone', createLocalStorageFormKeeper(localStorage)]])('kept by %s', (_, keeper) => {
  it('until it is cleared', async () => {
    expect(await keeper.load()).toBeNull();
    const one = await kept();
    expect(await keeper.save(one, false)).toBe(true);
    await keeper.save({ ...one, bytes: new Uint8Array(), name: '改名.docx' }, true);
    expect(await keeper.load()).toEqual({ ...one, name: '改名.docx' });
    await keeper.clear();
    expect(await keeper.load()).toBeNull();
    expect([await disk(), localStorage.length]).toEqual(['{}', 0]);
  });
  it('for a week, and then off the disk', async () => {
    await keeper.save(await kept({ at: Date.now() - 6 * DAY }), false);
    expect(await keeper.load()).not.toBeNull();
    await keeper.save(await kept({ at: Date.now() - 7 * DAY }), false);
    expect(await keeper.load()).toBeNull();
    expect([await disk(), localStorage.length]).toEqual(['{}', 0]);
  });
});

describe('with the vault on', () => {
  it('is sealed, waits while it is locked, and goes when the vault is switched', async () => {
    await saveProfile(createSampleProfile());
    await formDraftKeeper.save(await kept(), false);
    await enableProfileVault('correct horse battery');
    expect(await disk()).not.toContain(FORM_DRAFT_KEY);
    await formDraftKeeper.save(await kept(), false);
    expect(await disk()).not.toContain('0042');
    expect(await disk()).not.toContain('报名序号');
    await lockProfileVault();
    expect(await formDraftKeeper.load()).toBeNull();
    await unlockProfileVault('correct horse battery');
    expect((await formDraftKeeper.load())!.name).toBe('登记表.docx');
    await disableProfileVault('correct horse battery');
    expect(await formDraftKeeper.load()).toBeNull();
  });
  it('a lost passphrase takes it along, and an old one goes at the start of the browser', async () => {
    await saveProfile(createSampleProfile());
    await enableProfileVault('correct horse battery');
    await formDraftKeeper.save(await kept({ at: Date.now() - 8 * DAY }), false);
    await lockProfileVault();
    await forgetOldFormDraft();
    expect(await disk()).not.toContain(FORM_DRAFT_FILE_KEY);
    await unlockProfileVault('correct horse battery');
    await formDraftKeeper.save(await kept(), false);
    await forgetProfileVault();
    expect(await disk()).not.toContain(FORM_DRAFT_KEY);
  });
});

describe('in the card', () => {
  const start = (keeper: FormKeeper, draft: { current: WordFormDraft | null } = { current: null }) => {
    const said = vi.fn();
    const save = vi.fn(async () => true);
    const profile = createSampleProfile();
    const none = { box: '', button: '', primary: '', note: '', row: '', label: '', input: '', select: '', area: '', heading: '', field: '', check: '', empty: '', grid: '', wide: '' };
    const view = render(<WordFormCard draft={draft} profile={profile} resumeId={profile.activeResumeId} read={async () => null} save={save} keep={async () => true} keeper={keeper} withPdf={() => Promise.reject(new Error('no PDF here'))} classes={none} onSay={said} />);
    const pick = async (name: string, body = BODY) => {
      const bytes = await docx(body);
      fireEvent.change(view.container.querySelector('input[type=file]')!, { target: { files: [Object.assign(new File([bytes as BlobPart], name), { arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) })] } });
      await screen.findByText(new RegExp(name));
    };
    return { ...view, said, save, pick };
  };
  const stay = () => screen.getByRole('checkbox', { name: /关掉页面也留着/ });
  const type = (text: string) => fireEvent.change(screen.getByLabelText('报名序号'), { target: { value: text } });

  it('nothing is kept unless it is ticked', async () => {
    const one = start(formDraftKeeper);
    await one.pick('甲.docx');
    type('0042');
    await new Promise((r) => setTimeout(r, 800));
    one.unmount();
    expect(await disk()).toBe('{}');
  });

  it('ticked, it is there the next time, and gone once the file is saved', async () => {
    const one = start(formDraftKeeper);
    await one.pick('甲.docx');
    fireEvent.click(stay());
    type('0042');
    // Closed in the middle of it.
    one.unmount();
    await waitFor(async () => expect(await formDraftKeeper.load()).not.toBeNull());
    const two = start(formDraftKeeper);
    fireEvent.click(await screen.findByRole('button', { name: '接着填' }));
    await waitFor(() => expect((screen.getByLabelText('报名序号') as HTMLInputElement).value).toBe('0042'));
    fireEvent.click(screen.getByRole('button', { name: '保存填好的登记表' }));
    await waitFor(() => expect(two.save).toHaveBeenCalled());
    await waitFor(async () => expect(await disk()).toBe('{}'));
    two.unmount();
    await new Promise((r) => setTimeout(r, 50));
    expect(await disk()).toBe('{}');
  });

  it('another file does not take it away until that one is to be kept, and says so', async () => {
    const one = start(formDraftKeeper);
    await one.pick('甲.docx');
    fireEvent.click(stay());
    type('0042');
    await one.pick('乙.docx');
    expect((stay() as HTMLInputElement).checked).toBe(false);
    expect((await formDraftKeeper.load())!.typed.map(([, v]) => v)).toEqual(['0042']);
    fireEvent.click(stay());
    expect(one.said).toHaveBeenCalledWith(expect.stringContaining('甲.docx'));
    await waitFor(async () => expect((await formDraftKeeper.load())!.name).toBe('乙.docx'), { timeout: 3000 });
  });

  it('unticked, it goes at once', async () => {
    const one = start(formDraftKeeper);
    await one.pick('甲.docx');
    fireEvent.click(stay());
    await waitFor(async () => expect(await formDraftKeeper.load()).not.toBeNull(), { timeout: 3000 });
    fireEvent.click(stay());
    await waitFor(async () => expect(await disk()).toBe('{}'));
  });

  const PHONES = p('应聘登记表') + table([['姓名', '', '紧急联系人电话', ''], ['手机', '', '报名序号', '']]);
  const value = (label: string) => (screen.getByLabelText(label) as HTMLInputElement).value;
  const put = (label: string, text: string) => fireEvent.change(screen.getByLabelText(label), { target: { value: text } });
  it.each([false, true])('a phone number typed by hand is kept only when that is ticked (%s), and is asked for again otherwise', async (ticked) => {
    const one = start(formDraftKeeper);
    await one.pick('甲.docx', PHONES);
    fireEvent.click(stay());
    if (ticked) fireEvent.click(screen.getByRole('checkbox', { name: /手填的电话和地址也留/ }));
    put('报名序号', '0042');
    put('手机', '13911112222');
    put('紧急联系人电话', '13933334444');
    one.unmount();
    await waitFor(async () => expect((await formDraftKeeper.load())?.typed.length).toBe(ticked ? 3 : 1));
    const saved = await disk();
    for (const number of ['13911112222', '13933334444']) expect(saved.includes(number)).toBe(ticked);
    start(formDraftKeeper);
    fireEvent.click(await screen.findByRole('button', { name: '接着填' }));
    await waitFor(() => expect(value('报名序号')).toBe('0042'));
    // Empty, not the number the resume has: the person had written another one there.
    expect([value('手机'), value('紧急联系人电话')]).toEqual(ticked ? ['13911112222', '13933334444'] : ['', '']);
    if (ticked) return expect(screen.queryByText(/没有存/)).toBeNull();
    expect(screen.getByText(/这 2 格要再填一次：紧急联系人电话、手机|这 2 格要再填一次：手机、紧急联系人电话/)).toBeTruthy();
    put('手机', '13911112222');
    expect(screen.getByText(/这 1 格要再填一次：紧急联系人电话/)).toBeTruthy();
  });

  it('a long answer with a phone number in it is kept without that, and says so when it comes back', async () => {
    const one = start(formDraftKeeper);
    await one.pick('甲.docx', PHONES);
    fireEvent.click(stay());
    const essay = '我做过两年后端，也写过不少文档，喜欢把做过的事整理成笔记。'.repeat(4);
    put('报名序号', `${essay}可以打 13911114444 找我。`);
    one.unmount();
    await waitFor(async () => expect((await formDraftKeeper.load())?.typed.map(([, v]) => v)).toEqual([essay]));
    start(formDraftKeeper);
    fireEvent.click(await screen.findByRole('button', { name: '接着填' }));
    expect(await screen.findByText(/请看一眼再补上：报名序号/)).toBeTruthy();
    put('报名序号', `${essay}好。`);
    expect(screen.queryByText(/请看一眼再补上/)).toBeNull();
  });

  it('ticked before the file was looked through and unticked again, nothing is kept', async () => {
    const got = await openForm(await docx(PHONES));
    if ('problem' in got) throw new Error(got.problem);
    let done: (lines: never) => void = () => undefined;
    const slow = { ...got, pdf: { bytes: new Uint8Array(), with: (() => new Promise((r) => (done = r))) as never } };
    render(<WordFormCard draft={{ current: { name: '甲.pdf', open: slow, resumeId: null, typed: new Map() } }} profile={createSampleProfile()} resumeId="sample-zh" read={async () => null} save={async () => true} withPdf={(async () => null) as never} keep={async () => true} keeper={formDraftKeeper} classes={{ box: '', button: '', primary: '', note: '', row: '', label: '', input: '', select: '', area: '', heading: '', field: '', check: '', empty: '', grid: '', wide: '' }} onSay={() => undefined} />);
    fireEvent.click(stay());
    expect((stay() as HTMLInputElement).checked).toBe(true);
    fireEvent.click(stay());
    done([] as never);
    await new Promise((r) => setTimeout(r, 50));
    expect((stay() as HTMLInputElement).checked).toBe(false);
    expect(await formDraftKeeper.load()).toBeNull();
  });

  it('a file that cannot be looked through is asked about as well', async () => {
    const got = await openForm(await docx(PHONES));
    if ('problem' in got) throw new Error(got.problem);
    expect(await reachInForm(got)).toEqual([]);
    const pdf = (numPages: number) => ({ ...got, pdf: { bytes: new Uint8Array(), with: (async (_: unknown, use: (d: unknown) => unknown) => use({ numPages, getPage: async () => ({ getTextContent: async () => ({ items: [{ str: '电话：010-12345678', hasEOL: true }] }) }) })) as never } });
    expect(await reachInForm(pdf(1))).toEqual(['电话：010-12345678']);
    expect(await reachInForm(pdf(31))).toBeNull();
    expect(await reachInForm({ ...got, pdf: { bytes: new Uint8Array(), with: (async () => Promise.reject(new Error('x'))) as never } })).toBeNull();
  });

  it('a phone number already in the file is pointed out once, before the file is stored', async () => {
    const one = start(formDraftKeeper);
    await one.pick('甲.docx', p('应聘登记表') + p('咨询电话：010-12345678') + table([['姓名', '', '报名序号', ''], ['手机', '13911112222', '家庭住址', '']]));
    fireEvent.click(stay());
    expect(await screen.findByText(/原来就写着电话或地址：咨询电话：010-12345678、13911112222/)).toBeTruthy();
    expect((stay() as HTMLInputElement).checked).toBe(false);
    expect(await formDraftKeeper.load()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '那就不留' }));
    expect(screen.queryByText(/原来就写着/)).toBeNull();
    fireEvent.click(stay());
    fireEvent.click(await screen.findByRole('button', { name: '照样留着' }));
    expect((stay() as HTMLInputElement).checked).toBe(true);
    await waitFor(async () => expect(await formDraftKeeper.load()).not.toBeNull());
  });

  it('says so when it cannot be kept', async () => {
    const one = start({ load: async () => null, save: async () => false, clear: async () => undefined });
    await one.pick('甲.docx');
    fireEvent.click(stay());
    await waitFor(() => expect(one.said).toHaveBeenCalledWith(expect.stringContaining('没能留住')), { timeout: 3000 });
    expect((stay() as HTMLInputElement).checked).toBe(false);
  });
});
