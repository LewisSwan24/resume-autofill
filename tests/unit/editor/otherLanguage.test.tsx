// A Chinese resume on an English form: from a real fill of a made-up page, through the card, back into the page.
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createFrameHandlers } from '../../../src/content/handlers';
import { idFor } from '../../../src/content/ids';
import { languageOfForm, mixedBoxes, rowsInOther } from '../../../src/editor/otherLanguage';
import type { TypedValue } from '../../../src/editor/typed';
import type { FieldReport } from '../../../src/engine/types';
import { setLanguage } from '../../../src/i18n';
import { createSampleFiles, createSampleProfile, type Resume } from '../../../src/schema';
import { OtherLanguage } from '../../../src/ui/OtherLanguage';

const all = createSampleProfile().resumes;
const zh = all.find((r) => r.id === 'sample-zh')!;
const en = all.find((r) => r.id === 'sample-en')!;
const at = (id: string) => document.getElementById(id) as HTMLInputElement;

const EN_PAGE = `<form>
  <div><label for="mail">Email</label><input id="mail"></div>
  <h2>Education</h2>
  <div><label for="school">School</label><input id="school"></div>
  <div><label for="major">Field of study</label><input id="major"></div>
  <h2>Work experience</h2>
  <div><label for="co">Company</label><input id="co"></div>
  <div><label for="job">Job title</label><input id="job"></div>
  <div><label for="cn">Name in Chinese characters</label><input id="cn" value="林知远"></div>
  <div><label for="src">How did you hear about us</label><select id="src"><option value="">Select</option><option selected>校园招聘</option></select></div>
</form><div id="card"></div>`;

beforeEach(() => {
  setLanguage('zh');
  document.body.innerHTML = EN_PAGE;
});
afterEach(() => {
  document.body.innerHTML = '';
});
const run = async (resume: Resume) => {
  const h = createFrameHandlers({ doc: document, idFor, discardOwnWrites: () => undefined, onIdle: () => undefined });
  const { fields } = await h.fill({ resume, files: createSampleFiles() });
  const read = (asked: readonly { fieldId: string }[]): Promise<TypedValue[]> => Promise.resolve((h.read?.(asked.map((f) => f.fieldId), true) ?? []).map((v) => ({ ...v, frameId: 0 })));
  return { h, fields, read };
};

it('lists the boxes left in Chinese with the words of the English resume, and leaves the page’s own choices and a Chinese name alone', async () => {
  const { fields, read } = await run(zh);
  expect(languageOfForm(fields)).toBe('en');
  const boxes = mixedBoxes(fields, await read(rowsInOther(fields)), zh, all);
  const labels = boxes.map((b) => b.label);
  expect(labels).toEqual(expect.arrayContaining(['Company', 'Job title']));
  expect(labels).not.toContain('Name in Chinese characters');
  expect(labels).not.toContain('How did you hear about us');
  expect(labels).not.toContain('Email');
  for (const b of boxes) if (b.instead !== null) expect(b.instead).not.toMatch(/\p{Script=Han}/u);
  const company = boxes.find((b) => b.label === 'Company')!;
  expect(company.now).toBe(at('co').value);
  const n = Number(/\[(\d+)\]/.exec(company.field.source!)![1]);
  expect(company.instead).toBe(en.work.find((w) => w.startDate.slice(0, 7) === zh.work[n]!.startDate.slice(0, 7))!.company);
});

it('changes nothing until the person says so, and changes it back', async () => {
  const { h, fields, read } = await run(zh);
  const was = at('co').value;
  const card = document.getElementById('card')!;
  const root = createRoot(card);
  const classes = { box: '', note: '', row: '', button: '', list: '', link: '' };
  const fill = async (f: FieldReport, text: string) => (await h.apply({ fieldId: f.fieldId, text })).outcome === 'filled';
  await act(async () => root.render(<OtherLanguage fields={fields} resume={zh} all={all} read={read} fill={fill} classes={classes} onSay={() => undefined} />));
  await act(async () => card.querySelector('button')!.click());
  expect(at('co').value).toBe(was);
  const press = (name: string) => act(async () => (card.querySelector(`[aria-label="${name}"]`) as HTMLElement).click());
  await press('换成这个 Company');
  expect(at('co').value).not.toMatch(/\p{Script=Han}/u);
  expect(at('co').value).not.toBe('');
  await press('改回来 Company');
  expect(at('co').value).toBe(was);
  act(() => root.unmount());
});

it('says nothing when the resume is in the form’s language', async () => {
  const { fields } = await run(en);
  expect(rowsInOther(fields)).toEqual([]);
});

describe('what it must stay silent about', () => {
  const row = (label: string, value: string, over: Partial<FieldReport> = {}): FieldReport => ({ fieldId: label, label, fieldKey: null, section: null, outcome: 'filled', confidence: 1, value, observed: value, ...over });
  const hold = (fields: readonly FieldReport[]): TypedValue[] => fields.map((f) => ({ fieldId: f.fieldId, frameId: 0, value: f.observed ?? '', takes: 'line' }));
  const english = ['School', 'Company', 'City', 'Skills'].map((l) => row(l, 'x'));
  const chinese = ['学校', '公司', '城市', '技能'].map((l) => row(l, '值'));

  it('a form in both languages, or one too short to tell', () => {
    expect(languageOfForm([row('姓名 Name', ''), row('学校 School', ''), row('Company', ''), row('City', '')])).toBeNull();
    expect(languageOfForm([row('School', '')])).toBeNull();
  });
  it('a Chinese name in brackets, an address, and English tools or titles on a Chinese form', () => {
    const fields = [...english, row('Employer', 'Qinghe Bank (青禾银行)'), row('Site', 'https://例子.example.com/a')];
    expect(mixedBoxes(fields, hold(fields), null, [])).toEqual([]);
    const other = [...chinese, row('工具', 'React, Node.js, Figma'), row('英文自我介绍', 'I like to build small tools that people can use every day'), row('论文', 'A Short Study of Tidal Patterns')];
    expect(mixedBoxes(other, hold(other), null, [])).toEqual([]);
  });
  it('gives no words of its own for a sentence, or for a box that no longer holds what the resume says', () => {
    const fields = [...english, row('Reason for leaving', '想换一个离家近的地方'), row('Employer', '自己改过的公司', { source: 'work[0].company' })];
    const boxes = mixedBoxes(fields, hold(fields), zh, all);
    expect(boxes.map((b) => [b.label, b.instead])).toEqual([['Reason for leaving', null], ['Employer', null]]);
  });
  it('gives no words of another job when the two resumes do not tell which one it is', () => {
    const mine = { ...zh, work: [{ ...zh.work[0]!, startDate: '2021-03', endDate: '2021-09', company: '甲公司' }] };
    const theirs = { ...en, work: [{ ...en.work[0]!, startDate: '2024-05', endDate: '2024-08', company: 'Other Pty Ltd' }] };
    const fields = [...english, row('Employer', '甲公司', { source: 'work[0].company' })];
    expect(mixedBoxes(fields, hold(fields), mine, [mine, theirs])[0]!.instead).toBeNull();
  });
  it('gives no words of the only other project there is, nor of one of two begun in the same month', () => {
    const works = (r: Resume, title: string) => ({ ...r, projects: [{ ...r.projects[0]!, name: title, startDate: '', endDate: null, link: '' }] });
    const [mine, theirs] = [works(zh, '校园导览'), works(en, 'Semester planner')];
    const fields = [...english, row('Project', '校园导览', { source: 'projects[0].name' })];
    expect(mixedBoxes(fields, hold(fields), mine, [mine, theirs])[0]!.instead).toBeNull();
    const two = (r: Resume, a: string, b: string) => ({ ...r, projects: [a, b].map((name) => ({ ...r.projects[0]!, name, startDate: '2024-03', endDate: '2024-06', link: '' })) });
    const [m2, t2] = [two(zh, '校园导览', '排课工具'), two(en, 'Semester planner', 'Campus guide')];
    expect(mixedBoxes(fields, hold(fields), m2, [m2, t2])[0]!.instead).toBeNull();
  });
  it('gives a name in Latin letters, but never another city or another wish', () => {
    const mine = { ...zh, contact: { ...zh.contact, wechat: '深圳湾畔' } };
    const theirs = { ...en, contact: { ...en.contact, wechat: 'canberra lake' } };
    const fields = [...english, row('Full name', '林知远', { fieldKey: 'basics.fullName', source: 'basics.familyName+givenName' }), row('Address', '深圳湾畔', { source: 'contact.wechat' })];
    expect(mixedBoxes(fields, hold(fields), mine, [mine, theirs]).map((b) => b.instead)).toEqual([`${en.basics.givenName} ${en.basics.familyName}`, null]);
    // No English resume: the pinyin, and nothing when there is none.
    const alone = { ...zh, basics: { ...zh.basics, familyNamePinyin: 'Lin', givenNamePinyin: '' } };
    expect(mixedBoxes(fields, hold(fields), alone, [alone])[0]!.instead).toBeNull();
  });
  it('points at a whole English sentence on a Chinese form', () => {
    const fields = [...chinese, row('自我评价', 'I like to build small tools that people can use every day')];
    expect(mixedBoxes(fields, hold(fields), null, []).map((b) => b.label)).toEqual(['自我评价']);
  });
});
