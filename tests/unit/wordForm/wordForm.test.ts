// Filling a Word form: the tables and lines of 应聘登记表 and an English one, from the file to the file sent back.
import { describe, expect, it } from 'vitest';
import { answersFor, openForm, writeForm, type OpenForm } from '../../../src/wordForm';
import { parseXml } from '../../../src/wordForm/read';
import { paragraphText } from '../../../src/wordForm/paragraph';
import { bytesOf, closeZip, openZip, textOf } from '../../../src/wordForm/zip';
import { createSampleProfile } from '../../../src/schema/samples';
import type { Resume } from '../../../src/schema';
import { docx, p, run, table } from './make';

const sample = (id: string): Resume => structuredClone(createSampleProfile().resumes.find((r) => r.id === id)!);
const zh = sample('sample-zh');
const en = sample('sample-en');
const now = new Date('2026-12-29T00:00:00');

async function open(body: string): Promise<OpenForm> {
  const got = await openForm(await docx(body));
  if ('problem' in got) throw new Error(got.problem);
  return got;
}
async function answers(body: string, resume = zh) {
  const o = await open(body);
  return answersFor(o.form, resume, { now });
}
const said = (list: Awaited<ReturnType<typeof answers>>): Record<string, string> => Object.fromEntries(list.map((a) => [`${a.part ?? ''}/${a.row ? `${a.row}/` : ''}${a.label}`, a.value]));

/** The file filled from the resume, as the text of its paragraphs. */
async function filledText(body: string, resume = zh): Promise<string[]> {
  const o = await open(body);
  const values = new Map(answersFor(o.form, resume, { now }).map((a) => [a.id, a.value]));
  const out = await writeForm(o, values);
  const doc = parseXml(await textOf(openZip(out).find((x) => x.name === 'word/document.xml')!))!;
  return [...doc.getElementsByTagNameNS('*', 'p')].map(paragraphText);
}

const REGISTRATION = p('应聘人员登记表') + table([
  ['姓  名', '', '性别', '', '出生年月', '', { t: '照\n片', merge: 'start' }],
  ['民族', '', '籍 贯', '', '政治面貌', '', { merge: 'on' }],
  ['婚姻状况', '□未婚 □已婚', '手机', '', '邮箱', '', { merge: 'on' }],
  ['身份证号', { span: 6 }],
  [{ t: '教\n育\n经\n历', merge: 'start' }, '起止时间', { t: '毕业院校', span: 2 }, '专业', { t: '学历', span: 2 }],
  [{ merge: 'on' }, '', { span: 2 }, '', { span: 2 }],
  [{ merge: 'on' }, '', { span: 2 }, '', { span: 2 }],
  [{ t: '家庭成员', merge: 'start' }, '称谓', '姓名', { t: '工作单位', span: 2 }, { t: '职务', span: 2 }],
  [{ merge: 'on' }, '', '', { span: 2 }, { span: 2 }],
  [{ merge: 'on' }, '', '', { span: 2 }, { span: 2 }],
  [{ t: '自我评价：\n', span: 7 }],
  [{ t: '本人承诺以上内容属实。 本人签名：            年   月   日', span: 7 }],
]);

describe('a Word form', () => {
  it('reads the boxes of a registration table, with the columns down the side and the photo', async () => {
    const o = await open(REGISTRATION);
    expect(o.form.photo).toBeDefined();
    const got = said(answersFor(o.form, zh, { now }));
    expect(got).toMatchObject({
      '应聘人员登记表/姓名': '林知远', '应聘人员登记表/性别': '男', '应聘人员登记表/出生年月': '2002.03', '应聘人员登记表/民族': '汉族', '应聘人员登记表/籍贯': '浙江省杭州市',
      '应聘人员登记表/婚姻状况': '未婚', '应聘人员登记表/手机': '13800138000',
      '教育经历/1/毕业院校': '浙江大学', '教育经历/2/毕业院校': '澳大利亚国立大学', '家庭成员/1/姓名': '林建国', '家庭成员/2/称谓': '母亲',
    });
    expect(Object.keys(got).some((k) => /签名|照片|年月日/.test(k))).toBe(false);
    expect(Object.keys(got).some((k) => k.endsWith('自我评价'))).toBe(true);
  });

  it('writes the answers into the file and leaves the rest of it alone', async () => {
    const text = await filledText(REGISTRATION);
    expect(text).toEqual(expect.arrayContaining(['姓  名', '林知远', '☑未婚 □已婚', '浙江大学', '林建国', '本人承诺以上内容属实。 本人签名：            年   月   日']));
    const o = await open(REGISTRATION);
    const out = openZip(await writeForm(o, new Map([['w1', '甲 & <乙>']])));
    expect(out.map((x) => x.name)).toEqual(['[Content_Types].xml', '_rels/.rels', 'word/document.xml']);
    const xml = await textOf(out[2]!);
    expect(xml).toContain('甲 &amp; &lt;乙&gt;');
    // The answer is written in the letters of the form.
    expect(/<w:r><w:rPr><w:rFonts w:eastAsia="仿宋"\/><w:sz w:val="24"\/><\/w:rPr><w:t xml:space="preserve">甲/.test(xml)).toBe(true);
  });

  it('fills lines of underscores and underlined spaces, which keep their length', async () => {
    const text = await filledText(p('姓名：__________ 性别：____ 电话：[u]                [/u]'));
    expect(text[0]).toBe('姓名：林知远____ 性别：男__ 电话：13800138000     ');
    expect((await filledText(p('Full name ____________________') + p('Phone ____________') + p('Email ______________________________') + p('Address ____') + p('Date of birth ____________'), en)).slice(0, 2)).toEqual(['Full name Zhiyuan Lin_________', 'Phone 0412345678__']);
  });

  it('follows 年 月 printed in a box', async () => {
    const body = table([['出生日期', '    年   月   日', '毕业时间', '   年   月'], ['单位', '职位', '在职时间', '离职原因'], ['', '', '  年  月至  年  月', '']]);
    expect(await filledText(p('基本情况') + body)).toEqual(expect.arrayContaining(['2002年3月15日', '2026年6月', '2025年11月至今']));
  });

  it('ticks a box however it is drawn', async () => {
    const wing = { xml: `<w:p><w:r><w:sym w:font="Wingdings" w:char="F0A8"/></w:r>${run('男 ')}<w:r><w:sym w:font="Wingdings" w:char="F0A8"/></w:r>${run('女')}</w:p>` };
    expect(await filledText(table([['姓名', '', '性别', wing]]))).toContain('☑男 □女');
    expect(await filledText(table([['姓名', '', '性别', '男□  女□']]))).toContain('男☑  女□');
    expect(await filledText(table([['姓名：', '性别：□男 □女']]))).toContain('性别：☑男 □女');
    const own = { xml: `<w:p><w:sdt><w:sdtPr><w14:checkbox><w14:checked w14:val="0"/></w14:checkbox></w:sdtPr><w:sdtContent>${run('☐')}</w:sdtContent></w:sdt>${run('男 ')}${run('☐女')}</w:p>` };
    const o = await open(table([['姓名', '', '性别', own]]));
    const xml = await textOf(openZip(await writeForm(o, new Map(answersFor(o.form, zh, { now }).map((a) => [a.id, a.value]))))[2]!);
    expect(xml).toContain('w14:val="1"');
  });

  it('fills an English form, with lists of jobs and referees', async () => {
    const got = said(await answers(p('Application for employment') + p('Personal details') + table([['Full name', ''], ['Phone', ''], ['Email', '']]) + p('Employment history') + table([['Employer', 'Position', 'Dates'], ['', '', ''], ['', '', ''], ['', '', '']]) + p('Referees') + table([['Name', 'Organisation', 'Phone'], ['', '', '']]), en));
    expect(got).toMatchObject({ 'Personal details/Full name': 'Zhiyuan Lin', 'Employment history/1/Employer': 'ByteDance', 'Employment history/2/Position': 'Backend Developer Intern', 'Employment history/3/Employer': '', 'Referees/1/Name': 'Dr Emily Carter' });
  });

  it('leaves what is about somebody else, or for the employer, empty', async () => {
    const got = said(await answers(table([['姓名', '', '电话', ''], [{ t: '用人单位意见', merge: 'start' }, '负责人姓名', '', ''], [{ merge: 'on' }, '电话', '', '']]) + p('房东信息') + table([['姓名', '', '电话', '']])));
    expect(got['房东信息/姓名']).toBe('');
    expect(got['房东信息/电话']).toBe('');
    expect(Object.keys(got).filter((k) => k.startsWith('用人单位意见'))).toEqual([]);
  });

  it('goes back to the part before once 学历 down the side ends, and signs nothing', async () => {
    const got = said(await answers(p('应聘登记表') + table([['姓名', '', ''], ['性别', '', ''], ['民族', '', ''], ['邮箱', '', ''], [{ t: '学历学位', merge: 'start' }, '全日制教育', ''], [{ merge: 'on' }, '在职教育', ''], ['手机', '', '']]) + p('本人声明以上属实。签名：          日期：        ')));
    expect(got['应聘登记表/手机']).toBe('13800138000');
    expect(Object.keys(got).filter((k) => /签名|日期/.test(k))).toEqual([]);
  });

  it('reads "Address:" beside its own cell, a question with boxes and no colon, and labels in two languages', async () => {
    const text = await filledText(p('Personal details') + table([['Full name:', ''], ['Email:', '']]) + p('Are you legally entitled to work in Australia? ☐ Yes ☐ No'), en);
    expect(text.slice(0, 5)).toEqual(['Personal details', 'Full name:', 'Zhiyuan Lin', 'Email:', 'zhiyuan.lin@example.com']);
    const got = said(await answers(p('二、教育背景 Education') + table([['时间 Period', '学校 School', '专业 Major', '学历 Degree'], ['', '', '', '']])));
    expect(got).toMatchObject({ '教育背景 Education/1/时间 Period': '2024.07-2026.06', '教育背景 Education/1/学历 Degree': '硕士' });
    const o = await open(p('您是否有驾照？ □是 □否'));
    expect(o.form.boxes[0]).toMatchObject({ label: '您是否有驾照？', options: ['是', '否'] });
  });

  it('puts schools and jobs together by date in a list that wants both', async () => {
    const heads = ['起止年月', '在何单位学习或工作', '任何职务', '证明人'];
    const blank = (n: number, m: number) => Array.from({ length: n }, () => Array.from({ length: m }, () => ''));
    const rows = async (body: string, of?: Resume) => {
      const o = await open(body);
      const got = answersFor(o.form, of ?? zh);
      const n = Math.max(...got.map((a) => a.row ?? 0));
      return Array.from({ length: n }, (_, i) => got.filter((a) => a.row === i + 1).map((a) => a.value));
    };
    const inOrder = await rows(p('学习工作经历') + table([heads, ...blank(8, 4)]));
    const starts = [...zh.education, ...zh.work].map((e) => e.startDate.slice(0, 7).replace('-', '.')).sort();
    expect(inOrder.map((r) => r[0]!.split('-')[0]).filter(Boolean)).toEqual(starts);
    expect(inOrder.find((r) => r[1] === zh.education[0]!.school)![2]).toBe('学生');
    expect(inOrder.find((r) => r[1] === zh.work[0]!.company)![2]).toBe(zh.work[0]!.position);
    expect(inOrder.every((r) => r[3] === '')).toBe(true);
    // Fewer lines than entries: the latest ones. From high school on, which the resume does not have: its line stays empty.
    expect((await rows(p('学习工作经历') + table([heads, ...blank(2, 4)]))).map((r) => r[0]!.split('-')[0])).toEqual(starts.slice(-2));
    expect((await rows(p('主要简历（从高中填起）') + table([['起止时间', '学校/单位', '专业/职务'], ...blank(8, 3)])))[0]).toEqual(['', '', '']);
    // Without a start the order is a guess, and a list of jobs alone is not such a list.
    expect((await rows(p('学习工作经历') + table([heads, ...blank(8, 4)]), { ...zh, work: zh.work.map((w) => ({ ...w, startDate: '' })) })).flat().join('')).toBe('');
    expect((await rows(p('工作经历') + table([['起止年月', '工作单位', '职务'], ...blank(4, 3)])))[0]![1]).toBe(zh.work[0]!.company);
  });

  it('says how many entries have no line in a list that is too short', async () => {
    const more = async (body: string) => (await answers(body)).filter((a) => a.more).map((a) => [a.row, a.more]);
    const all = zh.education.length + zh.work.length;
    expect(await more(p('学习工作经历') + table([['起止年月', '在何单位学习或工作', '任何职务'], ['', '', '']]))).toEqual([[1, all - 1]]);
    expect(await more(p('工作经历') + table([['起止年月', '工作单位', '职务'], ['', '', '']]))).toEqual([[1, zh.work.length - 1]]);
    expect(await more(p('工作经历') + table([['起止年月', '工作单位', '职务'], ...zh.work.map(() => ['', '', ''])]))).toEqual([]);
  });

  it('takes the name of the form for its name, also with an empty cell beside it', async () => {
    const o = await open(table([['示例集团应聘人员登记表', '', '', ''], ['姓名', '', '手机', '']]));
    expect(o.form.boxes.map((b) => b.label)).toEqual(['姓名', '手机']);
  });

  it('reads Employer and Position written out twice as a list of two jobs', async () => {
    const round = p('Employer: ____________ Position: ____________') + p('From: ________ To: ________');
    const got = await answers(p('Employment history (most recent first)') + round + round, en);
    expect(got.map((a) => `${a.row}/${a.label}=${a.value}`)).toEqual([
      '1/Employer=ByteDance', '1/Position=Data Analyst Intern', '1/From=11/2025', '1/To=', '2/Employer=Tencent', '2/Position=Backend Developer Intern', '2/From=06/2023', '2/To=09/2023',
    ]);
  });

  it('writes a date the way the language of the form does', async () => {
    expect((await answers(p('Full name: ________ Date of birth: ____/____/______'), en)).map((a) => a.value)).toEqual(['Zhiyuan Lin', '15/03/2002']);
    expect(said(await answers(table([['姓名', '', '出生日期', ''], ['手机', '', '毕业时间', '']])))).toMatchObject({ '/出生日期': '2002.03.15', '/毕业时间': '2026.06' });
    expect(said(await answers(table([['姓名', '', '出生日期（YYYY-MM-DD）', ''], ['手机', '', '邮箱', '']])))['/出生日期（YYYY-MM-DD）']).toBe('2002-03-15');
  });

  it('offers Yes and No where the form prints them, and keeps two questions in a line apart', async () => {
    const { form } = await open(
      table([['Full name', ''], ['Do you need sponsorship?', 'Yes / No'], ['是否服从调剂', '是/否']]) +
      p('Do you hold a licence?  Yes ☐  No ☐') + p("Supervisor's name:                May we contact them?  Yes ☐  No ☐"),
    );
    expect(form.boxes.map((b) => [b.label, b.options])).toEqual([
      ['Full name', undefined], ['Do you need sponsorship?', ['Yes', 'No']], ['是否服从调剂', ['是', '否']],
      ['Do you hold a licence?', ['Yes', 'No']], ["Supervisor's name", undefined], ['May we contact them?', ['Yes', 'No']],
    ]);
  });

  it('knows a list of jobs that also asks for phone numbers, and never puts the applicant\'s own there', async () => {
    const got = await answers(p('候选人姓名：__________') + table([['序号', '公司名称', '任职时间', '职位', '离职原因', '上级联系电话', 'HR联系电话'], ['1', '', '', '', '', '', '']]));
    const by = Object.fromEntries(got.map((a) => [a.label, a.value]));
    expect(by).toMatchObject({ 公司名称: '字节跳动', 任职时间: '2025.11-至今', 职位: '数据分析实习生', 上级联系电话: '', HR联系电话: '' });
  });

  it('takes the name a paper form opens with for the applicant\'s, unless the paper is about somebody else', async () => {
    const boxes = table([['1. Full name', ''], ['2. Email', ''], ["3. Manager's name", '']]);
    expect((await answers(p('Supplementary Questionnaire') + boxes, en)).map((a) => a.value)).toEqual(['Zhiyuan Lin', 'zhiyuan.lin@example.com', '']);
    for (const title of ['Nomination form', 'Employer statement', 'Parent consent']) {
      expect((await answers(p(title) + boxes, en)).map((a) => a.value)).toEqual(['', '', '']);
    }
  });

  it('leaves out what the employer fills in afterwards, and a promise to sign', async () => {
    const { form } = await open(table([
      ['姓名', '', '手机', ''], ['诚信承诺', { t: '本人承诺所填内容真实。 承诺人：        年  月  日', span: 3 }], ['用人部门意见', { span: 3 }],
    ]) + p('以下由人力资源部填写：') + table([['面试日期', '', '录用薪资', '']]) + p('FOR OFFICE USE ONLY') + table([['Interviewed by', '', 'Salary', '']]));
    expect(form.boxes.map((b) => b.label)).toEqual(['姓名', '手机']);
  });

  it('reads labels in English and Chinese together, whichever comes first', async () => {
    const got = await answers(p('APPLICATION FOR EMPLOYMENT 職位申請表') + table([['Name in English 英文姓名', '', 'Email 電郵', ''], ['Tel. No. 電話', '', 'Date of Birth 出生日期', '']]) +
      p('EDUCATION 學歷') + table([['School / Institution 學校', 'From 由', 'To 至', 'Qualification 資格'], ['', '', '', '']]), en);
    expect(got.map((a) => a.value)).toEqual(['Zhiyuan Lin', 'zhiyuan.lin@example.com', '0412345678', '15/03/2002', 'The Australian National University', '07/2024', '06/2026', 'Master']);
  });

  it('writes an answer in a size that can be read, whatever the mark of the empty cell says', async () => {
    const small = p('', '<w:rFonts w:eastAsia="宋体"/><w:sz w:val="4"/><w:szCs w:val="4"/>');
    const o = await open(table([['姓名', { xml: small }, '手机', ''], ['邮箱', '', '性别', '']]));
    const xml = await textOf(openZip(await writeForm(o, new Map(answersFor(o.form, zh, { now }).map((a) => [a.id, a.value])))).find((x) => x.name === 'word/document.xml')!);
    const cell = /<w:r>(?:(?!<\/w:r>).)*林知远/.exec(xml)![0];
    expect(cell).toContain('宋体');
    expect(cell).not.toContain('w:sz');
  });

  it('reads referees side by side, and leaves the day of the signature alone', async () => {
    const got = await answers(p('References') + table([['', 'Referee 1', 'Referee 2'], ['Name', '', ''], ['Position', '', ''], ['Phone', '', '']]) + p('Applicant signature ____________ Date ____________'), en);
    expect(got.map((a) => a.value)).toEqual(en.referees.flatMap((r) => [r.name, r.title, r.phone]));
  });

  it('takes a blank row under filled-in pairs for room, not for boxes', async () => {
    const o = await open(table([['姓名', '', '手机', ''], ['', '', '', ''], ['邮箱', '', '性别', '']]));
    expect(o.form.boxes.map((b) => b.label)).toEqual(['姓名', '手机', '邮箱', '性别']);
  });

  it('puts the photo in its cell, as a part of the file', async () => {
    const o = await open(REGISTRATION);
    const photo = { bytes: new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3]), width: 295, height: 413 };
    const parts = openZip(await writeForm(o, new Map(), photo));
    const text = async (name: string): Promise<string> => textOf(parts.find((x) => x.name === name)!);
    expect(await bytesOf(parts.find((x) => x.name === 'word/media/raf-photo.jpeg')!)).toEqual(photo.bytes);
    expect(await text('word/_rels/document.xml.rels')).toMatch(/Id="rafPhoto1"[^>]*Target="media\/raf-photo\.jpeg"/);
    expect(await text('[Content_Types].xml')).toMatch(/<Default Extension="jpeg" ContentType="image\/jpeg"\/>/);
    const xml = await text('word/document.xml');
    expect(xml).toContain('r:embed="rafPhoto1"');
    expect(xml).not.toContain('照');
    // Every id the document uses is one the list has, and the markup still parses.
    expect(parseXml(xml)).not.toBeNull();
    expect(openZip(await writeForm(o, new Map())).length).toBe(3);
  });

  it('puts what the person typed, in several lines', async () => {
    const o = await open(table([['姓名', ''], ['特长', '']]));
    const doc = parseXml(await textOf(openZip(await writeForm(o, new Map([['w2', '篮球\n摄影']])))[2]!))!;
    expect([...doc.getElementsByTagNameNS('*', 'p')].map(paragraphText)).toEqual(['姓名', '', '特长', '篮球\n摄影']);
  });

  it('reads nothing that a person looking at the form could not see', async () => {
    const hidden = (pr: string) => `<w:p>${run('身份证号：__________', pr)}</w:p>`;
    const seen = table([['姓名', '', '性别', '', '手机', '']]);
    for (const pr of ['<w:vanish/>', '<w:webHidden/>', '<w:sz w:val="2"/>', '<w:color w:val="FFFFFF"/>', '<w:color w:val="FDFDFD"/>', '<w:color w:val="1F3864"/><w:shd w:val="clear" w:fill="203864"/>']) {
      expect((await open(seen + hidden(pr))).form.boxes.map((b) => b.label), pr).toEqual(['姓名', '性别', '手机']);
    }
    const row = '<w:tr><w:trPr><w:hidden/></w:trPr><w:tc><w:p><w:r><w:t>身份证号</w:t></w:r></w:p></w:tc><w:tc><w:p/></w:tc></w:tr>';
    expect((await open(seen.replace('</w:tbl>', `${row}</w:tbl>`))).form.boxes).toHaveLength(3);
    // By a style, one it builds on, or the look of the whole file.
    const style = (id: string, body: string, type = 'character') => `<w:style w:type="${type}" w:styleId="${id}">${body}</w:style>`;
    const styles = style('Base', '<w:rPr><w:vanish/></w:rPr>') + style('Quiet', '<w:basedOn w:val="Base"/>') + style('Tiny', '<w:rPr><w:sz w:val="4"/></w:rPr>', 'paragraph') + style('Plain', '<w:rPr><w:b/></w:rPr>');
    const labels = async (body: string) => { const o = await openForm(await docx(seen + body, styles)); return 'problem' in o ? o.problem : o.form.boxes.map((b) => b.label); };
    expect(await labels(hidden('<w:rStyle w:val="Quiet"/>'))).toEqual(['姓名', '性别', '手机']);
    expect(await labels(`<w:p><w:pPr><w:pStyle w:val="Tiny"/></w:pPr>${run('身份证号：__________')}</w:p>`)).toEqual(['姓名', '性别', '手机']);
    expect(await labels(hidden('<w:rStyle w:val="Plain"/>'))).toEqual(['姓名', '性别', '手机', '身份证号']);
    // White words on a dark cell are how many forms print their headings.
    const dark = { xml: `<w:p>${run('姓名', '<w:color w:val="FFFFFF"/><w:shd w:val="clear" w:fill="1F3864"/>')}</w:p>` };
    expect((await open(table([[dark, '']]))).form.boxes.map((b) => b.label)).toEqual(['姓名']);
  });

  it('is quick with very long lines, and refuses a file whose parts share their bytes', async () => {
    const started = performance.now();
    expect(await openForm(await docx(p(`年${' '.repeat(60_000)}至${'_'.repeat(60_000)}x`) + p(`□${'/'.repeat(60_000)}x`) + table([[`年${' '.repeat(60_000)}x`, ''], ['性别', `□男${'、'.repeat(60_000)}x □女`]])))).toHaveProperty('form');
    expect(performance.now() - started).toBeLessThan(5000);
    const bytes = await docx(p('x'.repeat(2000)));
    const parts = openZip(bytes);
    const twice = closeZip([parts[2]!], []);
    // Two entries of the directory that point at the same part.
    const end = twice.length - 22;
    const view = new DataView(twice.buffer, twice.byteOffset);
    const entry = twice.slice(view.getUint32(end + 16, true), end);
    const forged = new Uint8Array(twice.length + entry.length * 9);
    forged.set(twice.subarray(0, end));
    for (let i = 0; i < 9; i += 1) forged.set(entry, end + entry.length * i);
    forged.set(twice.subarray(end), forged.length - 22);
    new DataView(forged.buffer).setUint16(forged.length - 12, 10, true);
    expect(await openForm(forged)).toEqual({ problem: 'not_docx' });
  });

  it('says what is wrong with a file it cannot fill', async () => {
    expect(await openForm(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0, 0]))).toEqual({ problem: 'old_doc' });
    expect(await openForm(new TextEncoder().encode('hello'))).toEqual({ problem: 'not_docx' });
    expect(await openForm(await docx(p('招聘启事') + p('我们在找一位工程师。')))).toEqual({ problem: 'no_boxes' });
  });
});
