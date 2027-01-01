import { beforeEach, describe, expect, it } from 'vitest';
import { buildResumeSubset } from '../../../src/background/subset';
import { changedRows, rowsWritten } from '../../../src/editor/changed';
import { keepTyped, notTicked, type TypedRow } from '../../../src/editor/typed';
import { planFill } from '../../../src/engine/plan';
import { scanDocument } from '../../../src/engine/scan';
import type { FieldReport } from '../../../src/engine/types';
import { withFormAnswers } from '../../../src/library/commonAnswers';
import { applyTaught, canTeach, canTeachValue, forgetTaught, mergeTaught, teach, type TaughtRule } from '../../../src/library/taught';
import { ResumeOnItsWay } from '../../../mobile/bridge/protocol';
import { ProfileSchema, createSampleProfile, type Profile } from '../../../src/schema';

const base = createSampleProfile();
const zh = base.resumes.find((r) => r.id === 'sample-zh')!;
/** The highest schooling is the second entry of this resume. */
const major = zh.education[1]!.major;
const rule = (question: string, key: string, was: string, to: string | null, at = 1, list: TaughtRule[] = []) => teach(list, { question, key, was, to }, at, `t${at}`);

function plan(html: string, taught: TaughtRule[], resume = zh) {
  document.body.innerHTML = `<form>${html}</form>`;
  const { contexts, classifications } = scanDocument(document);
  const sent = buildResumeSubset(withFormAnswers(resume, { taught }, 'https://a.example.com/'), { fieldKeys: classifications.flatMap((c) => (c.fieldKey ? [c.fieldKey] : [])), repeatSections: ['education'], attachmentKeys: [] });
  const out = planFill(contexts, classifications, sent, {});
  return out.steps
    .map((s) => {
      const box = contexts.find((c) => c.control.id === s.fieldId)!;
      if (s.intent.kind === 'text') return `${s.label}=${s.intent.text}${s.taught === undefined ? '' : '!'}`;
      if (s.intent.kind !== 'choice') return `${s.label}:${s.intent.kind}`;
      const hit = s.intent.match(box.control.options ?? []);
      return `${s.label}=${hit.status === 'matched' ? box.control.options![hit.index]!.label : hit.status}${s.taught === undefined ? '' : '!'}`;
    })
    .concat(out.reports.filter((r) => r.note === 'told_empty').map((r) => `${r.label}:empty`));
}
const line = (label: string, id = label) => `<div><label for="${id}">${label}</label><input id="${id}"></div>`;
const list = (label: string, ...options: string[]) => `<div><label for="${label}">${label}</label><select id="${label}"><option value="">请选择</option>${options.map((o, i) => `<option value="${i + 1}">${o}</option>`).join('')}</select></div>`;
beforeEach(() => void (document.body.innerHTML = ''));

describe('the next form follows what was taught', () => {
  it('writes the applicant’s words where the box, its meaning and the resume are the same', () => {
    expect(plan(line('专业'), rule('* 专业：', 'education.major', major, '计算机类'))).toEqual(['专业=计算机类!']);
  });
  it('is silent when the resume says something else now, on another box, and where two boxes fit alike', () => {
    const taught = rule('专业', 'education.major', major, '计算机类');
    const other = structuredClone(zh);
    other.education.forEach((e) => (e.major = '统计学'));
    expect(plan(line('专业'), taught, other)).toEqual(['专业=统计学']);
    expect(plan(line('所学专业'), taught)).toEqual([`所学专业=${major}`]);
    expect(plan(line('学校'), taught).join()).not.toContain('计算机类');
    const step = (fieldId: string) => ({ fieldId, fieldKey: 'education.major', intent: { kind: 'text' as const, text: major }, confidence: 1, label: '专业' });
    expect(applyTaught([step('a')], taught).steps[0]!.intent).toEqual({ kind: 'text', text: '计算机类' });
    expect(applyTaught([step('a'), step('b')], taught).steps.map((x) => x.intent)).toEqual([step('a').intent, step('b').intent]);
  });
  it('picks the option picked last time, and only if the list has that very one', () => {
    const taught = rule('专业', 'education.major', major, '工学类');
    expect(plan(list('专业', '工学类', '理学类'), taught)).toEqual(['专业=工学类!']);
    expect(plan(list('专业', '工科', '理科'), taught)).not.toContain('专业=工科!');
    // Under another name of the box: only where the list has nothing for the resume's own words.
    expect(plan(list('所学专业', '工学类', '理学类'), taught)).toEqual(['所学专业=工学类']);
    expect(plan(list('所学专业', '工学类', major), taught)).toEqual([`所学专业=${major}`]);
  });
  it('leaves a box empty that they said to leave empty, and says why', () => {
    const taught = rule('微信号', 'contact.wechat', 'whatever it was', null);
    expect(plan(line('微信号') + line('专业'), [])).toHaveLength(2);
    expect(plan(line('微信号') + line('专业'), taught)).toEqual([`专业=${major}`, '微信号:empty']);
  });
});

describe('what is kept', () => {
  it('has one rule for a box and what the resume says; a second change corrects the first', () => {
    let l = rule('专业', 'education.major', '甲', '乙');
    l = rule('专业：', 'education.major', '乙', '丙', 2, l);
    expect(l).toHaveLength(1);
    expect(l[0]).toMatchObject({ to: '丙', wasShort: '甲', id: 't1' });
    l = rule('专业', 'education.major', '丁', '戊', 3, l);
    expect(l).toHaveLength(2);
    expect(rule('专业', 'education.major', '丁', null, 4, l)).toHaveLength(1);
    expect(forgetTaught(l, 't3').map((r) => r.id)).toEqual(['t1']);
  });
  it.each([['性别', 'diversity.gender'], ['身份证号', 'basics.idNumber'], ['在我司的职位', 'work.title'], ['简历', 'attachments.resume']])('never learns %s', (q, k) => {
    expect(canTeach(q, k)).toBe(false);
    expect(rule(q, k, '甲', '乙')).toEqual([]);
  });
  it.each([['期望岗位', 'jobIntention.positions'], ['现居城市', 'contact.addressCity'], ['期望薪资', 'jobIntention.salaryMin']])('%s can be left empty, and is no habit', (q, k) => {
    expect(canTeachValue(q, k)).toBe(false);
    expect(rule(q, k, '甲', '乙')).toEqual([]);
    expect(rule(q, k, '甲', null)).toHaveLength(1);
  });
  it('two devices: the later word on each box', () => {
    const mine = rule('专业', 'education.major', '甲', '乙', 1);
    const theirs = rule('专业', 'education.major', '甲', '丙', 5, rule('学校', 'education.school', '甲', '乙', 2));
    expect(mergeTaught(mine, theirs).map((r) => r.to)).toEqual(['丙', '乙']);
    expect(mergeTaught(mergeTaught(mine, theirs), theirs)).toHaveLength(2);
  });
});

it('the phone lets the rules through to the page, and nothing else that a resume does not have', () => {
  const taught = rule('专业', 'education.major', '甲', '乙');
  const sent = buildResumeSubset(withFormAnswers(zh, { taught: [...taught, ...rule('学校', 'education.school', '甲', '丙')] }, 'https://a.example.com/'), { fieldKeys: ['education.major'], repeatSections: [], attachmentKeys: [] });
  const shape = ResumeOnItsWay.parse({ ...sent, other: 1 });
  // Only about what the form asks for, without the resume's old words and the day.
  expect(shape.taught).toEqual([{ question: '专业', key: 'education.major', was: taught[0]!.was, to: '乙' }]);
  expect('other' in shape).toBe(false);
});

describe('finding what was changed', () => {
  const f = (over: Partial<FieldReport>): FieldReport => ({ fieldId: 'm', label: '专业', fieldKey: 'education.major', section: 'education', outcome: 'filled', confidence: 1, value: major, observed: major, source: 'education[1].major', ...over });
  const rows = (fields: FieldReport[], now: string, profile: Profile = base): TypedRow[] => changedRows(fields, fields.map((x) => ({ frameId: 0, fieldId: x.fieldId, value: now })), profile, 'sample-zh', 'zh');

  it('offers both ways to keep a change, ticks neither, and does what was picked', () => {
    const [row] = rows([f({})], '计算机类');
    expect(row).toMatchObject({ changed: { was: major, now: '计算机类' }, destination: { to: 'taught', answer: '计算机类' }, others: [{ to: 'change', path: 'education.1.major' }] });
    expect(notTicked([row!]).has(row!.id)).toBe(true);
    const taught = keepTyped(base, [row!], 'sample-zh', '');
    expect(taught.taught).toHaveLength(1);
    expect(taught.resumes).toEqual(base.resumes);
    expect(ProfileSchema.parse(JSON.parse(JSON.stringify(taught))).taught).toEqual(taught.taught);
    const changed = keepTyped(base, [{ ...row!, destination: row!.others![0]! }], 'sample-zh', '');
    expect(changed.taught).toBeUndefined();
    expect(changed.resumes.find((r) => r.id === 'sample-zh')!.education[1]!.major).toBe('计算机类');
  });
  it('sees an option picked where the list had none, and a box emptied', () => {
    expect(rows([f({ outcome: 'no_option', observed: null })], '工学类')[0]!.destination).toMatchObject({ to: 'taught', was: major, answer: '工学类' });
    expect(rows([f({ outcome: 'no_option', observed: '请选择' })], '请选择')).toEqual([]);
    expect(rows([f({})], '')[0]).toMatchObject({ destination: { to: 'taught', answer: null } });
  });
  it('says nothing of what is as it was, of what is private, and of an address the resume holds elsewhere', () => {
    expect(rows([f({ value: '2020-09', observed: '2020年9月' })], '2020/9')).toEqual([]);
    expect(rowsWritten([f({ label: '身份证号', fieldKey: 'basics.idNumber' }), f({ outcome: 'unmatched' }), f({ note: 'answer_held', outcome: 'needs_review' })])).toEqual([]);
    // Put together from two places: the resume cannot take it back.
    expect(rows([f({ source: 'basics.familyName+basics.givenName' })], '另写')[0]!.others).toBeUndefined();
    // The resume has other words than what went in.
    expect(rows([f({ value: 'Computer Science' })], '另写')[0]!.others).toBeUndefined();
  });
  it('two boxes of one name: a change is kept only if the resume says something else in each, emptying never', () => {
    const two = [f({ fieldId: 'a' }), f({ fieldId: 'b' })];
    expect(rows(two, '计算机类').flatMap((r) => [r.destination, ...(r.others ?? [])]).some((d) => d.to === 'taught')).toBe(false);
    expect(rows([f({ fieldId: 'a' }), f({ fieldId: 'b', value: '统计学', observed: '统计学' })], '计算机类')).toHaveLength(2);
    expect(rows(two, '')).toEqual([]);
  });
});
