// Filling a form made in Excel: read by the rules for Word forms, written back into its cells.
import { describe, expect, it } from 'vitest';
import { answersFor, openForm, writeForm, type OpenForm } from '../../../src/wordForm';
import { openZip, textOf } from '../../../src/wordForm/zip';
import { createSampleProfile } from '../../../src/schema/samples';
import { xlsx, type SheetSpec } from './makeSheet';

const zh = createSampleProfile().resumes.find((r) => r.id === 'sample-zh')!;
const now = new Date('2026-12-29T00:00:00');
const FORM: SheetSpec = {
  rows: [
    [{ t: '应聘人员登记表', s: 3 }],
    [{ t: '填表日期：', s: 3 }],
    ['姓名', '', '性别', '', '照片'],
    ['出生日期', '', '民族', '', ''],
    ['手机', '', '邮箱', '', ''],
    ['婚姻状况', '□未婚  □已婚', '', '', ''],
    ['教育经历', '起止时间', '毕业院校', '专业', '学历'],
    ['', '', '', '', ''],
    ['', '', '', '', ''],
    ['年龄', { f: 'YEAR(NOW())-1990' }, '备注', '', ''],
  ],
  merges: ['A1:E1', 'E3:E5', 'B6:E6', 'A7:A9'],
  lists: { D3: '"男,女"' },
};

async function open(...sheets: SheetSpec[]): Promise<OpenForm> {
  const got = await openForm(await xlsx(...sheets));
  if ('problem' in got) throw new Error(got.problem);
  return got;
}
const filled = (o: OpenForm) => answersFor(o.form, zh, { now });
const label = (a: ReturnType<typeof filled>[number]): string => `${a.row ? `${a.row}/` : ''}${a.label}`;

/** Each cell of a sheet that was written as text. */
async function written(bytes: Uint8Array, sheet = 1): Promise<Record<string, string>> {
  const xml = await textOf(openZip(bytes).find((p) => p.name === `xl/worksheets/sheet${sheet}.xml`)!);
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  return Object.fromEntries([...doc.getElementsByTagName('c')].filter((c) => c.getAttribute('t') === 'inlineStr').map((c) => [c.getAttribute('r')!, c.textContent ?? '']));
}

describe('a form made in Excel', () => {
  it('is filled in its own cells, and every other part of the file stays as it was', async () => {
    const o = await open(FORM);
    const got = filled(o);
    expect(Object.fromEntries(got.filter((a) => a.value).map((a) => [label(a), a.value]))).toMatchObject({
      姓名: '林知远', 性别: '男', 民族: '汉族', 手机: '13800138000', 邮箱: 'zhiyuan.lin@example.com', 婚姻状况: '未婚',
      '1/毕业院校': '浙江大学', '1/起止时间': '2020.09-2024.06', '2/毕业院校': '澳大利亚国立大学',
    });
    const bytes = await writeForm(o, new Map(got.map((a) => [a.id, a.value])));
    expect(await written(bytes)).toMatchObject({ B3: '林知远', D3: '男', B5: '13800138000', B6: '☑未婚  □已婚', C8: '浙江大学', C9: '澳大利亚国立大学' });
    // The formula, the headings and the look of a cell are left alone.
    const xml = await textOf(openZip(bytes).find((p) => p.name === 'xl/worksheets/sheet1.xml')!);
    expect(xml).toContain('<f>YEAR(NOW())-1990</f>');
    expect(xml).toMatch(/<c r="B3" s="1" t="inlineStr">/);
    const names = (b: Uint8Array) => openZip(b).map((p) => `${p.name}:${p.crc}`).filter((n) => !n.includes('sheet1.xml'));
    expect(names(bytes)).toEqual(names(await xlsx(FORM)));
  });

  it('offers the list a cell lets you choose from, also one kept on another sheet', async () => {
    const o = await open({ rows: [['姓名', '', '性别', ''], ['手机', '', '最高学历', '']], lists: { D1: '"男,女"', D2: 'Lists!$A$1:$A$3' } }, { name: 'Lists', hidden: true, rows: [['本科'], ['硕士'], ['博士']] });
    const got = filled(o);
    expect(got.find((a) => a.label === '最高学历')).toMatchObject({ options: ['本科', '硕士', '博士'], value: '硕士' });
    // The hidden sheet asks for nothing.
    expect(got.map((a) => a.label)).toEqual(['姓名', '性别', '手机', '最高学历']);
  });

  it('asks for nothing that a hidden row, or white letters, would ask', async () => {
    const o = await open({ rows: [['姓名', '', '手机', ''], ['身份证号', '', '', ''], [{ t: '邮箱', s: 2 }, '', '', '']], hiddenRows: [2] });
    expect(filled(o).map((a) => a.label)).toEqual(['姓名', '手机']);
  });

  it('nor what is hidden by a numbered or theme colour, a number format, a flat row or a joined cell', async () => {
    const labels = async (sheet: SheetSpec) => filled(await open(sheet)).map((a) => a.label);
    for (const s of [4, 5, 6]) expect(await labels({ rows: [['姓名', '', '手机', ''], [{ t: '身份证号', s }, '', '邮箱', '']] }), String(s)).not.toContain('身份证号');
    expect(await labels({ rows: [['姓名', '', '手机', ''], ['身份证号', '', '', '']], heights: { 2: 0.5 } })).toEqual(['姓名', '手机']);
    expect(await labels({ rows: [['姓名', '', '手机', ''], [{ t: '说明', s: 3 }, { t: '身份证号：______', s: 3 }]], merges: ['A2:B2'] })).toEqual(['姓名', '手机']);
  });

  it('reads the second sheet as well, on its own', async () => {
    const o = await open({ rows: [['姓名', '', '性别', ''], ['手机', '', '邮箱', '']] }, { name: '家庭成员', rows: [['称谓', '姓名', '工作单位', '职务'], ['', '', '', '']] });
    const got = filled(o);
    expect(got.filter((a) => a.row === 1).map((a) => a.value)).toEqual([expect.stringMatching(/父/), zh.family[0]!.name, zh.family[0]!.employer, zh.family[0]!.position]);
    const bytes = await writeForm(o, new Map(got.map((a) => [a.id, a.value])));
    expect((await written(bytes, 2)).B2).toBe(zh.family[0]!.name);
  });
});
