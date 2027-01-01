// More lines in a list that is too short for the resume, and none where the form would come out wrong.
import { describe, expect, it } from 'vitest';
import { addLines, answersFor, canAddLines, openForm, writeForm, type OpenForm } from '../../../src/wordForm';
import { parseXml } from '../../../src/wordForm/read';
import { paragraphText } from '../../../src/wordForm/paragraph';
import { openZip, textOf } from '../../../src/wordForm/zip';
import { createSampleProfile } from '../../../src/schema/samples';
import { docx, p, table } from './make';
import { xlsx } from './makeSheet';

const zh = structuredClone(createSampleProfile().resumes.find((r) => r.id === 'sample-zh')!);
const now = new Date('2026-12-29T00:00:00');
const open = async (body: string): Promise<OpenForm> => {
  const got = await openForm(await docx(body));
  if ('problem' in got) throw new Error(got.problem);
  return got;
};
const answers = (o: OpenForm) => answersFor(o.form, zh, { now });
/** The rows of the saved file, cell by cell. */
async function rowsOf(o: OpenForm): Promise<string[][]> {
  const out = await writeForm(o, new Map(answers(o).map((a) => [a.id, a.value])));
  const doc = parseXml(await textOf(openZip(out).find((x) => x.name === 'word/document.xml')!))!;
  return [...doc.getElementsByTagNameNS('*', 'tr')].map((tr) => [...tr.getElementsByTagNameNS('*', 'tc')].map((tc) => [...tc.getElementsByTagNameNS('*', 'p')].map(paragraphText).join('')));
}
const short = (o: OpenForm) => answers(o).find((a) => a.more)!;

describe('more lines in a list', () => {
  it('makes room for every school, and leaves the rest of the form where it was', async () => {
    const o = await open(p('应聘登记表') + table([['姓名', '', '手机', ''], ['性别', '', '民族', '']]) + p('教育经历') + table([['序号', '起止时间', '学校', '专业'], ['1', '', '', '']]) + p('其他') + table([['邮箱', '', '籍贯', '']]));
    const { id, more } = short(o);
    expect(more).toBe(1);
    expect(canAddLines(o, id, 1)).toBe(true);
    const got = (await addLines(o, id, 1))!;
    const all = answers(got.open);
    expect(all.some((a) => a.more)).toBe(false);
    expect(await rowsOf(got.open)).toEqual([
      ['姓名', '林知远', '手机', '13800138000'], ['性别', '男', '民族', '汉族'], ['序号', '起止时间', '学校', '专业'],
      ['1', '2020.09-2024.06', '浙江大学', '计算机科学与技术'], ['2', '2024.07-2026.06', '澳大利亚国立大学', '计算机科学'],
      ['邮箱', 'zhiyuan.lin@example.com', '籍贯', '浙江省杭州市'],
    ]);
    // What was typed goes along with its box.
    const label = (form: OpenForm, box: string) => form.form.boxes.find((b) => b.id === box)!.label;
    for (const b of o.form.boxes) expect(label(got.open, got.moved(b.id))).toBe(b.label);
    // The form that was opened is as it was.
    expect(answers(o).some((a) => a.more)).toBe(true);
  });

  it('keeps the words down the side said once, whichever line they start in', async () => {
    const heads = ['起止时间', '学校', '专业'];
    const under = await open(p('登记表') + table([['姓名', '', '手机', ''], [{ t: '教育经历', merge: 'start' }, ...heads], [{ merge: 'on' }, '', '', '']]));
    const rows = await rowsOf((await addLines(under, short(under).id, 1))!.open);
    expect(rows.slice(1).map((r) => r[0])).toEqual(['教育经历', '', '']);
    expect(rows[3]![2]).toBe('澳大利亚国立大学');
  });

  it('adds nothing where a line is printed for one person or thing', async () => {
    const family = await open(p('家庭成员') + table([['称谓', '姓名', '工作单位'], ['父亲', '', '']]));
    const first = family.form.boxes[0]!.id;
    expect(canAddLines(family, first, 1)).toBe(false);
    expect(await addLines(family, first, 1)).toBeNull();
    // Written out in lines of text, side by side, or asked for beyond reason.
    const round = p('单位：____________ 职务：____________') + p('开始时间：________ 结束时间：________');
    const text = await open(p('工作经历') + round + round);
    expect(text.form.blocks.some((b) => b.kind === 'rows')).toBe(true);
    expect(text.form.boxes.some((b) => canAddLines(text, b.id, 1))).toBe(false);
    const beside = await open(p('References') + table([['', 'Referee 1', 'Referee 2'], ['Name', '', ''], ['Phone', '', '']]));
    expect(beside.form.boxes.some((b) => canAddLines(beside, b.id, 1))).toBe(false);
    const school = await open(p('教育经历') + table([['起止时间', '学校', '专业'], ['', '', '']]));
    expect(canAddLines(school, school.form.boxes[0]!.id, 11)).toBe(false);
  });

  it('leaves Excel alone, where the cells below have places of their own', async () => {
    const got = await openForm(await xlsx({ rows: [['姓名', '', '手机', ''], ['教育经历', '', '', ''], ['起止时间', '学校', '专业', '学历'], ['', '', '', '']] }));
    if ('problem' in got) throw new Error(got.problem);
    expect(got.form.boxes.some((b) => canAddLines(got, b.id, 1))).toBe(false);
  });
});
