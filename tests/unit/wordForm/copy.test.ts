// What is kept of a filled form with the application, and which application a form is taken to be for.
import { describe, expect, it } from 'vitest';
import { answersFor, formRows, openForm } from '../../../src/wordForm';
import { formIsFor } from '../../../src/ui/FormCopy';
import { ApplicationRecordSchema } from '../../../src/tracker/schema';
import { createSampleProfile } from '../../../src/schema/samples';
import { docx, p, table } from './make';

const zh = structuredClone(createSampleProfile().resumes.find((r) => r.id === 'sample-zh')!);

async function kept(body: string, typed: Record<string, string> = {}): Promise<string[]> {
  const got = await openForm(await docx(body));
  if ('problem' in got) throw new Error(got.problem);
  const answers = answersFor(got.form, zh, { now: new Date('2026-12-29T00:00:00'), sensitiveFields: 'fill' });
  return formRows(answers, (a) => typed[a.label] ?? a.value, (n, label) => `${n}/${label}`).map((r) => `${r.label}=${r.value}`);
}

it('marks the phone numbers and addresses, which are kept only when they are ticked', async () => {
  const got = await openForm(await docx(p('登记表') + table([['姓名', '', '手机', ''], ['家庭住址', '', '邮箱', '']])));
  if ('problem' in got) throw new Error(got.problem);
  const rows = formRows(answersFor(got.form, zh), (a) => a.value || 'x', (n, label) => `${n}/${label}`);
  expect(rows.map((r) => [r.label, r.reach === true])).toEqual([['姓名', false], ['手机', true], ['家庭住址', true], ['邮箱', false]]);
});

describe('a filled form kept with its application', () => {
  it('has the answers as they were saved, and says which line and part they are from', async () => {
    const rows = await kept(p('登记表') + table([['姓名', '', '手机', ''], ['期望薪资', '', '兴趣', '']]) + p('教育经历') + table([['起止时间', '学校', '专业'], ['', '', ''], ['', '', '']]), { 期望薪资: '15000' });
    expect(rows).toContain('姓名=林知远');
    expect(rows).toContain('期望薪资=15000');
    expect(rows).toContain('2/学校=澳大利亚国立大学');
    expect(rows.some((r) => r.startsWith('兴趣'))).toBe(false);
  });

  it('never has a number of a paper or an account, whatever the box is called', async () => {
    zh.basics.idNumber = '11010519491231002X';
    const typed = { 身份证号: '11010519491231002X', 证件号码: 'E12345678', 银行卡号: '6222020200020002', 备注: '身份证 110105 19491231 002X', 社保号: '99' };
    const rows = await kept(p('登记表') + table([['姓名', '', '身份证号', ''], ['证件号码', '', '银行卡号', ''], ['备注', '', '社保号', '']]), typed);
    expect(rows).toEqual(['姓名=林知远']);
  });

  it('leaves out what the resume fills in for equal opportunity, and numbers under English words', async () => {
    const en = structuredClone(createSampleProfile().resumes.find((r) => r.id === 'sample-en')!);
    en.diversity = { ...en.diversity, gender: 'male' } as typeof en.diversity;
    en.basics.idNumber = 'E12345678';
    const got = await openForm(await docx(p('Personal details') + table([['Full name', '', 'Email', ''], ['Document number', '', 'I.D. No.', ''], ['Medicare number', '', 'IBAN', ''], ['SSN', '', 'Notes', '']]) + p('Equal opportunity') + table([['Gender identity', '', 'Ethnicity', '']])));
    if ('problem' in got) throw new Error(got.problem);
    const answers = answersFor(got.form, en, { now: new Date('2026-12-29T00:00:00'), sensitiveFields: 'fill' });
    // Whatever stands in a box the engine knows for one of these is not kept.
    for (const a of answers.filter((x) => x.value)) expect(a.fieldKey, a.label).toBeTruthy();
    const said = (notes: string) => formRows(answers, (a) => (a.label === 'Notes' ? notes : a.value || 'something'), (n, label) => `${n}/${label}`).map((r) => r.label);
    expect(said('Available in May')).toEqual(['Full name', 'Email', 'Notes']);
    for (const number of ['card 4111 1111 1111 1111', '123-45-6789', 'GB82 WEST 1234 5698 7654 32', '110105 1949-1231 002X', '1101 0519 4912 3100 2X', '110 105 1949 1231 002X', '4111 1111 1111 1111 12 27 123', '4111  1111  1111  1111']) expect(said(number), number).not.toContain('Notes');
    // A phone number and a span of years are neither.
    for (const fine of ['+61 412 345 678', '2020.09-2024.06', '2020-09-01 - 2024-06-30', '13800138000']) expect(said(fine), fine).toContain('Notes');
  });

  it('is offered to the application whose company the form names, and to none when that is not sure', () => {
    const record = (id: string, company: string, position = '后端开发工程师') => ApplicationRecordSchema.parse({ id, url: `https://jobs.example.com/${id}`, host: 'jobs.example.com', company, companyGuessed: false, position, status: 'submitted', statusAt: 1, remind: false, notes: '', createdAt: 1, openedAt: 1, updatedAt: 1, history: [] });
    const all = [record('a', '北辰科技有限公司'), record('b', '青禾银行')];
    expect(formIsFor(all, '应聘登记表.docx\n北辰科技有限公司应聘登记表')).toBe('a');
    expect(formIsFor(all, '应聘登记表.docx\n应聘登记表')).toBeNull();
    // The job alone may be at any company, and two jobs at one company are for the person to tell apart.
    expect(formIsFor(all, '后端开发工程师应聘登记表')).toBeNull();
    expect(formIsFor([...all, record('c', '北辰科技', '产品经理')], '北辰科技应聘登记表')).toBeNull();
  });
});
