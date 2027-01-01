// Whose name a Chinese form asks for when it opens with 姓名 and little else.
import { expect, it } from 'vitest';
import { answersFor, openForm } from '../../../src/wordForm';
import { fieldKeyLabel } from '../../../src/engine/plan';
import { createSampleProfile } from '../../../src/schema/samples';
import { docx, p, table } from './make';

const zh = createSampleProfile().resumes.find((r) => r.id === 'sample-zh')!;
async function first(title: string, rows = [['姓名', '', '手机', ''], ['应聘岗位', '', '', '']]): Promise<[string, string]> {
  const got = await openForm(await docx((title ? p(title) : '') + table(rows)));
  if ('problem' in got) throw new Error(got.problem);
  const answers = answersFor(got.form, zh, { now: new Date('2026-12-29T00:00:00') });
  return [answers[0]!.value, answers[1]!.value];
}

it('is the applicant where the paper is an applicant’s', async () => {
  for (const title of ['应聘登记表', '求职申请表', '入职登记表', '校园招聘报名表', '登记表']) expect(await first(title), title).toEqual(['林知远', '13800138000']);
});

it('still knows what the paper is for', async () => {
  const got = await openForm(await docx(p('员工入职登记表') + table([['姓名', '', '入职日期', ''], ['部门', '', '手机', '']])));
  if ('problem' in got) throw new Error(got.problem);
  expect(answersFor(got.form, zh, { now: new Date('2026-12-29T00:00:00') }).map((a) => a.value)).toEqual(['林知远', '', '', '13800138000']);
});

it('takes a line that leads to a table for no question', async () => {
  const got = await openForm(await docx(p('背景调查授权书') + p('本人姓名：__________') + p('请核实以下信息：') + table([['雇主名称', '任职时间', '职位'], ['', '', '']])));
  if ('problem' in got) throw new Error(got.problem);
  expect(answersFor(got.form, zh, { now: new Date('2026-12-29T00:00:00') }).map((a) => `${a.label}=${a.value}`)).toEqual(['本人姓名=林知远', '雇主名称=字节跳动', '任职时间=2025.11-至今', '职位=数据分析实习生']);
});

it('is called 申请人 on some papers', async () => {
  expect(await first('研究助理申请表', [['申请人', '', '联系电话', ''], ['年级', '', '导师', '']])).toEqual(['林知远', '13800138000']);
  // Asked for further down, or on a paper for somebody else, it is left.
  expect((await first('推荐表', [['申请人', '', '联系电话', ''], ['年级', '', '导师', '']]))[0]).toBe('');
});

it('is nobody where the paper is about somebody else, or does not say', async () => {
  // Those the resume does name are filled in, and are not the applicant.
  expect(await first('紧急联系人登记表', [['姓名', '', '手机', '']])).toEqual(['王丽', '']);
  expect((await first('家属信息登记表', [['姓名', '', '手机', '']]))[0]).toBe('林建国');
  for (const title of ['内部推荐登记表', '推荐人信息登记表', '访客登记表', '入职担保人登记表', '面试官登记表', '基础资料', '']) expect(await first(title, [['姓名', '', '手机', '']]), title).toEqual(['', '']);
});

it('reads the words of a form from Taiwan', async () => {
  const got = await openForm(await docx(p('履歷表') + table([['姓名', '', '電子信箱', '', '婚姻狀況', ''], ['出生日期', '', '聯絡電話', '', '性別', '']]) + p('學歷') + table([['學校名稱', '科系', '起訖年月'], ['', '', '']]) + p('經歷') + table([['公司名稱', '職稱', '起訖年月'], ['', '', '']])));
  if ('problem' in got) throw new Error(got.problem);
  expect(answersFor(got.form, zh, { now: new Date('2026-12-29T00:00:00') }).map((a) => a.value)).toEqual(['林知远', 'zhiyuan.lin@example.com', '未婚', '2002.03.15', '13800138000', '男', '澳大利亚国立大学', '计算机科学', '2024.07-2026.06', '字节跳动', '数据分析实习生', '2025.11-至今']);
  // A word of theirs is read, and never shown in place of the usual one.
  expect((['contact.email', 'education.major', 'education.period'] as const).map((k) => fieldKeyLabel(k, 'zh-CN'))).toEqual(['邮箱', '专业', '起止时间']);
  // 職稱 of a referee, or beside a 职务, is a rank.
  const ranks = await openForm(await docx(p('经历') + table([['单位名称', '职务', '职称'], ['', '', '']])));
  if ('problem' in ranks) throw new Error(ranks.problem);
  expect(answersFor(ranks.form, zh, {})[2]!.value).toBe('');
});
