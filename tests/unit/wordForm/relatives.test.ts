// Lines with 父亲 and 母亲 printed at their start.
import { expect, it } from 'vitest';
import { answersFor, openForm } from '../../../src/wordForm';
import type { Resume } from '../../../src/schema';
import { createSampleProfile } from '../../../src/schema/samples';
import { docx, p, table } from './make';

const zh = createSampleProfile().resumes.find((r) => r.id === 'sample-zh')!;
async function lines(body: string, resume: Resume = zh): Promise<string[][]> {
  const got = await openForm(await docx(body));
  if ('problem' in got) throw new Error(got.problem);
  const rows: string[][] = [];
  for (const a of answersFor(got.form, resume, { now: new Date('2026-12-29T00:00:00') })) if (a.row) (rows[a.row - 1] ??= []).push(a.value);
  return rows;
}
const HEADS = ['关系', '姓名', '工作单位', '职务', '联系电话'];
const list = (...who: string[]) => table([HEADS, ...who.map((w) => [w, '', '', '', ''])]);

it('get that relative, in whatever order they are printed', async () => {
  const [father, mother] = [['林建国', '浙江某机械有限公司', '工程师', '13900139000'], ['王丽', '杭州市某小学', '教师', '']];
  expect(await lines(p('家庭成员') + list('父亲', '母亲', '配偶'))).toEqual([father, mother, ['', '', '', '']]);
  expect(await lines(p('二、父母及配偶情况') + list('母 亲', '父 亲'))).toEqual([mother, father]);
});

it('stay empty when it is not sure who is meant', async () => {
  const none = ['', '', '', ''];
  expect(await lines(p('家庭成员') + list('哥哥', '姐姐'))).toEqual([none, none]);
  const two = { ...zh, family: [...zh.family, { ...zh.family[0]!, id: 'x', name: '林二' }] } as Resume;
  expect((await lines(p('家庭成员') + list('父亲', '母亲'), two))[0]).toEqual(none);
  // The father of a child whose form it is.
  expect(await lines(p('幼儿入园登记表') + table([['幼儿姓名', '', '性别', '']]) + p('家长信息') + list('父亲', '母亲'))).toEqual([none, none]);
  // Referees may be related too.
  expect(await lines(p('推荐人') + list('父亲', '其他'))).toEqual([none, none]);
});
