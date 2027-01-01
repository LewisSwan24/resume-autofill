// What a doubtful box may ask for: shown beside it, never written in it.
import { expect, it } from 'vitest';
import { answersFor, openForm } from '../../../src/wordForm';
import { createSampleProfile } from '../../../src/schema/samples';
import { docx, p, table } from './make';

const { resumes } = createSampleProfile();
async function shown(locale: 'zh' | 'en', body: string): Promise<Record<string, string>> {
  const got = await openForm(await docx(body));
  if ('problem' in got) throw new Error(got.problem);
  const answers = answersFor(got.form, resumes.find((r) => r.id === `sample-${locale}`)!, { now: new Date('2026-12-29T00:00:00') });
  for (const a of answers) if (a.maybe) expect(a.value, a.label).toBe('');
  return Object.fromEntries(answers.flatMap((a) => (a.maybe ? [[a.label, a.maybe.value]] : [])));
}

it('is what the resume has, where the words of the box point at it', async () => {
  expect(await shown('zh', p('公开招聘报名表') + table([['姓名', '', '性别', ''], ['手机', '', '邮箱', ''], ['前雇主', '', '前雇主电话', '']]))).toEqual({ 前雇主: '腾讯' });
  expect(await shown('en', p('PERSONAL DETAILS') + table([['Surname', '', 'Forename(s)', ''], ['Tel (day)', '', 'Email', '']]))).toEqual({ 'Tel (day)': '0412345678' });
});

it('is nothing for a bare word, a list, an identity number or somebody else', async () => {
  expect(await shown('en', p('Availability') + table([['From', '', 'Thu', ''], ['To', '', 'Fri', ''], ['CPR', '', 'Position', '']]))).toEqual({});
  expect(await shown('zh', p('员工入职登记表') + table([['姓名', '', '身份证号码', ''], ['岗位', '', '目标职位', ''], ['主管电话', '', '导师姓名', '']]))).toEqual({});
  expect(await shown('zh', p('在校期间担任职务') + table([['起止时间', '职务', '主要职责'], ['', '', '']]))).toEqual({});
});
