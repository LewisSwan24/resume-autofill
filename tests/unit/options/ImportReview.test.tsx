import { readFileSync } from 'node:fs';
import path from 'node:path';
import mammoth from 'mammoth';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import App from '../../../entrypoints/options/App';
import { ImportReview } from '../../../entrypoints/options/ImportReview';
import { setLanguage } from '../../../src/i18n';
import { draftToResume } from '../../../src/import/draft';
import { extractDocx } from '../../../src/import/extract/docx';
import { extractPdf, type PdfLoader } from '../../../src/import/extract/pdf';
import type { TextLine } from '../../../src/import/extract/types';
import { parseResume, type Draft } from '../../../src/import/parse';
import { ProfileSchema, ResumeSchema } from '../../../src/schema';
import { getFile, listFiles, loadProfile, resetFileStoreForTests, saveProfile } from '../../../src/storage';

const read = vi.hoisted(() => ({ result: { ok: false, reason: 'failed' } as unknown }));
vi.mock('../../../src/import/read', () => ({ readResumeFile: async () => read.result }));
const disk = vi.hoisted(() => ({ fail: false, hold: null as Promise<void> | null }));
vi.mock('../../../src/storage', async (original) => {
  const real = await original<typeof import('../../../src/storage')>();
  return {
    ...real,
    putFile: async (...args: Parameters<typeof real.putFile>) => {
      if (disk.hold) await disk.hold;
      if (disk.fail) throw new Error('The disk is full');
      return real.putFile(...args);
    },
  };
});

const LINES: TextLine[] = ['Mia Harper', 'mia.harper@example.com', 'Experience', 'Fictional Studio'].map((text) => ({ text, cells: [text], page: 1, fontSize: 0 }));
const DRAFT: Draft = {
  locale: 'en-AU',
  fields: [
    { path: 'basics.givenName', value: 'Mia', certainty: 'check', line: 0 },
    { path: 'contact.email', value: 'mia.harper@example.com', certainty: 'high', line: 1 },
    { path: 'work.0.company', value: 'Fictional Studio', certainty: 'check', line: 3 },
    { path: 'work.0.startDate', value: '2020-02', certainty: 'high', line: 3 },
    { path: 'work.0.current', value: 'true', certainty: 'high', line: 3 },
    { path: 'education.0.degree', value: 'bachelor', certainty: 'check', line: 3 },
  ],
};

beforeEach(() => {
  disk.fail = false;
  disk.hold = null;
  fakeBrowser.reset();
  setLanguage('en');
});
afterEach(async () => {
  cleanup();
  await resetFileStoreForTests();
});

describe('the check page', () => {
  it('marks what was inferred and counts it, and leaves what is proven plain', () => {
    render(<ImportReview fileName="mine.pdf" lines={LINES} draft={DRAFT} onCancel={() => undefined} onSave={() => undefined} />);
    const row = (path: string) => document.querySelector(`[data-path="${path}"]`)!;
    expect(row('basics.givenName').className).toContain('is-check');
    expect(row('contact.email').className).not.toContain('is-check');
    expect(screen.getByText(/3 fields? to check/i)).toBeTruthy();
  });

  it('shows the line a field came from', () => {
    render(<ImportReview fileName="mine.pdf" lines={LINES} draft={DRAFT} onCancel={() => undefined} onSave={() => undefined} />);
    fireEvent.click(screen.getByRole('button', { name: /show the file text/i }));
    fireEvent.focus(within(document.querySelector('[data-path="contact.email"]')!).getByRole('textbox'));
    expect(document.getElementById('raf-source-1')!.className).toContain('is-active');
  });

  it('shows each English test read as a row of its own: the test as a choice, then its score', () => {
    const lines: TextLine[] = ['示例同学', '技能证书', '英语六级 520 分'].map((text) => ({ text, cells: [text], page: 1, fontSize: 0 }));
    const draft: Draft = {
      locale: 'zh-CN',
      fields: [
        { path: 'basics.givenName', value: '同学', certainty: 'check', line: 0 },
        { path: 'languages.0.language', value: '英语', certainty: 'check', line: 2 },
        { path: 'languages.0.tests.0.test', value: 'cet6', certainty: 'check', line: 2 },
        { path: 'languages.0.tests.0.score', value: '520', certainty: 'check', line: 2 },
      ],
    };
    render(<ImportReview fileName="mine.pdf" lines={lines} draft={draft} onCancel={() => undefined} onSave={() => undefined} />);
    const group = screen.getByRole('group', { name: /^Languages 1/ });
    const test = within(group).getByLabelText('Test 1') as HTMLSelectElement;
    expect(test.value).toBe('cet6');
    expect(test.selectedOptions[0]!.textContent).toBe('CET-6');
    expect((within(group).getByLabelText('Test 1 · Score') as HTMLInputElement).value).toBe('520');
  });

  it('gives what was edited to the save, and shows file text as text', () => {
    const onSave = vi.fn();
    const hostile = [{ text: '<img src=x onerror=alert(1)>', cells: ['x'], page: 1, fontSize: 0 }];
    render(<ImportReview fileName="mine.pdf" lines={hostile} draft={DRAFT} onCancel={() => undefined} onSave={onSave} />);
    expect(document.querySelector('.raf-review img')).toBeNull();
    fireEvent.change(within(document.querySelector('[data-path="basics.givenName"]')!).getByRole('textbox'), { target: { value: 'Amelia' } });
    fireEvent.click(screen.getByRole('button', { name: /save as a new resume/i }));
    expect(onSave.mock.calls[0]![0].fields[0]).toMatchObject({ path: 'basics.givenName', value: 'Amelia' });
    expect(onSave.mock.calls[0]![1]).toBe('mine');
  });
});

describe('choosing what to keep', () => {
  const draft: Draft = {
    locale: 'en-AU',
    fields: [
      { path: 'projects.0.name', value: 'Paper Boats', certainty: 'check', line: 0 },
      { path: 'projects.1.name', value: 'Old Windmill', certainty: 'check', line: 1 },
      { path: 'skills.0.name', value: 'Figma', certainty: 'check', line: 2 },
      { path: 'skills.1.name', value: 'Miro', certainty: 'check', line: 2, skip: true },
    ],
  };

  it('leaves out an entry, puts it back, and saves only what was kept', () => {
    const onSave = vi.fn();
    render(<ImportReview fileName="a.pdf" lines={LINES} draft={draft} onCancel={() => undefined} onSave={onSave} />);
    const kept = () => (onSave.mock.lastCall![0] as Draft).fields.filter((f) => !f.skip).map((f) => f.value);
    const save = () => fireEvent.click(screen.getByRole('button', { name: /save as a new resume/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Leave out Projects 2' }));
    expect(document.querySelector('[data-path="projects.1.name"]')).toBeNull();
    expect(screen.getByText(/Old Windmill This will not be saved/)).toBeTruthy();
    save();
    expect(kept()).toEqual(['Paper Boats', 'Figma']);
    fireEvent.click(screen.getByRole('button', { name: 'Put back Projects 2' }));
    save();
    expect(kept()).toEqual(['Paper Boats', 'Old Windmill', 'Figma']);
  });

  it('shows how well a language is spoken in words, not as the code it is kept by', () => {
    const native: Draft = { locale: 'en-AU', fields: [{ path: 'languages.0.proficiency', value: 'native', certainty: 'check', line: 0 }] };
    render(<ImportReview fileName="a.pdf" lines={LINES} draft={native} onCancel={() => undefined} onSave={() => undefined} />);
    const choice = within(document.querySelector<HTMLElement>('[data-path="languages.0.proficiency"]')!).getByRole('combobox') as HTMLSelectElement;
    expect(choice.value).toBe('native');
    expect(choice.selectedOptions[0]!.textContent).not.toBe('native');
  });

  it('shows every skill read, with the ones to save ticked', () => {
    const onSave = vi.fn();
    render(<ImportReview fileName="a.pdf" lines={LINES} draft={draft} onCancel={() => undefined} onSave={onSave} />);
    expect(screen.getByText(/1 chosen of the 2 read/)).toBeTruthy();
    expect((screen.getByRole('checkbox', { name: 'Figma' }) as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Figma' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Miro' }));
    fireEvent.click(screen.getByRole('button', { name: /save as a new resume/i }));
    expect((onSave.mock.lastCall![0] as Draft).fields.filter((f) => !f.skip).map((f) => f.value)).toEqual(['Paper Boats', 'Old Windmill', 'Miro']);
  });
});

describe('what a real file reads into', () => {
  const CMAPS = `${path.resolve('node_modules/pdfjs-dist/cmaps').split(path.sep).join('/')}/`;
  const linesOf = async (name: string): Promise<TextLine[]> => {
    const data = new Uint8Array(readFileSync(path.join('fixtures', 'resume-samples', name)));
    const r = name.endsWith('.pdf')
      ? await extractPdf(data, getDocument as unknown as PdfLoader, CMAPS)
      : await extractDocx(data, (i) => mammoth.convertToHtml({ buffer: Buffer.from(i.arrayBuffer) } as never));
    if (!r.ok) throw new Error(`${name}: ${r.reason}`);
    return r.lines;
  };

  it.each(['zh-single.pdf', 'en-single.pdf', 'en-two-columns.pdf', 'zh-table.docx', 'en.docx'])('%s: every row has words on it and survives the save', async (name) => {
    const lines = await linesOf(name);
    const draft = parseResume(lines);
    render(<ImportReview fileName={name} lines={lines} draft={draft} onCancel={() => undefined} onSave={() => undefined} />);
    const rows = [...document.querySelectorAll('[data-path]')];
    expect(rows.length).toBeGreaterThan(5);
    for (const row of rows) expect(row.querySelector('label')!.textContent, row.getAttribute('data-path')!).not.toMatch(/options.|^s*$/);
    for (const legend of document.querySelectorAll('legend')) expect(legend.textContent).not.toMatch(/options./);

    const saved = draftToResume(draft, { id: 'x', title: 't' }) as unknown as Record<string, unknown>;
    for (const f of draft.fields) {
      const got = f.path.split('.').reduce<unknown>((bag, part) => (bag as Record<string, unknown> | undefined)?.[part], saved);
      expect(String(got), f.path).toBe(f.value.trim());
    }
  });

  it('has a name for the part that introduces the applicant', () => {
    const about: Draft = { locale: 'en-AU', fields: [{ path: 'selfIntroduction', value: 'Fictional words.', certainty: 'check', line: 0 }] };
    render(<ImportReview fileName="a.pdf" lines={LINES} draft={about} onCancel={() => undefined} onSave={() => undefined} />);
    expect(document.querySelector('legend')!.textContent).toBe('About me');
  });

  it('says where a place belongs when it is not the address', () => {
    const lines = [{ text: '籍贯：四川成都', cells: ['籍贯：四川成都'], page: 1, fontSize: 0 }];
    const native: Draft = { locale: 'zh-CN', fields: [{ path: 'basics.nativePlace.city', value: '成都', certainty: 'check', line: 0 }] };
    render(<ImportReview fileName="a.pdf" lines={lines} draft={native} onCancel={() => undefined} onSave={() => undefined} />);
    expect(document.querySelector('[data-path="basics.nativePlace.city"] label')!.textContent).toBe('Native place');
  });
});

describe('uploading from the options page', () => {
  const existing = ProfileSchema.parse({
    schemaVersion: 1,
    resumes: [ResumeSchema.parse({ id: 'r1', title: 'Old', locale: 'en-AU', contact: { email: 'old@example.com' } })],
    activeResumeId: 'r1',
    settings: { uiLanguage: 'en' },
  });

  async function upload(name = 'mine.pdf') {
    await saveProfile(existing);
    render(<App autosaveDelayMs={20} />);
    await screen.findByRole('tab', { name: /Editor/ });
    const before = JSON.stringify(await loadProfile());
    fireEvent.change(screen.getByLabelText(/upload a resume/i), { target: { files: [new File(['x'], name, { type: 'application/pdf' })] } });
    return before;
  }

  it('cancelling writes nothing at all', async () => {
    read.result = { ok: true, lines: LINES, pages: 1, draft: DRAFT };
    const before = await upload();
    await screen.findByRole('region', { name: /what the file says/i });
    expect(JSON.stringify(await loadProfile())).toBe(before);
    expect(await listFiles()).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: /cancel/i }));
    await waitFor(() => expect(screen.queryByRole('region', { name: /what the file says/i })).toBeNull());
    expect(JSON.stringify(await loadProfile())).toBe(before);
    expect(await listFiles()).toEqual([]);
  });

  it('saving adds a new active resume, keeps the file with it, and leaves the old one alone', async () => {
    read.result = { ok: true, lines: LINES, pages: 1 };
    await upload();
    await screen.findByRole('region', { name: /what the file says/i });
    fireEvent.click(screen.getByRole('button', { name: /save as a new resume/i }));
    await waitFor(async () => expect((await loadProfile()).resumes).toHaveLength(2), { timeout: 4000 });
    const profile = await loadProfile();
    const old = profile.resumes.find((r) => r.id === 'r1')!;
    const added = profile.resumes.find((r) => r.id !== 'r1')!;
    expect(old.contact.email).toBe('old@example.com');
    expect(profile.activeResumeId).toBe(added.id);
    expect(added.attachments.resumeFileId).toBeTruthy();
    expect((await getFile(added.attachments.resumeFileId!))?.name).toBe('mine.pdf');
  });

  const updateButton = () => screen.getByRole('button', { name: 'Update “Old”' });

  it('updates the resume that is open: what the file says goes in, the rest stays, and no second resume appears', async () => {
    read.result = { ok: true, lines: LINES, pages: 1 };
    await upload('newer.pdf');
    await screen.findByRole('region', { name: /what the file says/i });
    fireEvent.click(updateButton());
    await waitFor(async () => expect((await loadProfile()).resumes[0]!.contact.email).toBe('mia.harper@example.com'), { timeout: 4000 });
    const { resumes, activeResumeId } = await loadProfile();
    expect(resumes).toHaveLength(1);
    expect(activeResumeId).toBe('r1');
    expect(resumes[0]!.title).toBe('Old');
    expect((await getFile(resumes[0]!.attachments.resumeFileId!))?.name).toBe('newer.pdf');
    expect(screen.queryByRole('region', { name: /what the file says/i })).toBeNull();
  });

  it('undoes an update, and keeps only the file in use', async () => {
    read.result = { ok: true, lines: LINES, pages: 1 };
    await upload();
    await screen.findByRole('region', { name: /what the file says/i });
    fireEvent.click(updateButton());
    fireEvent.click(await screen.findByRole('button', { name: 'Undo' }, { timeout: 4000 }));
    await waitFor(async () => expect((await loadProfile()).resumes[0]!.contact.email).toBe('old@example.com'), { timeout: 4000 });
    expect((await loadProfile()).resumes[0]!.attachments.resumeFileId).toBeUndefined();
    await waitFor(async () => expect(await listFiles()).toEqual([]), { timeout: 4000 });
  });

  it('stores nothing when the file cannot be stored during an update', async () => {
    read.result = { ok: true, lines: LINES, pages: 1 };
    const before = await upload();
    await screen.findByRole('region', { name: /what the file says/i });
    disk.fail = true;
    fireEvent.click(updateButton());
    expect(await screen.findByText(/could not be saved/i)).toBeTruthy();
    expect(JSON.stringify(await loadProfile())).toBe(before);
  });

  it('does not offer to put a file into a resume in the other language', async () => {
    read.result = { ok: true, lines: LINES, pages: 1 };
    await upload();
    await screen.findByRole('region', { name: /what the file says/i });
    fireEvent.click(within(document.querySelector<HTMLElement>('.raf-review__fields')!).getByRole('radio', { name: 'zh-CN' }));
    expect(screen.queryByRole('button', { name: /^Update/ })).toBeNull();
  });

  it('leads with the update when the file is from the same person, whichever way the name was read', async () => {
    const target = ResumeSchema.parse({ id: 'r1', title: 'Old', locale: 'en-AU', basics: { givenName: 'M.' }, contact: { email: 'Mia.Harper@example.com' } });
    const view = render(<ImportReview fileName="a.pdf" lines={LINES} draft={DRAFT} target={target} onUpdate={() => undefined} onCancel={() => undefined} onSave={() => undefined} />);
    expect(updateButton().className).toContain('primary');
    expect(screen.getByRole('button', { name: /save as a new resume/i }).className).not.toContain('primary');
    view.unmount();
    render(<ImportReview fileName="a.pdf" lines={LINES} draft={DRAFT} target={existing.resumes[0]!} onUpdate={() => undefined} onCancel={() => undefined} onSave={() => undefined} />);
    expect(updateButton().className).not.toContain('primary');
  });

  const deferred = <T,>() => {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>((r) => (resolve = r));
    return { promise, resolve };
  };
  const choose = (name: string) =>
    fireEvent.change(screen.getByLabelText(/upload a resume/i), { target: { files: [new File(['x'], name, { type: 'application/pdf' })] } });
  const review = () => screen.findByRole('region', { name: /what the file says/i });
  const box = (path: string) => within(document.querySelector(`[data-path="${path}"]`)!).getByRole('textbox') as HTMLInputElement;

  it('checks the file chosen last, whichever finishes first', async () => {
    const first = deferred<unknown>();
    const second = deferred<unknown>();
    read.result = first.promise;
    await upload('first.pdf');
    read.result = second.promise;
    choose('second.pdf');
    second.resolve({ ok: true, lines: LINES, pages: 1 });
    expect(await screen.findByText(/second\.pdf/)).toBeTruthy();
    first.resolve({ ok: true, lines: LINES, pages: 1 });
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.getByText(/second\.pdf/)).toBeTruthy();
    expect(screen.queryByText(/first\.pdf/)).toBeNull();
  });

  it('starts over when another file is chosen, with nothing typed for the first one carried across', async () => {
    read.result = { ok: true, lines: ['Mia Harper', 'mia.harper@example.com'].map((text) => ({ text, cells: [text], page: 1, fontSize: 0 })), pages: 1 };
    await upload('first.pdf');
    await review();
    fireEvent.change(box('contact.email'), { target: { value: 'typed@example.com' } });
    choose('second.pdf');
    await screen.findByText(/second\.pdf/);
    expect(box('contact.email').value).toBe('mia.harper@example.com');
    expect((screen.getByLabelText(/resume name/i) as HTMLInputElement).value).toBe('second');
  });

  it('keeps a file chosen while another is being saved', async () => {
    const hold = deferred<void>();
    read.result = { ok: true, lines: LINES, pages: 1 };
    await upload('first.pdf');
    await review();
    disk.hold = hold.promise;
    fireEvent.click(screen.getByRole('button', { name: /save as a new resume/i }));
    choose('second.pdf');
    await screen.findByText(/second\.pdf/);
    disk.hold = null;
    hold.resolve();
    await waitFor(async () => expect((await loadProfile()).resumes).toHaveLength(2), { timeout: 4000 });
    expect(screen.getByText(/second\.pdf/)).toBeTruthy();
    expect((await loadProfile()).resumes.map((r) => r.title)).toContain('first');
  });

  it('says so when the file cannot be stored, and lets the save be tried again', async () => {
    read.result = { ok: true, lines: LINES, pages: 1 };
    const before = await upload();
    await review();
    disk.fail = true;
    fireEvent.click(screen.getByRole('button', { name: /save as a new resume/i }));
    expect(await screen.findByText(/could not be saved/i)).toBeTruthy();
    expect(JSON.stringify(await loadProfile())).toBe(before);
    const save = screen.getByRole('button', { name: /save as a new resume/i }) as HTMLButtonElement;
    expect(save.disabled).toBe(false);
    disk.fail = false;
    fireEvent.click(save);
    await waitFor(async () => expect((await loadProfile()).resumes).toHaveLength(2), { timeout: 4000 });
    expect(screen.queryByText(/could not be saved/i)).toBeNull();
  });

  it('stays on the page and stores nothing when what was typed is not valid', async () => {
    read.result = { ok: true, lines: ['Mia Harper', 'Experience', 'Fictional Studio 2020-02 - Present'].map((text) => ({ text, cells: [text], page: 1, fontSize: 0 })), pages: 1 };
    const before = await upload();
    await review();
    fireEvent.change(box('work.0.startDate'), { target: { value: 'not a date' } });
    fireEvent.click(screen.getByRole('button', { name: /save as a new resume/i }));
    await screen.findByRole('alert');
    await review();
    expect(document.querySelector('[data-path="work.0.startDate"] [aria-invalid="true"]')).toBeTruthy();
    expect(await listFiles()).toEqual([]);
    expect(JSON.stringify(await loadProfile())).toBe(before);
    const save = screen.getByRole('button', { name: /save as a new resume/i }) as HTMLButtonElement;
    expect(save.disabled).toBe(false);
  });

  it('remembers what was typed when another tab is looked at', async () => {
    read.result = { ok: true, lines: ['Mia Harper', 'mia.harper@example.com'].map((text) => ({ text, cells: [text], page: 1, fontSize: 0 })), pages: 1 };
    await upload();
    await review();
    fireEvent.change(screen.getByLabelText(/resume name/i), { target: { value: 'For the studio' } });
    fireEvent.change(box('contact.email'), { target: { value: 'typed@example.com' } });
    fireEvent.click(screen.getByRole('tab', { name: /settings/i }));
    expect(screen.queryByRole('region', { name: /what the file says/i })).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: /editor/i }));
    await review();
    expect(box('contact.email').value).toBe('typed@example.com');
    expect((screen.getByLabelText(/resume name/i) as HTMLInputElement).value).toBe('For the studio');
  });

  it('shows no identity number, and no more of a file than it reads', async () => {
    const many = ['Mia Harper', 'Passport: E12345678', ...Array.from({ length: 100_000 }, (_, i) => `Line ${i}`)];
    read.result = { ok: true, lines: many.map((text) => ({ text, cells: [text], page: 1, fontSize: 0 })), pages: 1 };
    await upload();
    const source = await review();
    // Folded until asked for, and it says why.
    expect(source.textContent).not.toContain('Mia Harper');
    expect(source.textContent).toMatch(/passport or ID number/i);
    expect(screen.getByRole('button', { name: /show the file text/i }).getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: /show the file text/i }));
    expect(screen.getByRole('button', { name: /hide the file text/i }).getAttribute('aria-expanded')).toBe('true');
    expect(source.textContent).toContain('Mia Harper');
    expect(source.textContent).not.toContain('E12345678');
    expect(source.querySelectorAll('li').length).toBeLessThanOrEqual(2000);
  });

  it.each([
    ['encrypted', /password/i],
    ['no_text', /no text/i],
    ['unsupported', /\.docx/i],
    ['too_large', /10 MB/i],
    ['failed', /could not be read/i],
  ])('says why a file cannot be read: %s', async (reason, message) => {
    read.result = { ok: false, reason };
    const before = await upload();
    expect(await screen.findByText(message)).toBeTruthy();
    expect(JSON.stringify(await loadProfile())).toBe(before);
  });
});
