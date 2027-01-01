// Filling a PDF with boxes to type in: what each box asks, and the file with the answers in it, through the real pdf.js.
import { describe, expect, it } from 'vitest';
import { answersFor, formKind, isFormToFill, mayHaveBoxes, openForm, usePdf, writeForm, type OpenForm, type PdfFormLoader, type WithPdf } from '../../../src/wordForm';
import { createSampleProfile } from '../../../src/schema/samples';
import { pdfForm, type PdfField } from './makePdf';

const en = structuredClone(createSampleProfile().resumes.find((r) => r.id === 'sample-en')!);
const now = new Date('2026-12-29T00:00:00');
const loader = async (): Promise<PdfFormLoader> => (await import('pdfjs-dist/legacy/build/pdf.min.mjs')).getDocument as PdfFormLoader;
const withPdf: WithPdf = async (data, use) => usePdf(await loader(), data, use);

type Words = Parameters<typeof pdfForm>[0];
async function open(words: Words, fields: PdfField[]): Promise<OpenForm> {
  const got = await openForm(pdfForm(words, fields), withPdf);
  if ('problem' in got) throw new Error(got.problem);
  return got;
}
const answered = (o: OpenForm) => answersFor(o.form, en, { now });
/** Every field of a saved file with what it holds. */
const held = (bytes: Uint8Array): Promise<Record<string, unknown>> =>
  withPdf(bytes, async (doc) => {
    const out: Record<string, unknown> = {};
    for (let n = 1; n <= doc.numPages; n += 1) for (const a of await (await doc.getPage(n)).getAnnotations()) out[a.fieldName!] = Array.isArray(a.fieldValue) ? a.fieldValue[0] : a.fieldValue;
    return out;
  });

const WORDS: Words = [
  { t: 'EMPLOYMENT APPLICATION FORM', x: 40, y: 800, size: 16 },
  { t: 'Full name', x: 40, y: 760 }, { t: 'Date of birth', x: 320, y: 760 },
  { t: 'Email', x: 40, y: 730 }, { t: 'Phone', x: 320, y: 730 },
  { t: 'Do you have the right to work in Australia?', x: 40, y: 700 }, { t: 'Yes', x: 296, y: 700 }, { t: 'No', x: 346, y: 700 },
  { t: 'EMPLOYMENT HISTORY', x: 40, y: 660, size: 13 },
  { t: 'Employer', x: 40, y: 640 }, { t: 'Position', x: 200, y: 640 }, { t: 'From', x: 360, y: 640 },
  { t: 'Please complete every part of this form in full before you send it back to us by mail.', x: 40, y: 570 },
  { t: 'Applicant signature', x: 40, y: 540 }, { t: 'Date', x: 360, y: 540 },
  { t: 'OFFICE USE ONLY', x: 40, y: 500, size: 13 }, { t: 'Interviewed by', x: 40, y: 480 },
];
const FIELDS: PdfField[] = [
  { name: 'Text1', x: 120, y: 756 }, { name: 'Text2', x: 400, y: 756 }, { name: 'Text3', x: 120, y: 726 }, { name: 'Text4', x: 400, y: 726 },
  { name: 'Check Box1', x: 280, y: 698, w: 12, h: 12, kind: 'tick' }, { name: 'Check Box2', x: 330, y: 698, w: 12, h: 12, kind: 'tick' },
  ...[620, 600].flatMap((y, i): PdfField[] => [{ name: `a${i}`, x: 38, y, w: 155 }, { name: `b${i}`, x: 198, y, w: 155 }, { name: `c${i}`, x: 358, y, w: 100 }]),
  { name: 'Text9', x: 140, y: 536 }, { name: 'Text10', x: 400, y: 536 }, { name: 'Text11', x: 140, y: 476 },
];

describe('a PDF with boxes to type in', () => {
  it('goes by the words printed beside and over the boxes, and saves the answers into them', async () => {
    const o = await open(WORDS, FIELDS);
    expect(formKind(o)).toBe('pdf');
    expect(isFormToFill(o)).toBe(true);
    const got = answered(o);
    expect(got.map((a) => `${a.part}/${a.row ?? ''}/${a.label}=${a.value}`)).toEqual([
      'EMPLOYMENT APPLICATION FORM//Full name=Zhiyuan Lin', 'EMPLOYMENT APPLICATION FORM//Date of birth=15/03/2002',
      'EMPLOYMENT APPLICATION FORM//Email=zhiyuan.lin@example.com', 'EMPLOYMENT APPLICATION FORM//Phone=0412345678',
      'EMPLOYMENT APPLICATION FORM//Do you have the right to work in Australia?=Yes',
      'EMPLOYMENT HISTORY/1/Employer=ByteDance', 'EMPLOYMENT HISTORY/1/Position=Data Analyst Intern', 'EMPLOYMENT HISTORY/1/From=11/2025',
      'EMPLOYMENT HISTORY/2/Employer=Tencent', 'EMPLOYMENT HISTORY/2/Position=Backend Developer Intern', 'EMPLOYMENT HISTORY/2/From=06/2023',
    ]);
    const saved = await held(await writeForm(o, new Map(got.map((a) => [a.id, a.value]))));
    expect(saved).toMatchObject({ Text1: 'Zhiyuan Lin', Text3: 'zhiyuan.lin@example.com', a0: 'ByteDance', b1: 'Backend Developer Intern', Text9: '', Text10: '', Text11: '' });
    expect(saved['Check Box1']).toBe('Yes');
    expect(saved['Check Box2']).toBe('Off');
  }, 20_000);

  it('goes by what a box says for a screen reader, lists, round buttons and numbered lines', async () => {
    const o = await open([{ t: 'Page 1', x: 40, y: 20 }], [
      { name: 'x1', x: 40, y: 760, tip: 'Enter your first name' }, { name: 'x2', x: 300, y: 760, tip: 'Last name' }, { name: 'x3', x: 40, y: 730, tip: 'Email address' },
      { name: 't', x: 300, y: 730, kind: 'choice', options: ['Select one', 'Mr', 'Ms'], tip: 'Title' },
      { name: 'v', x: 40, y: 700, w: 12, h: 12, kind: 'radio', on: 'Yes', tip: 'Do you require visa sponsorship?' }, { name: 'v', x: 80, y: 700, w: 12, h: 12, kind: 'radio', on: 'No' },
      { name: 'School 1', x: 40, y: 660 }, { name: 'Degree 1', x: 300, y: 660 }, { name: 'School 2', x: 40, y: 640 }, { name: 'Degree 2', x: 300, y: 640 },
    ]);
    const got = answered(o);
    expect(got.map((a) => `${a.row ?? ''}/${a.label}=${a.value}`)).toEqual([
      '/first name=Zhiyuan', '/Last name=Lin', '/Email address=zhiyuan.lin@example.com', '/Title=Mr', '/Do you require visa sponsorship?=No',
      '1/School=The Australian National University', '1/Degree=Master', '2/School=Zhejiang University', '2/Degree=Bachelor',
    ]);
    const saved = await held(await writeForm(o, new Map(got.map((a) => [a.id, a.value]))));
    expect(saved).toMatchObject({ x1: 'Zhiyuan', t: 'Mr', v: 'No', 'School 2': 'Zhejiang University' });
  }, 20_000);

  it('reads two referees side by side as two people', async () => {
    const o = await open(
      [{ t: 'Referees', x: 40, y: 790, size: 14 }, { t: 'Referee 1', x: 150, y: 770 }, { t: 'Referee 2', x: 350, y: 770 }, { t: 'Name', x: 40, y: 745 }, { t: 'Position', x: 40, y: 720 }, { t: 'Phone', x: 40, y: 695 }, { t: 'Notice period', x: 40, y: 650 }],
      [...[741, 716, 691].flatMap((y, i): PdfField[] => [{ name: `L${i}x`, x: 140, y }, { name: `R${i}x`, x: 340, y }]), { name: 'Text9', x: 140, y: 646 }],
    );
    expect(answered(o).map((a) => `${a.part}/${a.row ?? ''}/${a.label}=${a.value}`)).toEqual([
      ...en.referees.flatMap((r, i) => [`Referees/${i + 1}/Name=${r.name}`, `Referees/${i + 1}/Position=${r.title}`, `Referees/${i + 1}/Phone=${r.phone}`]), 'Referees//Notice period=',
    ]);
  }, 20_000);

  it('gives the words between two lines to the box they belong to', async () => {
    const o = await open(
      [{ t: 'Name', x: 40, y: 760 }, { t: 'Last', x: 100, y: 744 }, { t: 'First', x: 260, y: 744 }, { t: 'Address', x: 40, y: 720 }, { t: 'Street', x: 100, y: 704 }, { t: 'City', x: 260, y: 704 }, { t: 'Phone', x: 40, y: 680 }, { t: 'E-mail', x: 300, y: 680 }],
      [{ name: 'Text1', x: 100, y: 756 }, { name: 'Text2', x: 260, y: 756 }, { name: 'Text3', x: 100, y: 716 }, { name: 'Text4', x: 260, y: 716 }, { name: 'Text5', x: 100, y: 676 }, { name: 'Text6', x: 345, y: 676 }],
    );
    expect(answered(o).map((a) => `${a.label}=${a.value}`)).toEqual(['Last name=Lin', 'First name=Zhiyuan', 'Street address=1 Example St', 'City=Canberra', 'Phone=0412345678', 'E-mail=zhiyuan.lin@example.com']);
  }, 20_000);

  it('takes a question under one box and over a larger one for the larger one', async () => {
    const o = await open(
      [{ t: 'Full name', x: 40, y: 760 }, { t: 'Why are you interested in this role?', x: 40, y: 738 }],
      [{ name: 'q1', x: 100, y: 754 }, { name: 'q2', x: 40, y: 640, w: 500, h: 84, kind: 'area' }],
    );
    expect(o.form.boxes.map((b) => b.label)).toEqual(['Full name', 'Why are you interested in this role?']);
  }, 20_000);

  it('reads a label that runs over two lines whole', async () => {
    const o = await open(
      [{ t: 'Surname', x: 40, y: 760 }, { t: 'Given', x: 300, y: 766 }, { t: 'names', x: 300, y: 753 }, { t: 'Email', x: 40, y: 726 }, { t: 'Position', x: 300, y: 732 }, { t: 'applied for', x: 300, y: 719 }],
      [{ name: 'q1', x: 100, y: 754 }, { name: 'q2', x: 360, y: 754 }, { name: 'q3', x: 100, y: 720 }, { name: 'q4', x: 360, y: 720 }],
    );
    expect(answered(o).map((a) => `${a.label}=${a.value}`)).toEqual(['Surname=Lin', 'Given names=Zhiyuan', 'Email=zhiyuan.lin@example.com', 'Position applied for=Graduate Software Engineer']);
  }, 20_000);

  it('asks nothing for a box that is locked, tiny, off the page, filled already or a promise', async () => {
    const o = await open([{ t: 'Full name', x: 40, y: 760 }, { t: 'I agree to the terms', x: 60, y: 700 }], [
      { name: 'Text1', x: 120, y: 756 }, { name: 'a', x: 40, y: 730, kind: 'locked', tip: 'Phone' }, { name: 'b', x: 40, y: 720, w: 3, h: 3, tip: 'ID number' },
      { name: 'c', x: 900, y: 730, tip: 'Passport number' }, { name: 'd', x: 40, y: 740, tip: 'Position applied for', value: 'Analyst' }, { name: 'e', x: 40, y: 698, w: 12, h: 12, kind: 'tick' },
      { name: 'f', x: 300, y: 730, kind: 'password', tip: 'Password' },
    ]);
    expect(o.form.boxes.map((b) => b.label)).toEqual(['Full name']);
  }, 20_000);

  it('is through with a file that holds far too much in a few seconds', async () => {
    const words = Array.from({ length: 9000 }, (_, i) => ({ t: `${'word '.repeat(6)}${i}`, x: 40 + (i % 3) * 170, y: 800 - (i % 380) * 2 }));
    const fields = Array.from({ length: 1500 }, (_, i): PdfField => ({ name: `Text${i}`, x: 40 + (i % 5) * 100, y: 40 + (i % 300) * 2.5, w: 60, h: 8 }));
    const bytes = pdfForm(words, fields);
    const started = performance.now();
    await openForm(bytes, withPdf);
    expect(performance.now() - started).toBeLessThan(15_000);
  }, 40_000);

  it('says so when a PDF is only made to be printed', async () => {
    const flat = pdfForm([{ t: 'Full name', x: 40, y: 760 }], []);
    expect(await openForm(flat, withPdf)).toEqual({ problem: 'flat_pdf' });
    expect(await openForm(Uint8Array.from('%PDF-1.7 broken', (c) => c.charCodeAt(0)), withPdf)).toEqual({ problem: 'not_docx' });
    expect(mayHaveBoxes(Uint8Array.from('%PDF-1.4 a resume', (c) => c.charCodeAt(0)))).toBe(false);
  }, 20_000);
});
