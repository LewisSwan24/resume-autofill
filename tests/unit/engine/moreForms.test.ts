// Forms of kinds not tried before: official and bank forms, graduate programs in English, forms in traditional characters.
import { afterEach, describe, expect, it } from 'vitest';
import { numberIn } from '../../../src/engine/numberedBoxes';
import { planFill } from '../../../src/engine/plan';
import { scanDocument } from '../../../src/engine/scan';
import { createSampleProfile } from '../../../src/schema';
import type { Resume } from '../../../src/schema';

afterEach(() => {
  document.body.innerHTML = '';
});

const sample = (id: 'sample-zh' | 'sample-en', change: (r: Resume) => void = () => {}): Resume => {
  const r = structuredClone(createSampleProfile().resumes.find((x) => x.id === id)!);
  change(r);
  return r;
};

/** What goes into each box under one heading: the text, the option picked, or null when it is left alone. */
const filled = (resume: Resume, heading: string, labels: string[]): (string | null)[] => filledParts(resume, [[heading, labels]]);

/** Several parts one under another, each with its heading: what goes in every box, in order. */
function filledParts(resume: Resume, parts: (readonly [string, string[]])[]): (string | null)[] {
  let i = 0;
  const box = (label: string) => {
    i += 1;
    const [text, options] = label.split(' :: ');
    const control = options
      ? `<select id="q${i}"><option value="">请选择</option>${options.split(';').map((o) => `<option>${o}</option>`).join('')}</select>`
      : `<input id="q${i}" type="text">`;
    return `<div><label for="q${i}">${text}</label>${control}</div>`;
  };
  document.body.innerHTML = `<form>${parts.map(([heading, labels]) => `<section><h3>${heading}</h3>${labels.map(box).join('')}</section>`).join('')}</form>`;
  const { contexts, classifications } = scanDocument(document);
  const { steps } = planFill(contexts, classifications, resume, {}, { now: new Date('2026-12-27T00:00:00') });
  return contexts.map((c) => {
    const intent = steps.find((s) => s.fieldId === c.control.id)?.intent;
    if (!intent) return null;
    if (intent.kind === 'text') return intent.text;
    if (intent.kind !== 'choice') return 'display' in intent ? intent.display : 'checked' in intent ? String(intent.checked) : '';
    const picked = intent.match(c.control.options ?? []);
    return picked.status === 'matched' ? c.control.options![picked.index]!.label : null;
  });
}

describe('about a relative, not the applicant', () => {
  it('leaves a box about the parents alone', () => {
    expect(filled(sample('sample-en'), 'Monitoring', ['Highest qualification of your parents', 'Parent/guardian email', "Your partner's nationality"])).toEqual([null, null, null]);
    expect(filled(sample('sample-zh'), '其他信息', ['父母最高学历', '您父母的职业', '配偶毕业院校'])).toEqual([null, null, null]);
  });
});

describe('a form in traditional characters', () => {
  const zh = sample('sample-zh');
  it('reads the level asked for as it does in simplified ones', () => {
    const labels = ['最高學歷 :: 高中職;專科;大學;碩士;博士', '學校名稱'];
    expect(filled(zh, '學歷', labels)).toEqual(['碩士', '澳大利亚国立大学']);
    expect(filled(zh, '學歷', ['碩士畢業院校', '本科畢業院校'])).toEqual(['澳大利亚国立大学', '浙江大学']);
  });
  it('shows the label as the page has it', () => {
    filled(zh, '學歷', ['最高學歷']);
    const { contexts, classifications } = scanDocument(document);
    expect(planFill(contexts, classifications, zh).steps.map((r) => r.label)).toEqual(['最高學歷']);
  });
  it('does not take an English alias for a former name', () => {
    expect(filled(sample('sample-zh', (r) => { r.questions.formerName = '林小远'; }), '個人資料', ['英文別名', '曾用名'])).toEqual([null, '林小远']);
  });
});

describe('the part of the form decides', () => {
  it('leaves school boxes empty when the resume has no such school', () => {
    expect(filled(sample('sample-en'), 'Secondary education', ['School name', 'Year completed'])).toEqual([null, null]);
  });
  it('says what kind of job a past one was, not what is wanted now', () => {
    expect(filled(sample('sample-en', (r) => { r.jobIntention.employmentType = 'full_time'; }), 'Employment', ['Employer', 'Employment type :: Full-time;Part-time;Internship'])[1]).toBe('Internship');
  });
});

/** A table: one heading row, and boxes under it. */
function rows(resume: Resume, title: string, heads: string[], count: number): (string | null)[][] {
  const cell = (r: number, c: number) => `<td><input id="r${r}c${c}" type="text"></td>`;
  document.body.innerHTML = `<form><section><h3>${title}</h3><table><thead><tr>${heads.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${Array.from({ length: count }, (_, r) => `<tr>${heads.map((_h, c) => cell(r, c)).join('')}</tr>`).join('')}</tbody></table><div><label for="below">毕业论文题目</label><input id="below" type="text"></div></section></form>`;
  const { contexts, classifications } = scanDocument(document);
  const { steps } = planFill(contexts, classifications, resume, {}, { now: new Date('2026-12-27T00:00:00') });
  const said = (id: string) => { const it = steps.find((s) => s.fieldId === contexts.find((c) => c.control.el.id === id)?.control.id)?.intent; return it?.kind === 'text' ? it.text : null; };
  return [...Array.from({ length: count }, (_, r) => heads.map((_h, c) => said(`r${r}c${c}`))), [said('below')]];
}

describe('a table of schools', () => {
  const zh = sample('sample-zh', (r) => { r.education[0]!.thesis = '本科论文'; r.education[1]!.thesis = '硕士论文'; });
  it('does not answer a yes or no with the name of a degree, and asks a box under it of the highest', () => {
    expect(rows(zh, '第二步 教育经历', ['学校', '学历', '是否最高学历'], 2)).toEqual([['浙江大学', '本科', null], ['澳大利亚国立大学', '硕士', null], ['硕士论文']]);
  });
  it('does not date a post at school by a prize', () => {
    expect(rows(sample('sample-zh'), '第四步 校园任职', ['时间', '组织名称', '担任职务'], 1)[0]).toEqual([null, null, null]);
  });
});

describe('one of several', () => {
  it('takes no scale of the GPA for the full marks of an entrance exam', () => {
    expect(filled(sample('sample-zh'), '教育经历', ['高考总分', '高考满分'])).toEqual([null, null]);
  });
  it('gives earlier study the earlier degree, after a part for the current one', () => {
    document.body.innerHTML = '<form><section><h3>Your degree</h3><div><label for="a">Name of degree</label><input id="a"></div></section><section><h3>Prior tertiary study</h3><div><label for="b">Institution</label><input id="b"></div></section></form>';
    const { contexts, classifications } = scanDocument(document);
    const { steps } = planFill(contexts, classifications, sample('sample-en'));
    expect(steps.map((s) => (s.intent.kind === 'text' ? s.intent.text : ''))).toEqual(['Master of Computer Science', 'Zhejiang University']);
    expect(filled(sample('sample-en'), 'Previous education', ['Institution'])).toEqual(['The Australian National University']);
  });
  it('leaves jobs of one trade to the applicant', () => {
    expect(filled(sample('sample-en'), 'Legal work experience', ['Role', 'Duties'])).toEqual([null, null]);
    expect(filled(sample('sample-en'), 'Relevant work experience', ['Role'])).toEqual(['Data Analyst Intern']);
  });
});

describe('someone else\'s, or something else\'s', () => {
  it('keeps to the applicant\'s own phone and email', () => {
    expect(filled(sample('sample-zh'), '个人信息', ['单位联系电话', '学校邮箱', '工作邮箱', '手机'])).toEqual([null, null, null, '13800138000']);
    expect(filled(sample('sample-en'), 'Contact details', ['Work phone', 'University email', 'Mobile'])).toEqual([null, null, '0412345678']);
  });
  it('takes no team for the authority over a post, and no address for the country of permanent residence', () => {
    expect(filled(sample('sample-zh'), '报名信息', ['主管部门'])).toEqual([null]);
    expect(filled(sample('sample-en'), 'Applicant', ['Country of permanent residence', 'Country'])).toEqual([null, 'Australia']);
  });
  it('names one certificate only with that certificate', () => {
    const zh = sample('sample-zh');
    expect(filled(zh, '应聘登记表', ['执业医师资格证书', '护士执业证书', '职称取得时间'])).toEqual([null, null, null]);
    expect(filled(zh, '应聘登记表', ['资格证书'])).toEqual([zh.certificates[0]!.name]);
    expect(filled(sample('sample-en', (r) => { r.certificates = [{ ...sample('sample-zh').certificates[0]!, name: 'First Aid' }]; }), 'Details', ['Teaching licence', 'Certificate name'])).toEqual([null, 'First Aid']);
  });
  it('takes no place in a class for a place in a contest, and no school attended for one taught at', () => {
    const zh = sample('sample-zh', (r) => { for (const e of r.education) e.ranking = '3/120'; });
    expect(filled(zh, '6. 竞赛与获奖', ['竞赛名称', '名次'])[1]).toBeNull();
    expect(filled(zh, '教学经历', ['学校名称'])).toEqual([null]);
  });
  it('does not say the highest degree twice', () => {
    expect(filled(sample('sample-en'), 'Qualifications', ['Highest qualification', 'Other qualifications'])).toEqual(['Master', null]);
  });
});

describe('what the heading says of the entries', () => {
  const zh = sample('sample-zh');
  it('reads a level in brackets', () => {
    expect(filled(zh, '学历信息（最高学历）', ['院校'])).toEqual(['澳大利亚国立大学']);
    expect(filled(zh, '学历信息（本科）', ['院校'])).toEqual(['浙江大学']);
  });
  it('puts them in the order asked for', () => {
    const first = (title: string, r = zh) => rows(r, title, ['学校名称', '学历'], 2).slice(0, 2).map((x) => x[1]);
    expect(first('教育经历')).toEqual(['本科', '硕士']);
    expect(first('教育經歷（由最近開始）')).toEqual(['硕士', '本科']);
    expect(first('3. 教育经历（从最高学历开始填写）')).toEqual(['硕士', '本科']);
    expect(first('教育经历（自高中起）')).toEqual(['本科', '硕士']);
    expect(first('教育经历（由近及远）', sample('sample-zh', (r) => { r.education[0]!.endDate = ''; r.education[0]!.startDate = ''; }))).toEqual(['本科', '硕士']);
  });
  it('reads a given name beside a surname, and a course beside a school', () => {
    const r = sample('sample-zh', (x) => { x.basics.familyNamePinyin = 'Lin'; x.basics.givenNamePinyin = 'Zhiyuan'; x.basics.englishName = 'Leo Lin'; });
    expect(filled(r, '個人資料', ['英文姓氏', '英文名字'])).toEqual(['Lin', 'Zhiyuan']);
    expect(filled(r, '個人資料', ['英文名字'])).toEqual(['Leo Lin']);
    expect(filled(sample('sample-zh', (x) => { x.education[1]!.courses = '数据结构、操作系统'; }), '教育程度', ['院校名稱', '課程'])).toEqual(['澳大利亚国立大学', '计算机科学']);
  });
});

describe('a part with room for one entry', () => {
  const zh = sample('sample-zh');
  it('takes the highest schooling and the last job, whichever way round the resume has them', () => {
    expect(filled(zh, '学历', ['就读学校', '毕业年份'])).toEqual(['澳大利亚国立大学', '2026']);
    expect(filled(zh, '报考人员信息登记表', ['学历（学位）', '毕业学校'])).toEqual(['硕士', '澳大利亚国立大学']);
    expect(filled(zh, '工作经历', ['公司名称', '开始时间'])).toEqual(['字节跳动', '2025-11']);
  });
  it('gives "Previous jobs" the ones before the job asked for first', () => {
    document.body.innerHTML = '<form><section><h3>Current or most recent job</h3><div><label for="a">Organisation</label><input id="a"></div><div><label for="b">Job title</label><input id="b"></div></section><section><h3>Previous jobs</h3><table><thead><tr><th>Organisation</th><th>Reason for leaving</th></tr></thead><tbody><tr><td><input id="c"></td><td><input></td></tr><tr><td><input id="d"></td><td><input></td></tr></tbody></table></section></form>';
    const { contexts, classifications } = scanDocument(document);
    const { steps } = planFill(contexts, classifications, sample('sample-en'));
    expect(steps.map((s) => (s.intent.kind === 'text' ? s.intent.text : ''))).toEqual(['ByteDance', 'Data Analyst Intern', 'Tencent']);
  });
  it('types no degree where a date goes, and no parent for both', () => {
    expect(filled(sample('sample-en'), 'Academic', ['University', 'Course start (MM/YYYY)'])).toEqual(['The Australian National University', '07/2024']);
    expect(filled(zh, '报考人员信息登记表', ['父母所在单位', '父亲工作单位'])[0]).toBeNull();
    expect(filled(zh, '个人资料', ['家庭所在城市'])).toEqual([null]);
  });
});

describe('a box that names no level', () => {
  it('is about the schooling named above it', () => {
    const zh = sample('sample-zh', (r) => { r.education[0]!.ranking = '5/120'; r.education[1]!.ranking = ''; });
    expect(filled(zh, '报名登记', ['本科阶段综合排名', '研究生阶段综合排名'])).toEqual(['5/120', null]);
    expect(filled(zh, '报名登记', ['本科院校', '专业', '毕业时间', '研究生院校'])).toEqual(['浙江大学', '计算机科学与技术', '2024-06', '澳大利亚国立大学']);
  });
  it('is about the first degree after "College", where graduate school is asked too', () => {
    const en = sample('sample-en');
    expect(filled(en, 'Education', ['College name', 'Degree obtained', 'Graduate school name'])).toEqual(['Zhejiang University', 'Bachelor', 'The Australian National University']);
    expect(filled(en, 'Education', ['College name', 'Degree obtained'])).toEqual(['The Australian National University', 'Master']);
  });
});

describe('places and days in a row', () => {
  it('does not date a piece of work by a prize, nor place a job at the applicant\'s home', () => {
    expect(rows(sample('sample-zh'), '代表性成果', ['成果名称', '类别', '时间'], 1)[0]).toEqual([null, null, null]);
    const en = rows(sample('sample-en'), 'Professional experience', ['Employer', 'Country', 'Job title'], 2);
    expect(en.slice(0, 2)).toEqual([['ByteDance', null, 'Data Analyst Intern'], ['Tencent', null, 'Backend Developer Intern']]);
  });
  it('reads "Highest completed degree" and "Other degree" as parts for schooling', () => {
    document.body.innerHTML = ['Highest completed degree', 'Other degree'].map((t, i) => `<section><h3>${t}</h3><div><label for="i${i}">Awarding institution</label><input id="i${i}"></div></section>`).join('');
    const { contexts, classifications } = scanDocument(document);
    expect(planFill(contexts, classifications, sample('sample-en')).steps.map((s) => (s.intent.kind === 'text' ? s.intent.text : ''))).toEqual(['The Australian National University', 'Zhejiang University']);
  });
});

describe('an employer\'s own boxes', () => {
  it('leaves an address, a telephone and a title beside a job title to whoever they belong to', () => {
    const en = sample('sample-en');
    expect(filled(en, 'Present or most recent employer', ['Name of employer', 'Address'])).toEqual(['ByteDance', null]);
    expect(filled(en, 'Personal details', ['Home telephone', 'Mobile telephone', 'Work telephone'])).toEqual([null, '0412345678', null]);
    expect(filled(en, 'References: referee 1', ['Title', 'Job title', 'Email address'])).toEqual([null, 'Senior Lecturer', 'emily.carter@example.com']);
    expect(filled(en, 'Work rights', ['Visa number', 'Visa subclass'])).toEqual([null, 'Subclass 485']);
  });
});

describe('entries told apart by a number in the label', () => {
  const en = sample('sample-en');
  it('gives each number its own entry', () => {
    expect(filled(en, 'Education', ['Institution 1', 'Qualification 1', 'Institution 2', 'Qualification 2'])).toEqual(['The Australian National University', 'Master', 'Zhejiang University', 'Bachelor']);
    expect(filled(en, 'Employment', ['Company 1', 'Dates 1', 'Company 2', 'Dates 2'])).toEqual(['ByteDance', '2025-11 - Present', 'Tencent', '2023-06 - 2023-09']);
    expect(filled(en, 'Referees', ['Referee 1 name', 'Referee 1 institution', 'Referee 2 name', 'Referee 2 institution'])).toEqual(['Dr Emily Carter', 'The Australian National University', 'Michael Brown', 'ByteDance']);
  });
  it('takes two lines of one address and two choices for no entries', () => {
    expect(numberIn('Address line 2')).toBeNull();
    expect(numberIn('Preferred position 2')).toBeNull();
    expect(numberIn('意向岗位1')).toBeNull();
    expect(numberIn('Mobile 2')).toBeNull();
    expect(numberIn('第二段实习公司')).toEqual({ asks: '实习公司', nth: 2 });
    expect(numberIn('证明人2姓名')).toEqual({ asks: '证明人姓名', nth: 2 });
    expect(filled(en, 'Address', ['Residential address line 1', 'Residential address line 2', 'Suburb'])).toEqual(['1 Example St', null, 'Canberra']);
  });
  it('types a blog where a blog\'s address goes, and no home', () => {
    const r = sample('sample-zh', (x) => { x.contact.website = 'https://blog.example.com'; x.contact.address.street = '示例路1号'; });
    expect(filled(r, '附加信息', ['博客地址'])).toEqual(['https://blog.example.com']);
  });
});

describe('languages at large', () => {
  it('names the language beside its level in a box that asks for no language', () => {
    const zh = sample('sample-zh');
    expect(filled(zh, '资格', ['语言能力'])[0]).toMatch(/^英语/);
    expect(filled(zh, '语言', ['外语语种', '语言水平'])).toEqual(['英语', '流利']);
  });
});

describe('places and people that are not the applicant\'s', () => {
  it('leaves the state of a school or a licence, and the address of a reference', () => {
    const en = sample('sample-en');
    expect(filled(en, 'Secondary education', ['High school', 'State'])[1]).toBeNull();
    expect(rows(en, 'Licenses', ['License type', 'State'], 2).slice(0, 2).map((r) => r[1])).toEqual([null, null]);
    expect(rows(en, 'References (not related to you)', ['Name', 'Address', 'Phone'], 2).slice(0, 2).map((r) => r[1])).toEqual([null, null]);
    expect(filled(en, 'Applicant', ['State'])).toEqual(['ACT']);
  });
  it('does not name the parents again under 社会关系', () => {
    document.body.innerHTML = ['家庭成员', '社会关系'].map((t, i) => `<section><h3>${t}</h3><div><label for="i${i}">姓名</label><input id="i${i}"></div><div><label for="r${i}">与本人关系</label><input id="r${i}"></div></section>`).join('');
    const { contexts, classifications } = scanDocument(document);
    expect(planFill(contexts, classifications, sample('sample-zh')).steps.map((s) => (s.intent.kind === 'text' ? s.intent.text : ''))).toEqual(['林建国', '父亲']);
  });
});

describe('names, numbers and addresses that ask for one thing', () => {
  it('gives the number of no other certificate, no papers for a name, and the whole address', () => {
    const zh = sample('sample-zh', (r) => { r.certificates[0]!.number = 'X-1'; Object.assign(r.contact.address, { province: '示例省', city: '示例市', street: '示例路1号' }); });
    expect(filled(zh, '应聘人员登记表', ['执业证书编号', '家庭详细住址'])).toEqual([null, '示例省示例市示例路1号']);
    const en = sample('sample-en', (r) => { r.questions.publications = 'One paper'; });
    expect(filled(en, 'Your profile', ['Name in publications'])).toEqual([null]);
  });
});

describe('a street to apply for, and two people in one box', () => {
  it('are left to the applicant', () => {
    expect(filled(sample('sample-zh', (r) => { r.contact.address.street = '示例路1号'; }), '报名表', ['报考街道'])).toEqual([null]);
    expect(filled(sample('sample-en'), 'Volunteer application', ['Two referees'])).toEqual([null]);
  });
});

describe('a first degree beside a postgraduate one, and the state of a check', () => {
  it('gives each its own', () => {
    const en = sample('sample-en');
    expect(filled(en, 'Degree', ['University', 'Degree subject', 'Year of graduation', 'Postgraduate university'])).toEqual(['Zhejiang University', 'Computer Science and Technology', '2024', 'The Australian National University']);
    expect(filled(en, 'Suitability', ['WWCC number', 'WWCC state'])).toEqual([null, null]);
  });
});

describe('levels as Indian forms name them', () => {
  it('fills UG and PG with two degrees, and school marks with neither', () => {
    const en = sample('sample-en', (r) => { r.education.forEach((e, i) => { e.averageMark = String(70 + i); }); });
    expect(filled(en, 'Academics', ['10th Percentage', 'UG Degree', 'UG College', 'PG Degree', 'PG College', 'Subjects failed'])).toEqual([null, 'Bachelor', 'Zhejiang University', 'Master', 'The Australian National University', null]);
  });
});

describe('a level that names no school, and parts about the job on offer', () => {
  it('gives 第一学历 and 最高学历 the schools under each', () => {
    expect(filled(sample('sample-zh'), '教育信息', ['第一学历', '毕业院校', '专业', '最高学历', '毕业院校', '专业'])).toEqual(['本科', '浙江大学', '计算机科学与技术', '硕士', '澳大利亚国立大学', '计算机科学']);
  });
  it('fills no school or date of the applicant\'s under Vacancy', () => {
    expect(filled(sample('sample-en'), 'Vacancy', ['School', 'Closing date'])).toEqual([null, null]);
  });
});

describe('one day and a stretch', () => {
  it('types no span under "Date"', () => {
    const got = rows(sample('sample-en'), 'Qualifications', ['Qualification', 'Date'], 2).slice(0, 2);
    expect(got.map((r) => r[0])).toEqual(['Master', 'Bachelor']);
    expect(got.every((r) => !/ - /.test(r[1] ?? ''))).toBe(true);
  });
});

describe('排名 beside a paper, and an employer asked for alone', () => {
  it('writes no class rank among papers', () => {
    const got = rows(sample('sample-zh'), '代表性论文', ['题目', '期刊', '排名'], 2);
    expect(got.flat().every((v) => !v)).toBe(true);
  });
  it('gives 现工作单位 the employer without the job title', () => {
    expect(filled(sample('sample-zh'), '申请人信息', ['姓名', '现工作单位'])).toEqual(['林知远', '字节跳动']);
  });
});

describe('备用联系人', () => {
  it('writes no phone of the applicant\'s beside it', () => {
    const zh = sample('sample-zh', (r) => { r.contact.altPhone = '13600136000'; });
    expect(filled(zh, '基本情况', ['备用联系人', '备用联系人电话', '备用电话'])).toEqual([null, null, '13600136000']);
  });
});

describe('papers and former employers', () => {
  it('writes no thesis as a paper that came out', () => {
    const zh = sample('sample-zh', (r) => { r.education.forEach((e) => { e.thesis = '一种示例方法'; }); });
    expect(rows(zh, '科研情况', ['发表时间', '论文题目', '期刊名称'], 2).slice(0, 2).flat().every((v) => !v)).toBe(true);
  });
  it('writes no referee\'s phone beside a former employer', () => {
    expect(filled(sample('sample-en'), 'Previous Employment', ['Company', 'Phone', 'Job Title'])).toEqual(['ByteDance', null, 'Data Analyst Intern']);
  });
});

describe('a date of leaving the army, a phone at work, and Dr or Ms', () => {
  it('writes no date of a prize as 退伍时间', () => {
    expect(filled(sample('sample-zh'), '入职登记表', ['是否退伍军人', '退伍时间'])).toEqual([null, null]);
  });
  it('writes no kind of phone as an employer\'s telephone', () => {
    expect(filled(sample('sample-en'), 'Current or most recent employer', ['Employer name', 'Telephone', 'Job title'])).toEqual(['ByteDance', null, 'Data Analyst Intern']);
  });
  it('writes no job as the Title beside a referee\'s surname', () => {
    expect(filled(sample('sample-en'), 'Referees', ['Title', 'Surname', 'First name', 'Email'])[0]).toBe(null);
  });
});

describe('a degree asked for by 获, and what is applied for', () => {
  it('fills 获本科学历信息 with the first degree', () => {
    expect(filled(sample('sample-zh'), '获本科学历信息', ['毕业专业', '毕业年月'])).toEqual(['计算机科学与技术', '2024-06']);
  });
  it('writes no school of the applicant\'s as the one applied to, and no prize giver as the university', () => {
    const zh = sample('sample-zh', (r) => { r.education.forEach((e) => { e.department = '示例学院'; }); r.awards.forEach((a) => { a.issuer = '教育部'; }); });
    expect(filled(zh, '报考信息', ['报考导师', '报考学院'])).toEqual([null, null]);
    expect(filled(zh, '获硕士学位信息', ['授予单位', '专业名称'])).toEqual([null, '计算机科学']);
    expect(filled(zh, '应聘登记表', ['专业及毕业年份'])).toEqual([null]);
  });
});

describe('two things asked for in one box', () => {
  it('writes no town alone as "School Name and Location"', () => {
    const en = sample('sample-en', (r) => { r.education.forEach((e) => { e.city = 'Canberra'; }); });
    expect(rows(en, 'Education', ['School Name and Location', 'Major'], 2).slice(0, 2).map((r) => r[0])).toEqual([null, null]);
  });
});

describe('parts of a form no list names', () => {
  const en = sample('sample-en');
  const zh = sample('sample-zh');
  it('knows Mandatory training and 家庭状况 by a word in them', () => {
    expect(rows(en, 'Mandatory training', ['Course', 'Date completed', 'Provider'], 2).slice(0, 2).flat().every((v) => !v)).toBe(true);
    expect(rows(zh, '家庭状况', ['姓名', '关系', '年龄'], 2)[0]).toEqual(['林建国', '父亲', null]);
  });
  it('writes no referee as Job reference, no year of a degree as the highest school year, and no degree as its start', () => {
    expect(filled(en, 'About the role', ['Job reference'])).toEqual([null]);
    expect(filled(en, 'School', ['Current or last school', 'Highest year completed'])[1]).toBe(null);
    expect(filled(en, 'Your degree', ['University', 'Degree start', 'Second degree major'])).toEqual(['The Australian National University', expect.not.stringMatching(/Master/), null]);
  });
  it('leaves a box for two things blank when it has one of them', () => {
    expect(filled(zh, '入职信息', ['紧急联系人/关系', '姓名及电话', '紧急联系人电话'])).toEqual([null, null, '13700137000']);
    expect(filled(en, 'Employment', ['Employer', 'Supervisor and Phone'])).toEqual(['ByteDance', null]);
  });
  it('gives the place in the class with the size of it, and no date of one paper as another\'s', () => {
    expect(rows(zh, '教育经历', ['毕业院校', '排名/总人数'], 2)[0]).toEqual(['浙江大学', '5/120']);
    expect(filled(zh, '计算机等级', ['等级', '取得时间'])[1]).toBe(null);
  });
});

describe('papers and schools beside others of their kind', () => {
  it('writes no computer paper under 英语水平, no home state on a licence, and no degree after a nursing school', () => {
    const zh = sample('sample-zh', (r) => { r.certificates = [{ ...r.certificates[0]!, name: '全国计算机等级考试二级' }]; });
    expect(filled(zh, '英语水平', ['证书', '分数'])[0]).not.toBe('全国计算机等级考试二级');
    const en = sample('sample-en');
    expect(rows(en, 'Licensure', ['License type', 'State', 'Number'], 1)[0]).toEqual([null, null, null]);
    expect(filled(en, 'Education', ['College name', 'Degree earned', 'Nursing school name', 'Degree earned'])).toEqual(['The Australian National University', 'Master', null, null]);
  });
  it('answers no "When did you leave?" with why', () => {
    expect(filled(sample('sample-en', (r) => { r.work.forEach((w) => { w.reasonForLeaving = 'Contract ended'; }); }), 'Your work', ['Who did you work for before that?', 'When did you leave?'])[1]).not.toBe('Contract ended');
  });
});

describe('parts with a letter or a number before their name', () => {
  const en = sample('sample-en');
  const zh = sample('sample-zh');
  it('gives no university under "Section F - secondary education", in any row', () => {
    expect(rows(en, 'Section F - secondary education', ['School', 'Qualification', 'Subject'], 3).slice(0, 3).flat().every((v) => !v)).toBe(true);
  });
  it('takes no referee for "Position title", no own school for the vacancy\'s, and no own age for "Age range"', () => {
    expect(filled(en, 'Position details', ['Position title', 'Position number', 'Closing date'])).toEqual([null, null, null]);
    expect(filled(en, 'Section A', ['Post applied for', 'School', 'Closing date'])[1]).toBe(null);
    expect(rows(en, 'Section D - previous posts', ['School/employer', 'Post held', 'Age range'], 2)[0]![2]).toBe(null);
  });
  it('gives no home district as 授课区域, and no full-time schooling as 在职教育', () => {
    expect(filled(sample('sample-zh', (r) => { r.contact.address.district = '南山区'; }), '老师信息', ['姓名', '性别', '授课区域'])[2]).toBe(null);
    expect(filled(zh, '本人情况', ['姓名', '在职教育学历', '在职教育毕业院校及专业']).slice(1)).toEqual([null, null]);
  });
  it('gives no number of another country as the "NZ phone"', () => {
    expect(filled(en, 'About you', ['NZ phone'])).toEqual([null]);
    expect(filled(en, 'About you', ['Australian mobile number'])).toEqual(['0412345678']);
    expect(filled(en, 'About you', ['Phone number'])).toEqual(['0412345678']);
  });
});

describe('one job after another, and people in a table', () => {
  const en = sample('sample-en');
  const zh = sample('sample-zh');
  it('takes the boxes after "Previous employer" for the job before', () => {
    expect(filled(en, 'Employment', ['Current employer', 'Commenced', 'Previous employer', 'Dates'])).toEqual(['ByteDance', '2025-11', 'Tencent', '2023-06 - 2023-09']);
  });
  it('gives the applicant\'s mail and telephone to nobody in a table', () => {
    expect(rows(zh, '推荐专家', ['姓名', '电话', '电子邮件'], 2).slice(0, 2).flat().every((v) => !v)).toBe(true);
    // The referee who works at ByteDance has a number there; nobody gets the applicant's.
    expect(rows(en, 'Last two jobs', ['Company', 'Contact number'], 2).map((r) => r[1]).slice(0, 2)).toEqual(['+61 7 5550 0102', null]);
  });
  it('gives the second referee to "Second referee"', () => {
    expect(filled(en, 'References', ['Academic referee name', 'Second referee name'])).toEqual(['Dr Emily Carter', 'Michael Brown']);
  });
  it('takes no own degree for the one applied for, or for one in another subject', () => {
    expect(filled(zh, '申请信息', ['申请学院', '申请专业'])).toEqual([null, null]);
    expect(filled(en, 'Course', ['Course title', 'Start date'])).toEqual([null, null]);
    expect(filled(en, 'Law degree', ['University', 'Expected completion'])).toEqual([null, null]);
  });
});

describe('labels with a letter, a number or a second language', () => {
  const en = sample('sample-en');
  const zh = sample('sample-zh');
  it('gives a mobile to Phone (M) and not to Phone (H)', () => {
    expect(filled(en, 'Applicant', ['Name', 'Phone (H)', 'Phone (M)']).slice(1)).toEqual([null, '0412345678']);
  });
  it('writes one job in each of 工作经历一 and 工作经历二', () => {
    const [one, two] = filled(zh, '求职表', ['工作经历一', '工作经历二']);
    expect(one).toMatch(/^2023\.06.*腾讯[^\n]*$/);
    expect(two).toMatch(/^2025\.11.*字节跳动[^\n]*$/);
  });
  it('gives no company of a project as an actor\'s 所属公司', () => {
    const r = sample('sample-zh', (x) => { x.projects.forEach((p) => { p.company = '示例公司'; }); });
    expect(filled(r, '演员资料', ['真实姓名', '所属公司'])[1]).not.toBe('示例公司');
  });
  it('reads 最高学历学校 beside 第一学历学校', () => {
    expect(filled(zh, '主要教育经历', ['第一学历学校', '第一学历专业', '最高学历学校', '最高学历专业'])).toEqual(['浙江大学', '计算机科学与技术', '澳大利亚国立大学', '计算机科学']);
  });
  it('reads 出生日期 Date of Birth', () => {
    expect(filled(zh, '个人信息', ['中文姓名 Chinese Name', '出生日期 Date of Birth'])[1]).toBe('2002-03-15');
  });
});

describe('what is wanted, and marks of one test', () => {
  const zh = sample('sample-zh');
  const en = sample('sample-en');
  it('gives nothing of the own schooling under 申请意向', () => {
    expect(filled(zh, '申请意向', ['意向国家', '意向院校', '意向专业', '入学时间'])).toEqual([null, null, null, null]);
  });
  it('writes no word where a mark is asked for', () => {
    expect(filled(zh, '语言成绩', ['考试类型', '总分', '听力', '阅读', '写作', '口语']).slice(2)).toEqual([null, null, null, null]);
  });
  it('gives no referee as the one "Teacher details" asks about', () => {
    expect(filled(en, 'Teacher details', ['Name', 'Phone', 'Email']).filter((v) => /Carter|carter|5550/.test(v ?? ''))).toEqual([]);
  });
});

describe('school years, marks and states that are of something else', () => {
  const en = sample('sample-en');
  const zh = sample('sample-zh');
  it('gives no university after "Highest school level completed"', () => {
    expect(filled(en, 'Schooling', ['Highest school level completed', 'Year completed', 'Name of school'])).toEqual([null, null, null]);
  });
  it('gives no English mark for another test', () => {
    expect(filled(zh, '考试成绩', ['英语六级成绩', '执业医师考试成绩'])).toEqual(['580', null]);
  });
  it('gives no home state as the state of a licence, and no own subject as a teacher\'s', () => {
    expect(filled(en, 'Quick apply', ['First name', 'RSA state', 'State issued'])).toEqual(['Zhiyuan', null, null]);
    expect(filled(en, 'Teacher reference', ['Name', 'Subject taught'])[1]).toBe(null);
  });
  it('takes no industry wished for as the employer\'s', () => {
    const r = sample('sample-zh', (x) => { x.jobIntention.industry = '示例行业'; });
    expect(filled(r, '任职信息', ['公司全称', '行业'])[1]).not.toBe('示例行业');
  });
  it('gives a grown-up\'s birth date to no box for those under 18', () => {
    expect(filled(en, 'Volunteer application', ['Name', 'Date of birth (if under 18)'])[1]).toBe(null);
    expect(filled(en, 'Volunteer application', ['Name', 'Date of birth'])[1]).toBe('2002-03-15');
  });
  it('gives University education the first degree where Postgraduate education is asked for too', () => {
    expect(filledParts(en, [['University education', ['University', 'Course']], ['Postgraduate education', ['Institution', 'Course']]])).toEqual(['Zhejiang University', 'Computer Science and Technology', 'The Australian National University', 'Master of Computer Science']);
  });
  it('takes 主要语言 under 技术栈 for no English, and a code or a title in a table for nobody\'s', () => {
    expect(filled(zh, '技术栈', ['主要语言', '框架'])).toEqual([null, null]);
    expect(filled(en, 'TAE qualification', ['Qualification code'])).toEqual([null]);
    expect(rows(en, 'Vocational qualifications', ['Code', 'Title'], 2).slice(0, 2).map((r) => r[1])).toEqual([null, null]);
  });
  it('fills nothing of the last job into gaps, or into boxes about the job applied for', () => {
    expect(rows(en, 'Gaps in employment', ['From', 'To', 'Reason'], 2).slice(0, 2).flat().every((v) => !v)).toBe(true);
    expect(filled(sample('sample-en', (r) => { r.work.forEach((w) => { w.department = 'Data'; }); }), 'Employment status', ['Are you currently employed by Council? :: Yes;No', 'Department', 'Employee ID']).slice(1)).toEqual([null, null]);
    expect(filled(sample('sample-en', (r) => { r.work.forEach((w) => { w.reportsTo = 'Kim'; }); }), 'Job', ['Job title', 'Posting number', "Supervisor's name"])).toEqual([null, null, null]);
    expect(filled(sample('sample-zh', (r) => { r.education.forEach((e) => { e.department = '示例学院'; }); }), '招聘意向', ['应聘学院'])).toEqual([null]);
  });
  it('takes "Post title" for no Mr, "Post reference" for no referee, and half of "Visa type and expiry" for no answer', () => {
    expect(filled(en, 'Post', ['Post title', 'Post reference'])).toEqual([null, null]);
    expect(filled(en, 'Eligibility', ['Visa type and expiry'])).toEqual([null]);
  });
  it('gives one paper\'s number to no other, one student number to no two schools, and no first degree twice', () => {
    const r = sample('sample-zh', (x) => { x.certificates.forEach((c) => { c.number = '000111'; }); x.questions.studentNumber = '20260001'; });
    expect(filled(r, '登记', ['姓名', '保育员证书编号'])[1]).toBe(null);
    expect(filled(r, '职业资格', ['证书名称', '资格证书编号'])[1]).toBe('000111');
    expect(filledParts(r, [['本科阶段', ['学校', '学号']], ['硕士阶段', ['学校', '学号']]])).toEqual(['浙江大学', null, '澳大利亚国立大学', null]);
    expect(filled(en, 'Qualifications', ['Qualification', 'Second qualification'])).toEqual(['Master', null]);
    expect(rows(zh, '翻译经历', ['项目', '语言对', '字数'], 2)[0]![0]).toBe(null);
  });
  it('takes Title, City and State beside a company or a school for theirs, on a form in steps', () => {
    const said = filledParts(en, [['Step 1', ['Legal First Name', 'Legal Last Name', 'City', 'State']], ['Step 2', ['Company name', 'Title', 'City', 'State']], ['Step 3', ['School name', 'City', 'State']]]);
    expect(said.slice(0, 4)).toEqual(['Zhiyuan', 'Lin', 'Canberra', 'ACT']);
    expect(said.slice(4)).not.toContain('Mr');
    expect(said.slice(4)).not.toContain('ACT');
  });
  it('names no scholarship as a contest, no address in China as 澳洲住址, and no referee as a vacancy\'s Reference', () => {
    expect(filled(zh, '竞赛', ['竞赛名称', '获奖时间'])).toEqual([null, null]);
    expect(filled(sample('sample-zh', (r) => { r.awards[0]!.name = '全国大学生数学建模竞赛'; }), '竞赛', ['竞赛名称'])).toEqual(['全国大学生数学建模竞赛']);
    expect(filled(zh, '获奖情况', ['奖项名称'])).toEqual(['国家奖学金']);
    const home = sample('sample-zh', (r) => { r.contact.address = { ...r.contact.address, country: '中国', city: '杭州市', street: '示例路 1 号' }; });
    expect(filled(home, '申请人', ['姓名', '澳洲住址'])[1]).toBe(null);
    expect(filled(home, '申请人', ['姓名', '现住址'])[1]).toMatch(/示例路/);
    expect(filled(en, 'Vacancy', ['Vacancy title', 'Reference'])).toEqual([null, null]);
  });
  it('gives nothing of the applicant\'s to the others in a team', () => {
    const said = filledParts(zh, [['队长信息', ['姓名', '学校', '手机']], ['队员一', ['姓名', '学校', '手机']], ['队员二', ['姓名', '学校', '手机']]]);
    expect(said[1]).toBe('澳大利亚国立大学');
    expect(said.slice(3).every((v) => !v)).toBe(true);
  });
  it('takes no manager at work for the supervisor of a proposed study, and no computer paper for a prize', () => {
    const r = sample('sample-en', (x) => { x.work.forEach((w) => { w.reportsTo = 'Kim'; }); });
    expect(filled(r, 'Proposed study', ['Project title', 'Supervisor', 'Start date'])).toEqual([null, null, null]);
    expect(filled(r, 'Employment', ['Employer', 'Supervisor'])).toEqual(['ByteDance', 'Kim']);
    expect(rows(zh, '获奖证书', ['时间', '名称', '颁发部门'], 1)[0]!.slice(0, 2)).toEqual(['2022-10', '国家奖学金']);
  });
  it('takes "Position wanted" for the wish, "Employment form" for no list of jobs, and A levels for no degree', () => {
    const said = filled(en, 'EMPLOYMENT FORM', ['Name', 'Address', 'Phone', 'Email', 'Position wanted', 'Start date']);
    expect(said[2]).toBe('0412345678');
    expect(said.slice(4)).toEqual(['Graduate Software Engineer', null]);
    expect(rows(en, 'A levels or equivalent', ['Subject', 'Grade', 'Date'], 2).slice(0, 2).flat().every((v) => !v)).toBe(true);
    expect(filled(sample('sample-zh', (r) => { r.education.forEach((e) => { e.courses = '数据结构'; }); }), '教练应聘', ['姓名', '擅长课程'])[1]).toBe(null);
  });
  it('gives no own age as the "Age group" of a team', () => {
    expect(filled(en, 'Coach registration', ['First name', 'Team coaching', 'Age group'])).toEqual(['Zhiyuan', null, null]);
  });
  it('knows the job wished for from the job held, and a number or a mark by what it is of', () => {
    expect(filled(en, 'Employment Desired', ['Position'])[0]).not.toBe('Data Analyst Intern');
    expect(filled(en, 'Most recent role', ['Venue or employer', 'Your title'])[1]).not.toBe('Mr');
    const r = sample('sample-zh', (x) => { x.certificates.forEach((c) => { c.number = '000111'; }); x.education.forEach((e) => { e.gpaScale = '4.0'; }); });
    expect(filled(r, '考生信息', ['考生姓名', '考生编号', '初试总分']).slice(1)).toEqual([null, null]);
    expect(filled(sample('sample-en', (x) => { x.education.forEach((e) => { e.honors = 'Dean'; }); }), 'Tertiary studies', ['University', 'Distinction average'])[1]).toBe(null);
  });
  it('takes 专业 after 本科学校 for the first degree\'s, among the applicant\'s own details too', () => {
    expect(filled(zh, '申请人信息', ['姓名', '性别', '本科学校', '专业'])).toEqual(['林知远', '男', '浙江大学', '计算机科学与技术']);
  });
  it('gives 院系及专业 no school, a trade no degree, and an employer in a row no referee of the applicant\'s', () => {
    const r = sample('sample-zh', (x) => { x.education.forEach((e) => { e.department = '示例学院'; }); });
    expect(filled(r, '教育背景', ['学校', '院系及专业'])).toEqual(['澳大利亚国立大学', '示例学院 计算机科学']);
    expect(filled(zh, '教育背景', ['学校', '院系及专业'])).toEqual(['澳大利亚国立大学', null]);
    expect(filled(en, 'Trade', ['Trade certificate number', 'Year completed'])).toEqual([null, null]);
    expect(rows(en, 'Last three employers', ['Company', 'Referee', 'Referee phone'], 2)[0]!.slice(1)).toEqual([null, null]);
  });
  it('gives no maiden name as "Previous service name", and reads a job under "Work"', () => {
    const r = sample('sample-en', (x) => { x.questions.formerName = 'Wang'; });
    expect(filled(r, 'Your experience', ['Current position', 'Previous service name'])[1]).toBe(null);
    expect(filled(r, 'About you', ['First name', 'Previous surname'])[1]).toBe('Wang');
    expect(filled(r, 'Work', ['Employer name', 'Job title', 'Start date'])).toEqual(['ByteDance', 'Data Analyst Intern', '2025-11']);
  });
  it('takes a table of subjects and grades for no degrees', () => {
    expect(rows(en, 'School', ['Subject', 'Predicted grade', 'Actual grade'], 2).slice(0, 2).flat().every((v) => !v)).toBe(true);
    expect(rows(en, 'Education', ['Institution', 'Subject', 'Grade'], 2)[0]!.slice(0, 2)).toEqual(['The Australian National University', 'Master of Computer Science']);
  });
  it('dates no certificate a form names by the end of a degree', () => {
    expect(filled(en, 'Qualifications', ['Cert IV in Veterinary Nursing :: Completed;In progress;No', 'Completion date'])[1]).toBe(null);
  });
  it('gives no old job on a form for a new one, no job\'s reason for leaving a home, and no half of two facts', () => {
    expect(filled(zh, '员工信息', ['姓名', '工号', '部门', '岗位', '入职日期', '手机号', '个人邮箱', '学历', '上家单位']).slice(0, 5)).toEqual(['林知远', null, null, null, null]);
    const r = sample('sample-en', (x) => { x.work.forEach((w) => { w.reasonForLeaving = 'End of contract'; }); });
    expect(filled(r, 'Rental application', ['Full name', 'Current rent', 'Landlord or agent name', 'Landlord or agent phone', 'Reason for leaving'])[4]).toBe(null);
    expect(filled(r, 'Employment', ['Employer', 'Position', 'Reason for leaving'])[2]).toBe('End of contract');
    expect(filled(zh, '家教老师登记', ['姓名', '就读学校', '年级专业']).slice(1)).toEqual(['澳大利亚国立大学', null]);
    expect(filled(zh, '考生信息', ['姓名', '生源省份'])[1]).toBe('浙江省');
    expect(filled(zh, '考生信息', ['姓名', '生源地'])[1]).toBe('浙江省杭州市西湖区');
    expect(filled(en, 'Applicant', ['Surname', 'Given name(s)', 'Purpose of check', 'Position title', 'Organisation requesting']).slice(2)).toEqual([null, null, null]);
  });
  it('never gives the applicant as their own referee, however the title says which one', () => {
    const own = /Zhiyuan|zhiyuan|0412345678|Data Analyst/;
    for (const title of ['Referee 1 (current employer)', 'First reference - current or most recent employer', 'Current employer reference', 'Referee 2 (previous employer)', 'Employer references', 'Referee (previous supervisor)']) {
      expect(filled(en, title, ['Name', 'Position', 'Relationship', 'Phone', 'Email']).join(' '), title).not.toMatch(own);
    }
    // A landlord is none of them either.
    expect(filled(en, 'Previous accommodation reference', ['Name', 'Organisation', 'Phone'])).toEqual([null, null, null]);
    expect(filled(en, 'References (please give two)', ['Name', 'Email'])).toEqual(['Dr Emily Carter', 'emily.carter@example.com']);
  });

  it('gives no degree as the highest qualification in childcare, and no old post on a form for the one signed', () => {
    expect(filled(en, 'Qualifications', ['Highest childcare qualification', 'Date achieved'])[0]).toBe(null);
    expect(filled(en, 'Qualifications', ['Highest level of education'])[0]).toBe('Master');
    expect(filled(zh, '毕业生就业信息登记', ['姓名', '专业', '就业单位名称', '岗位名称', '签约时间', '月薪']).slice(2)).toEqual([null, null, null, null]);
  });
  it('gives the class of a driver licence to no security licence', () => {
    const r = sample('sample-en', (x) => { x.questions.licenceClass = 'C'; });
    expect(filled(r, 'Licences', ['Security licence number', 'Licence class', 'Driver licence class']).slice(1)).toEqual([null, 'C']);
  });
  it('puts the applicant in no row of a list of people that has no title', () => {
    for (const heads of [['关系', '姓名', '出生年月', '工作单位'], ['姓名', '出生年月', '电话']]) {
      const got = rows(zh, '应聘人员登记表', heads, 3).slice(0, 3).flat();
      expect(got).not.toContain('林知远');
      expect(got).not.toContain('2002-03-15');
      expect(got).not.toContain('13800138000');
    }
  });
  it('reads 由高至低 as the order, "School experience" as no schooling, and 证明人/电话 as two facts', () => {
    expect(rows(zh, '教育程度（由高至低）', ['学校', '专业'], 2).slice(0, 2).map((r) => r[0])).toEqual(['澳大利亚国立大学', '浙江大学']);
    expect(rows(en, 'School experience', ['School', 'Age range', 'Days'], 2).slice(0, 2).flat().every((v) => !v)).toBe(true);
    const r = sample('sample-zh', (x) => { x.work.forEach((w) => { w.referencePhone = '13911112222'; }); });
    expect(filled(r, '工作履历', ['公司名称', '职位', '证明人/电话'])[2]).toBe(null);
    expect(filled(r, '工作履历', ['公司名称', '职位', '证明人电话'])[2]).toBe('13911112222');
  });
  it('writes a month alone as "Start month", and no other job as the "Most recent support role"', () => {
    expect(filled(en, 'Work experience', ['Job title', 'Company', 'Start month', 'Start year'])).toEqual(['Data Analyst Intern', 'ByteDance', '11', '2025']);
    expect(filled(en, 'Experience', ['Most recent support role', 'Organisation'])[0]).toBe(null);
    expect(filled(en, 'Experience', ['Most recent job title', 'Most recent employer'])).toEqual(['Data Analyst Intern', 'ByteDance']);
    expect(filled(en, 'Experience', ['Current role', 'Current employer'])[0]).toBe('Data Analyst Intern');
  });
  it('dates no school level by a degree, and takes the class of a licence for no year', () => {
    expect(filled(en, 'Schooling', ['Highest completed school level', 'Year completed'])[1]).toBe(null);
    expect(filled(en, 'Licence', ['Licence number', 'State of issue', 'Class', 'Expiry']).every((v) => !v)).toBe(true);
  });
  it('gives no job of its own choosing after "Have you worked in retail before?"', () => {
    const after = (r: typeof en, q: string, labels: string[]) => filled(r, r === zh ? '工作情况' : 'Work', [q, ...labels]).slice(1);
    expect(after(en, 'Have you worked in retail before?', ['Store', 'Role', 'Dates'])).toEqual([null, null, null]);
    expect(after(en, 'Have you ever worked for us?', ['Position', 'Dates'])).toEqual([null, null]);
    expect(after(zh, '是否曾在本公司工作', ['部门', '职位', '起止时间'])).toEqual([null, null, null]);
    expect(after(zh, '是否有幼儿园工作经验', ['工作年限', '离开原因', '时长'])).toEqual([null, null, null]);
    expect(after(en, 'Previous farm work?', ['Farm name', 'Dates'])).toEqual([null, null]);
    // The question about any work at all is no such question, and the next job named ends it.
    expect(after(en, 'Do you have any work experience?', ['Company', 'Position'])).toEqual(['ByteDance', 'Data Analyst Intern']);
    expect(after(zh, '是否有工作经验', ['公司名称', '职位'])).toEqual(['字节跳动', '数据分析实习生']);
    expect(after(en, 'Have you worked in retail before?', ['Role', 'Current employer', 'Position'])).toEqual([null, 'ByteDance', 'Data Analyst Intern']);
  });
  it('numbers no certificate it cannot name, and puts no home where the job is', () => {
    const r = sample('sample-zh', (x) => { x.certificates.forEach((c) => { c.number = 'ZS0001'; }); });
    expect(filled(r, '个人资料', ['姓名', '保育员证', '证书编号', '发证日期']).slice(1)).toEqual([null, null, null]);
    expect(filled(en, 'Position', ['Position applied for', 'Location'])[1]).toBe(null);
    expect(filled(en, 'Contact details', ['Email', 'Location'])[1]).toBe('Canberra, ACT');
  });
  it('ends no job on the day of a degree, and takes recommenders for referees', () => {
    expect(filled(en, 'Work experience', ['Employer', 'Job title', 'When did you start?', 'When did you finish?'])).toEqual(['ByteDance', 'Data Analyst Intern', '2025-11', null]);
    expect(filled(en, 'School details', ['School attended', 'Year level completed', 'Year of completion'])).toEqual([null, null, null]);
    expect(rows(en, 'Recommenders', ['Name', 'Title', 'Institution', 'Email'], 1)[0]).toEqual(['Dr Emily Carter', 'Senior Lecturer', 'The Australian National University', 'emily.carter@example.com']);
  });
  it('takes no school applied to for a job, no school address for a home, and no rank in a service for a class rank', () => {
    expect(filled(zh, '申请信息', ['申请学校（第一志愿）', '申请专业', '申请学校（第二志愿）'])).toEqual([null, null, null]);
    expect(filled(zh, '求职意向', ['第一志愿', '期望城市'])[0]).toBe('后端开发工程师');
    expect(filled(en, 'Applicant', ['Home address', 'School address'])).toEqual(['1 Example St, Canberra, ACT 2600, Australia', null]);
    expect(filled(en, 'Year 12', ['School', 'Year completed', 'ATAR'])).toEqual([null, null, null]);
    const r = sample('sample-en', (x) => { x.education.forEach((e) => { e.ranking = '5/120'; }); });
    expect(filled(r, 'Previous service', ['Brigade', 'Rank', 'Years of service'])).toEqual([null, null, null]);
  });
  it("gives no adviser the applicant's phone, no contractor an employer's name, and no mixed table a date alone", () => {
    expect(filled(zh, '顾问信息', ['顾问姓名', '顾问电话', '顾问邮箱'])).toEqual([null, null, null]);
    expect(filled(en, 'Contractor', ['Legal name', 'Business name', 'Email'])[1]).toBe(null);
    expect(rows(en, 'Client references', ['Client name', 'Contact', 'Email'], 1)[0]).toEqual([null, null, null]);
    expect(rows(zh, '学习及工作经历', ['开始时间', '结束时间', '学校/单位', '专业/科室'], 2)[0]).toEqual([null, null, null, null]);
    expect(rows(en, 'Employment record', ['School/Company', 'Position'], 1)[0]).toEqual(['ByteDance', 'Data Analyst Intern']);
  });

  it.each(['顾问姓名', '教练电话', '店长手机', '客户姓名', '医生电话', '房东电话', '人事电话', '部门主管邮箱', '所属门店店长联系方式', '您的职业顾问微信', '户主姓名', '门店地址', '宿舍地址'])('leaves %s alone', (label) => {
    expect(filled(zh, '其他信息', [label])).toEqual([null]);
    expect(filled(zh, '个人信息', [label])).toEqual([null]);
  });

  it('reads "Expiry date", "Status" and "Code" as a visa\'s or a postcode only beside a box that says so', () => {
    for (const label of ['Expiry date', 'Status', 'Category', 'Code', 'Current industry']) expect(filled(en, 'Other information', [label])).toEqual([null]);
    expect(filled(en, 'Other information', ['Licence number', 'Expiry date'])).toEqual([null, null]);
    expect(filled(en, 'Other information', ['Visa type', 'Expiry date'])[1]).toBe('2028-08-31');
    expect(filled(en, 'Work rights', ['Expiry date'])).toEqual(['2028-08-31']);
  });

  it.each([
    ['教育经历', '交换学校'], ['教育经历', '交换国家'], ['教育经历', '辅修学校'], ['工作经历', '社保起始时间'], ['个人信息', '职业'], ['个人信息', '农历生日'], ['个人信息', '入职时间'],
    ['家庭情况', '子女姓名'], ['家庭情况', '姐姐姓名'], ['家庭情况', '祖父姓名'], ['获奖情况', '处分时间'], ['证书', '职称证书'], ['语言能力', '粤语水平'],
    ['求职意向', '第二城市'], ['求职意向', '实习开始时间'], ['紧急联系人', '第二联系人姓名'], ['紧急联系人', '备用电话'],
  ])('%s: leaves %s alone', (title, label) => expect(filled(zh, title, [label])).toEqual([null]));

  it.each([
    ['Education', 'Exchange university'], ['Education', 'Scholarship amount'], ['Education', 'Minor GPA'], ['Education', 'Dissertation supervisor'], ['Education', 'Website'],
    ['Employment', 'Employer ABN'], ['Personal details', 'Class'], ['Personal details', 'End date'], ['Awards', 'Location'], ['References', 'Reference letter'],
  ])('%s: leaves "%s" alone', (title, label) => {
    const r = sample('sample-en', (x) => {
      x.education.forEach((e) => Object.assign(e, { minor: 'Statistics', thesis: 'On queues', honors: 'Dean list' }));
      x.contact.website = 'https://example.com';
    });
    expect(filled(r, title, [label])).toEqual([null]);
  });

  it('reads 工作经历（含本公司）, 单位及部门 and 应聘岗位 for what they are, and no internship applied for as one done', () => {
    expect(rows(zh, '工作经历（含本公司）', ['起止时间', '单位及部门', '岗位'], 2)[0]).toEqual(['2023.06-2023.09', '腾讯 后台开发部', '后端开发实习生']);
    expect(filled(zh, '应聘岗位', ['岗位名称', '岗位代码'])).toEqual(['后端开发工程师', null]);
    expect(filled(zh, '工作经历', ['公司名称', '岗位名称'])).toEqual(['字节跳动', '数据分析实习生']);
    expect(filled(zh, '基本资料', ['手机（含国家代码）'])).not.toEqual(['+86']);
    expect(filled(en, 'Internship', ['Department of interest (1st choice)', 'Start date', 'End date'])).toEqual([null, null, null]);
    expect(filled(en, 'Internship', ['Company', 'Role', 'Start date'])).toEqual(['ByteDance', 'Data Analyst Intern', '2025-11']);
  });

  it('gives no average for 英语成绩, no job for the "Title" before a name, and nothing for "Other" schooling', () => {
    const r = sample('sample-zh', (x) => { x.education.forEach((e) => { e.gpa = '3.8'; }); });
    expect(filled(r, '学历信息', ['院校名称', '英语成绩'])[1]).not.toBe('3.8');
    expect(filled(en, 'Referee 1', ['Title', 'Name', 'Institution'])).toEqual([null, 'Dr Emily Carter', 'The Australian National University']);
    expect(filled(en, 'Referee 1', ['Name', 'Title', 'Organisation'])[1]).toBe('Senior Lecturer');
    expect(filled(en, 'Education', ['High school', 'From', 'College', 'Degree', 'Other', 'From', 'Degree'])).toEqual([null, null, 'The Australian National University', 'Master', null, null, null]);
  });

  it('keeps a mother out of 紧急联系人（父母除外）, and the applicant out of "HR contact email"', () => {
    expect(filled(zh, '紧急联系人（父母除外）', ['姓名', '与学生关系', '手机'])).toEqual([null, null, null]);
    expect(filled(zh, '紧急联系人', ['姓名'])).toEqual(['王丽']);
    for (const label of ['HR contact email', 'Landlord phone', 'Line manager email', "Doctor's name", 'School coordinator phone']) expect(filled(en, 'Other information', [label])).toEqual([null]);
    expect(filled(zh, '学生资料', ['目前就读学校', '家庭语言', '申请年级', '入学时间']).slice(1)).toEqual([null, null, null]);
  });

  it('leaves a childcare qualification, the families worked for and the title of a report blank', () => {
    expect(filled(en, 'Childcare background', ['Highest childcare qualification', 'Institution', 'Date completed'])).toEqual([null, null, null]);
    expect(filled(en, 'Education', ['Highest academic qualification', 'Institution'])).toEqual(['Master', 'The Australian National University']);
    expect(filled(en, 'Previous families', ['Family name', 'Start date', 'Reason for leaving', 'Reference phone'])).toEqual([null, null, null, null]);
    expect(filled(zh, '研究作品', ['报告标题', '行业', '发布日期'])[0]).toBe(null);
    expect(filled(en, 'Subjects', ['Main subject', 'Second subject'])).toEqual([null, null]);
  });

  it.each(['房东信息', '供应商', '单位意见', '见证人', '法定代表人', '院系审核', '学生家长', '导师信息', '以下由公司填写'])("%s: never the applicant's own", (title) => {
    expect(filled(zh, title, ['姓名', '性别', '电话', '邮箱', '地址', '学校', '开始时间']).every((v) => v === null)).toBe(true);
  });

  it.each(['Landlord', 'GP details', 'Witness', 'Host organisation', 'Office use only', "Principal's statement", 'Team member 2', 'To be completed by the employer', 'Superannuation'])("%s: never the applicant's own", (title) => {
    expect(filled(en, title, ['Name', 'First name', 'Surname', 'Title', 'Phone', 'Email', 'Address', 'Postcode', 'Start date']).every((v) => v === null)).toBe(true);
  });

  it('keeps filling the parts that are the applicant or their employer', () => {
    for (const title of ['报名信息', '登记表', '候选人', '收货信息', '考试信息']) expect(filled(zh, title, ['姓名', '出生日期', '电话'])).toEqual(['林知远', '2002-03-15', '13800138000']);
    for (const title of ['Applicant', 'Candidate', 'To be completed by the applicant', 'Delivery']) expect(filled(en, title, ['First name', 'Email'])).toEqual(['Zhiyuan', 'zhiyuan.lin@example.com']);
    expect(filled(zh, '公司信息', ['公司名称', '职位'])).toEqual(['字节跳动', '数据分析实习生']);
  });

  it('takes a later part with a name of its own for someone else, whatever it is called', () => {
    const after = (title: string, labels: string[]) => filledParts(en, [['Applicant', ['Name', 'Email', 'Phone']], [title, labels]]).slice(3);
    for (const title of ['Co-investigator', 'Institutional official', 'Education provider', 'Liaison', 'Project partner']) expect(after(title, ['Name', 'Title', 'Email', 'Phone'])).toEqual([null, null, null, null]);
    expect(after('Contact details', ['Address', 'Postcode'])).toEqual(['1 Example St, Canberra, ACT 2600, Australia', '2600']);
    expect(filledParts(zh, [['个人信息', ['姓名', '电话']], ['学校联系人', ['姓名', '电话']], ['紧急联系人', ['姓名', '电话']]])).toEqual(['林知远', '13800138000', null, null, '王丽', '13700137000']);
  });

  it('gives one contact once, a spare person no phone, and QQ邮箱 only an address there', () => {
    const r = sample('sample-en', (x) => { x.emergencyContact = { ...x.emergencyContact, name: 'Ann Lin', phone: '0400000000' }; });
    expect(filledParts(r, [['Emergency contact 1', ['Name', 'Phone']], ['Emergency contact 2', ['Name', 'Phone']]])).toEqual(['Ann Lin', '0400000000', null, null]);
    const alt = sample('sample-zh', (x) => { x.contact.altPhone = '13812345678'; });
    expect(filled(alt, '个人信息', ['姓名', '备用联系人', '备用联系电话']).slice(1)).toEqual([null, null]);
    expect(filled(alt, '个人信息', ['姓名', '备用联系电话'])[1]).toBe('13812345678');
    expect(filled(zh, '个人信息', ['QQ邮箱'])).toEqual([null]);
    expect(filled(sample('sample-zh', (x) => { x.contact.email = '12345@qq.com'; }), '个人信息', ['QQ邮箱'])).toEqual(['12345@qq.com']);
  });

  it('gives no job for a relative at the bank or for leaving a home, and the leader of a team is the applicant', () => {
    const left = sample('sample-en', (x) => { x.work.forEach((w) => { w.reasonForLeaving = 'End of contract'; }); });
    expect(filled(zh, '近亲属在行工作情况', ['姓名', '关系', '所在部门'])[2]).toBe(null);
    expect(filled(left, 'Applicant', ['Full name', 'Current address', 'Length of time at address', 'Reason for leaving'])[3]).toBe(null);
    expect(filled(left, 'Employment', ['Employer', 'Reason for leaving'])[1]).toBe('End of contract');
    expect(filled(zh, '负责人信息', ['姓名', '性别', '学校', '专业', '手机'])).toEqual(['林知远', '男', '澳大利亚国立大学', '计算机科学', '13800138000']);
  });

  it('puts the first degree under "Entry-level degree" and the trade wanted in no box for the one now', () => {
    expect(filled(en, 'Education', ['Entry-level degree', 'University', 'Year of graduation', 'Postgraduate qualification', 'University'])).toEqual([null, 'Zhejiang University', '2024', 'Master', 'The Australian National University']);
    const r = sample('sample-zh', (x) => { x.jobIntention.industry = '互联网'; });
    expect(filled(r, '个人信息', ['姓名', '现从事行业'])[1]).toBe(null);
    expect(filled(r, '求职意向', ['期望行业'])).toEqual(['互联网']);
  });

  it('dates no certificate in another subject, and gives no manager of now to the next job', () => {
    const r = sample('sample-en', (x) => { x.work.forEach((w) => { w.reportsTo = 'Kim'; }); });
    expect(filled(zh, '专业背景', ['心理学相关证书', '证书取得时间'])).toEqual([null, null]);
    expect(rows(zh, '证书', ['证书名称', '取得时间'], 1)[0]![1]).toBe('2021-09');
    expect(filled(r, 'Job assignment', ['Client company', 'Job title', 'Start date', 'Supervisor'])).toEqual([null, null, null, null]);
  });

  it('reads 应聘城市 as the city wanted, and no referee of the list into one job', () => {
    expect(filled(zh, '其他信息', ['应聘城市', '应聘区域'])).toEqual(['深圳', null]);
    expect(filled(en, 'Work history', ['Employer', 'Referee at this employer', 'Referee phone']).slice(1)).toEqual([null, null]);
  });

  it('keeps one schooling together under "Previous study", and the last job out of "Employment in health"', () => {
    expect(filledParts(en, [['Your course', ['University or college', 'Course title']], ['Previous study', ['Highest qualification', 'Institution', 'Year completed']]]).slice(2)).toEqual(['Bachelor', 'Zhejiang University', '2024']);
    expect(filled(en, 'Previous study', ['Highest qualification', 'Institution'])).toEqual(['Master', 'The Australian National University']);
    expect(filled(en, 'Employment in health', ['Employer', 'Position', 'From'])).toEqual([null, null, null]);
    expect(filled(en, 'Employment in the last 5 years', ['Employer', 'Position'])).toEqual(['ByteDance', 'Data Analyst Intern']);
  });

  it('fills the job before in a part of its own', () => {
    expect(filledParts(en, [['Current employment', ['Employer', 'Job title', 'Start date']], ['Previous employment', ['Employer', 'Job title', 'Start date', 'End date']]])).toEqual([
      'ByteDance', 'Data Analyst Intern', '2025-11', 'Tencent', 'Backend Developer Intern', '2023-06', '2023-09',
    ]);
    expect(filledParts(zh, [['现工作情况', ['单位名称', '职务', '开始时间']], ['以往工作经历', ['单位名称', '职务', '开始时间', '结束时间']]])).toEqual([
      '字节跳动', '数据分析实习生', '2025-11', '腾讯', '后端开发实习生', '2023-06', '2023-09',
    ]);
    const one = sample('sample-en', (x) => { x.work = x.work.slice(0, 1); });
    expect(filledParts(one, [['Current employment', ['Employer', 'Job title']], ['Previous employment', ['Employer', 'Job title', 'Start date']]]).slice(2)).toEqual([null, null, null]);
  });

  it.each([
    [en, 'Most recent role', 'Second most recent role', ['Company', 'Title', 'Start']],
    [en, 'Current role', 'Role before that', ['Company', 'Title', 'Start']],
    [en, 'Last employer', 'Employer before last', ['Employer', 'Position', 'Start date']],
    [zh, '最近一份工作', '上一份工作', ['公司', '职位', '开始时间']],
    [zh, '目前工作', '前一份工作', ['公司', '职位', '开始时间']],
  ] as const)('%#: tells the last job from the one before by the two headings', (r, one, two, labels) => {
    const said = filledParts(r, [[one, [...labels]], [two, [...labels]]]);
    expect(said).toEqual(r === en ? ['ByteDance', 'Data Analyst Intern', '2025-11', 'Tencent', 'Backend Developer Intern', '2023-06'] : ['字节跳动', '数据分析实习生', '2025-11', '腾讯', '后端开发实习生', '2023-06']);
  });

  it('writes no highest qualification twice, and dates "Employer 1"', () => {
    const said = filledParts(en, [['Highest qualification', ['Degree', 'Institution', 'Year completed']], ['Second highest qualification', ['Degree', 'Institution', 'Year completed']]]);
    expect(said).toEqual(['Master', 'The Australian National University', '2026', 'Bachelor', 'Zhejiang University', '2024']);
    expect(filledParts(en, [['Employer 1', ['Company name', 'Job title', 'Start date']], ['Employer 2', ['Company name', 'Job title', 'Start date']]])).toEqual(['ByteDance', 'Data Analyst Intern', '2025-11', 'Tencent', 'Backend Developer Intern', '2023-06']);
  });

  it('reads the time wanted, the mark, the course applied for and the way to reach a referee as what they are', () => {
    expect(filled(zh, '实习信息', ['意向实习地点', '意向实习岗位', '实习起止时间'])[2]).toBe(null);
    expect(filled(zh, '实习经历', ['实习单位', '实习起止时间'])).toEqual(['字节跳动', '2025.11-至今']);
    expect(filled(zh, '其他信息', ['获得证书'])[0]).not.toBe('CET-6');
    expect(filled(en, 'Undergraduate degree', ['University', 'Class or grade'])).toEqual(['Zhejiang University', null]);
    expect(filledParts(en, [['Applicant', ['First name']], ["Master's course applied for", ['University', 'Course', 'Start date']]]).slice(1)).toEqual([null, null, null]);
    expect(filled(en, 'Referees', ['Referee 1 name and title', 'Referee 1 contact'])[1]).not.toBe('Dr Emily Carter');
    expect(filled(en, 'Student teaching', ['School', 'District', 'Grade/subject', 'Dates'])).toEqual([null, null, null, null]);
  });

  it('takes the class of a trade licence for no driving', () => {
    const r = sample('sample-en', (x) => { x.questions.licenceClass = 'C'; });
    expect(filled(r, 'Licences', ['Scaffolding licence class', 'High risk work licence class', 'Forklift licence', 'Truck licence class'])).toEqual([null, null, null, null]);
  });

  it('gives no degree to a doctor\'s training or to the school a teacher works at, and no CET score to the high school', () => {
    expect(filled(zh, '执业信息', ['规培医院', '规培专业', '规培起止时间'])).toEqual([null, null, null]);
    expect(filled(en, 'Present appointment', ['School', 'Post held'])[0]).toBe(null);
    expect(filled(en, 'Previous appointments', ['School', 'Post', 'From', 'To'])[0]).toBe(null);
    expect(filled(zh, '高中信息', ['高中名称', '高考总分', '英语成绩', '数学成绩'])).toEqual([null, null, null, null]);
    expect(filled(zh, '外语水平', ['外语语种', '成绩'])).toEqual(['英语', '580']);
  });

  it('keeps the jobs of another trade, a named certificate and a research proposal apart', () => {
    expect(filled(zh, '编辑经历', ['单位', '部门', '职务'])).toEqual([null, null, null]);
    expect(filled(zh, '销售经历', ['公司', '部门'])).toEqual([null, null]);
    expect(filled(zh, '相关工作经历', ['单位', '部门'])).toEqual(['字节跳动', '数据平台部']);
    expect(filled(zh, '证书', ['教师资格证编号', '取得时间'])).toEqual([null, null]);
    expect(filled(zh, '证书', ['证书名称', '取得时间'])).toEqual(['全国计算机等级考试二级', '2021-09']);
    const r = sample('sample-en', (x) => { x.education[0]!.department = 'College of Science'; x.education[0]!.researchArea = 'Databases'; });
    expect(filled(r, 'Research proposal', ['Proposed title', 'Faculty', 'Field of research'])).toEqual([null, null, null]);
  });

  it('gives a relative no job of the applicant, an estate agent no driving class, and a mixed column no jobs alone', () => {
    expect(filled(zh, '亲属从业情况', ['亲属姓名', '与本人关系', '所在机构', '岗位'])).toEqual([null, null, null, null]);
    const r = sample('sample-en', (x) => { x.questions.licenceClass = 'C'; });
    expect(filled(r, 'Licensing', ['Certificate of registration number', 'Class of licence', 'Expiry date'])).toEqual([null, null, null]);
    expect(filled(r, 'Licence', ["Driver's licence number", 'Licence class'])[1]).toBe('C');
    expect(filled(zh, '简历', ['起止年月', '学习工作单位', '职务/学历'])).toEqual([null, null, null]);
  });

  it('tells a second degree, a licence, an assignment, a plan and a first day from what the resume has', () => {
    expect(filledParts(en, [['Degree', ['University', 'Degree title', 'Major']], ['Second degree (if applicable)', ['University', 'Degree title', 'Major']]])).toEqual([
      'The Australian National University', 'Master', 'Master of Computer Science', 'Zhejiang University', 'Bachelor', 'Computer Science and Technology',
    ]);
    expect(filled(en, 'License', ['State license number', 'Expiration'])).toEqual([null, null]);
    expect(filled(en, 'Visa', ['Visa type', 'Expiry date'])[1]).toBe('2028-08-31');
    expect(filled(en, 'Most recent assignment', ['Facility', 'City', 'State'])).toEqual([null, null, null]);
    const r = sample('sample-zh', (x) => { for (const e of x.education) e.thesis = '分布式缓存'; });
    expect(filled(r, '进站信息', ['合作导师', '拟研究课题'])).toEqual([null, null]);
    expect(filled(zh, '登记表', ['姓名', '性别', '手机号', '学历', '毕业院校', '入职日期', '部门']).slice(5)).toEqual([null, null]);
    expect(filled(zh, '登记表', ['姓名', '手机号', '目前公司', '部门', '入职日期']).slice(2)).toEqual(['字节跳动', '数据平台部', '2025-11']);
    expect(filled(zh, '学习工作经历', ['起止时间', '单位', '身份/职务'])).toEqual([null, null, null]);
  });

  it('takes "Class" alone for no year, and 第一学历学位 for the 学位', () => {
    expect(filled(en, 'Undergraduate', ['University', 'Class', 'Year of graduation'])).toEqual(['Zhejiang University', null, '2024']);
    expect(filled(zh, '学历信息', ['第一学历学位', '第一学历层次', '最高学历'])).toEqual(['学士', '本科', '硕士']);
  });

  it('names the company, not the applicant, under "Present employer: Name"', () => {
    expect(filledParts(en, [['Applicant', ['Name', 'Address', 'Telephone']], ['Present employer', ['Name', 'Address', 'Telephone', 'Your position']], ['Previous employer', ['Name', 'Address', 'Email', 'Your position']]]).slice(3)).toEqual([
      'ByteDance', null, null, 'Data Analyst Intern', 'Tencent', null, null, 'Backend Developer Intern',
    ]);
    expect(filled(zh, '现工作单位', ['名称', '地址', '电话'])).toEqual(['字节跳动', null, null]);
    expect(filled(en, 'Current employer', ['Name', 'Phone', 'Email'])).toEqual(['ByteDance', null, null]);
  });

  it('gives a background check no mother, and a child\'s form nothing of the applicant', () => {
    expect(filled(zh, '背调联系人', ['姓名', '关系', '职务', '电话'])).toEqual([null, null, null, null]);
    expect(filledParts(zh, [['幼儿信息', ['幼儿姓名', '性别', '出生日期', '民族']], ['父亲', ['姓名', '工作单位']]])).toEqual([null, null, null, null, null, null]);
    expect(filledParts(zh, [['个人信息', ['姓名', '性别']], ['父亲', ['姓名', '工作单位']]]).slice(2)).toEqual(['林建国', '浙江某机械有限公司']);
  });

  it.each([[en, 'High school'], [en, 'Local contact'], [en, 'Internship site'], [en, 'Self-employment'], [en, "Partner's employment"], [zh, '人事联系人'], [zh, '就业联系人'], [zh, '报名联系人']] as const)(
    '%#: a second Name, under "%s", is not the applicant\'s', (r, title) => {
      const labels = r === en ? ['Name', 'Phone', 'Email'] : ['姓名', '电话', '邮箱'];
      expect(filledParts(r, [[r === en ? 'Applicant' : '个人信息', [labels[0]!, labels[1]!]], [title, labels]]).slice(2)).toEqual([null, null, null]);
    });

  it('gives an actor\'s agency no employer', () => {
    expect(filled(zh, '登记表', ['姓名', '经纪公司', '经纪人', '经纪人电话']).slice(1)).toEqual([null, null, null]);
  });

  it.each(['最近一份填起', '目前工作写起', '由近及远', '请从最近开始填写'])('puts the last job first under 工作经历（%s）', (how) => {
    expect(rows(zh, `工作经历（${how}）`, ['公司', '职位'], 2).slice(0, 2)).toEqual([['字节跳动', '数据分析实习生'], ['腾讯', '后端开发实习生']]);
  });

  it('reads 曾任职单位 as a job before, and "Duration" of a job as no degree\'s', () => {
    expect(filled(zh, '工作', ['现单位', '现职务', '入职时间', '曾任职单位', '曾任职务', '任职时间'])).toEqual(['字节跳动', '数据分析实习生', '2025-11', '腾讯', '后端开发实习生', '2023.06-2023.09']);
    expect(filled(zh, '工作', ['曾任职单位', '曾任职务'])).toEqual(['腾讯', '后端开发实习生']);
    // It may be the one being left now.
    expect(filled(zh, '工作', ['原单位', '原职务'])).toEqual([null, null]);
    expect(filled(zh, '工作', ['现单位', '原单位', '原职务'])).toEqual(['字节跳动', '腾讯', '后端开发实习生']);
    expect(filled(en, 'Customer service experience', ['Employer', 'Role', 'Duration'])[2]).toBe(null);
    expect(filled(en, 'Education', ['School', 'Duration'])[1]).not.toBe(null);
  });

  it('fills the job before, asked for alone, with the last one that has ended', () => {
    expect(filled(zh, '登记表', ['姓名', '上家公司名称', '上家公司职位', '期望薪资']).slice(1)).toEqual(['腾讯', '后端开发实习生', '15000']);
    expect(filled(zh, '工作', ['上家公司名称', '上份工作时间'])).toEqual(['腾讯', '2023.06-2023.09']);
    expect(filled(zh, '工作', ['公司', '职位', '上一家公司', '上一家职位'])).toEqual(['字节跳动', '数据分析实习生', '腾讯', '后端开发实习生']);
    const ended = sample('sample-zh', (x) => { for (const w of x.work) if (!w.endDate || w.current) { w.current = false; w.endDate = '2026-05'; } });
    expect(filled(ended, '工作', ['上一家公司', '上一家职位'])).toEqual(['字节跳动', '数据分析实习生']);
    expect(filled(ended, '工作', ['公司', '职位', '上一家公司', '上一家职位'])).toEqual(['字节跳动', '数据分析实习生', '腾讯', '后端开发实习生']);
    const one = sample('sample-zh', (x) => { x.work = x.work.filter((w) => w.current); });
    expect(filled(one, '工作', ['上一家公司', '上一家职位', '在职时间', '离职原因'])).toEqual([null, null, null, null]);
  });

  it('gives a street number the number alone, and "Title" after "Employer" no Mr', () => {
    expect(filled(en, 'Address', ['Street number', 'Street name', 'Suburb'])).toEqual(['1', 'Example St', 'Canberra']);
    expect(filled(en, 'Address', ['House number', 'Street', 'City'])).toEqual(['1', 'Example St', 'Canberra']);
    expect(filled(en, 'Address', ['Street', 'City'])).toEqual(['1 Example St', 'Canberra']);
    const unit = sample('sample-en', (x) => { x.contact.address.street = 'Unit 4, 12 Example St'; });
    expect(filled(unit, 'Address', ['Street number', 'Street name'])).toEqual([null, 'Unit 4, 12 Example St']);
    expect(filled(en, 'Board member', ['Name', 'Phone', 'Employer', 'Title'])[3]).not.toBe('Mr');
    expect(filled(en, 'Personal details', ['Title', 'Name'])[0]).toBe('Mr');
    expect(filled(en, 'Experience', ['Current or most recent production', 'Most recent show'])).toEqual([null, null]);
    expect(filled(sample('sample-zh', (x) => { for (const w of x.work) w.reasonForLeaving = w.company; }), '工作', ['上一家品牌', '职位', '离职原因']).slice(1)).toEqual(['后端开发实习生', '腾讯']);
  });

  it.each([[en, 'Second emergency contact'], [en, 'Alternate emergency contact'], [zh, '备用紧急联系人'], [zh, '第二紧急联系人']] as const)('%#: gives "%s" not the first one', (r, title) => {
    expect(filled(r, title, r === en ? ['Name', 'Phone'] : ['姓名', '电话'])).toEqual([null, null]);
  });

  it('tells the city wanted and any other city from the home', () => {
    for (const label of ['考虑城市', '目标城市', '首选城市', '可接受城市', '可去城市']) expect(filled(zh, '其他信息', [label]), label).toEqual(['深圳']);
    const r = sample('sample-zh', (x) => { x.contact.address.city = '广州市'; x.contact.address.district = '天河区'; });
    for (const label of ['派驻城市', '办公城市', '考试城市', '服务城市', '负责城市', '出发城市', '家乡城市', '开户城市', '社保城市', '参保城市', '考虑区域']) expect(filled(r, '其他信息', [label]), label).toEqual([null]);
    for (const label of ['城市', '现居城市', '所在城市', '居住城市', '常驻城市', '通讯城市']) expect(filled(r, '联系方式', [label])[0], label).not.toBe(null);
  });

  it('gives no shop, pet or village the name, number or address of the applicant', () => {
    const r = sample('sample-zh', (x) => { x.contact.address.city = '广州市'; x.contact.address.street = '天河路 1 号'; });
    for (const label of ['店铺电话', '前台电话', '物业电话', '村委电话', '客服电话', '社区电话', '总机电话', '店铺邮箱', '客服邮箱', '前台地址', '办公地址', '社区地址', '服务地址', '宠物姓名', '产品姓名', '村长姓名', '代表姓名'])
      expect(filled(r, '其他信息', [label]), label).toEqual([null]);
    for (const label of ['手机号码', '本人电话', '联系电话', '移动电话', '日间联系电话', '常用邮箱', '电子邮箱', '个人邮箱', '确认邮箱', '家庭住址', '通讯地址', '现居住地址', '邮寄地址', '收件地址'])
      expect(filled(r, '联系方式', [label])[0], label).not.toBe(null);
    for (const label of ['姓名', '真实姓名', '中文姓名', '本人姓名', '申请人姓名', '应聘者姓名', '考生姓名', '学员姓名']) expect(filled(r, '个人信息', [label]), label).toEqual(['林知远']);
  });

  it('does the same in English', () => {
    for (const label of ['Shop phone', 'Bank phone number', 'Clinic phone number', 'Pet name', 'Lab name', 'Court address', 'Hotel address', 'Host email', 'Site email', 'Club phone', 'Team address'])
      expect(filled(en, 'Other information', [label]), label).toEqual([null]);
    for (const label of ['Phone number', 'Mobile phone', 'Contact number', 'Best contact number', 'Daytime telephone', 'Home address', 'Residential address', 'Email address', 'Preferred email', "Applicant's email", 'Confirm email address', 'Full legal name', 'Your phone number'])
      expect(filled(en, 'Contact details', [label])[0], label).not.toBe(null);
  });

  it('fills no degree under a heading for schooling of another kind', () => {
    for (const title of ['初中', '小学', '中专', '技校', '进修', '交换经历', '语言学校', '辅修', '双学位', '继续教育', '博士后']) expect(filled(zh, title, ['学校', '专业', '毕业时间']), title).toEqual([null, null, null]);
    for (const title of ['Vocational qualification', 'Trade qualification', 'Short courses', 'Primary school', 'Study abroad', 'TAFE studies', 'Teaching qualification']) expect(filled(en, title, ['Qualification', 'Institution', 'Year completed']), title).toEqual([null, null, null]);
    expect(filled(zh, '教育经历', ['学校', '专业'])).toEqual(['澳大利亚国立大学', '计算机科学']);
    expect(filled(en, 'Relevant qualification', ['Qualification', 'Institution'])).toEqual(['Master', 'The Australian National University']);
    expect(filled(en, 'Current study', ['Qualification', 'Institution'])).toEqual([null, null]);
    const studying = sample('sample-en', (x) => { x.education[0]!.endDate = '2027-06'; });
    expect(filled(studying, 'Current study', ['Qualification', 'Institution'])).toEqual(['Master', 'The Australian National University']);
  });

  it('gives a registration board no number of the university', () => {
    const r = sample('sample-en', (x) => { x.questions.studentNumber = 'S1234567'; });
    expect(filled(r, 'Registration', ['AHPRA student number'])).toEqual([null]);
    expect(filled(r, 'University', ['Student number'])).toEqual(['S1234567']);
  });

  it.each(['从业经历', '职业履历', '任职经历', '工作背景', '过往工作', '历任职务'])('reads %s as the part for jobs', (title) => {
    expect(filled(zh, title, ['起止时间', '公司', '职位'])).toEqual(['2025.11-至今', '字节跳动', '数据分析实习生']);
  });

  it.each(['Work background', 'Employment background', 'Job history', 'Positions held', 'Occupational history'])('reads "%s" as the part for jobs', (title) => {
    expect(filled(en, title, ['Company', 'Job title', 'Dates'])).toEqual(['ByteDance', 'Data Analyst Intern', '2025-11 - Present']);
  });

  it.each([[en, 'Transfer to'], [en, 'Host university'], [zh, '转入学校'], [zh, '目标院校']] as const)('%#: gives "%s" not the school of now', (r, title) => {
    expect(filled(r, title, r === en ? ['University', 'Major'] : ['学校', '专业'])).toEqual([null, null]);
  });

  it('dates no groomer\'s licence with another certificate, and takes "Mob/Country" for no address', () => {
    expect(filled(zh, '登记表', ['姓名', '学历', '美容师证等级', '发证机构', '发证时间', '从业时间']).slice(2, 5)).toEqual([null, null, null]);
    expect(filled(zh, '证书', ['证书名称', '取得时间'])).toEqual(['全国计算机等级考试二级', '2021-09']);
    expect(filled(en, 'About you', ['Name', 'Mob/Country', 'Phone'])[1]).toBe(null);
  });

  it('takes no other country or postcode for the home\'s', () => {
    const r = sample('sample-zh', (x) => { x.contact.address.country = '中国'; });
    for (const label of ['目的国家', '前往国家', '出差国家', '发证国家', '服务国家', '公司所在国家', '雇主国家']) expect(filled(r, '其他信息', [label]), label).toEqual([null]);
    for (const label of ['国家', '现居国家', '所在国家', '居住国家']) expect(filled(r, '联系方式', [label])[0], label).not.toBe(null);
    for (const label of ['Ticket country', 'Course country', 'Host state', 'Host suburb', 'Office postcode', 'Branch postcode']) expect(filled(en, 'Other information', [label]), label).toEqual([null]);
    for (const label of ['Country', 'State', 'State/Province', 'City', 'City/Town', 'Suburb', 'Postcode', 'Home postcode', 'Residential suburb', 'Zip/Postal code']) expect(filled(en, 'Contact details', [label])[0], label).not.toBe(null);
  });

  it('keeps the region of a winery, the institution of a post, a candidate and a credential apart', () => {
    const r = sample('sample-en', (x) => { x.contact.address.district = 'City'; x.education[0]!.thesis = 'Caches'; x.work[0]!.reportsTo = 'Sam Lee'; });
    expect(filled(r, 'Experience', ['Last winery', 'Position there', 'Region'])[2]).toBe(null);
    expect(filled(r, 'About you', ['Full name', 'Current position', 'Institution', 'Email'])[2]).toBe(null);
    expect(filled(r, 'Education', ['Institution', 'Degree'])[0]).toBe('The Australian National University');
    expect(filled(r, 'Examiner', ['Full name', 'Relationship with candidate', 'Supervisor', 'Thesis title']).slice(2)).toEqual([null, null]);
    expect(filled(r, 'Credential', ['Type', 'State', 'Number', 'Expires'])).toEqual([null, null, null, null]);
  });

  it('gives no last degree to a trade\'s own qualification, and no graduation of it to high school', () => {
    for (const label of ['Midwifery qualification', 'Childcare qualification', 'Trade qualification', 'Professional qualification', 'Law degree', 'Music degree']) expect(filled(en, 'Education', [label, 'University', 'Year']), label).toEqual([null, null, null]);
    for (const label of ['Highest qualification', 'Academic qualification', 'Relevant qualification', 'Main qualification', 'Qualification']) expect(filled(en, 'Education', [label, 'University'])[0], label).toBe('Master');
    for (const label of ['High school or GED', 'High school diploma or GED', 'High school/GED']) expect(filled(en, 'Education history', [label, 'Graduation date', 'College', 'Major']).slice(0, 2), label).toEqual([null, null]);
    const r = sample('sample-zh', (x) => { x.certificates[0]!.number = 'CN-1'; });
    expect(filled(r, '应聘登记表', ['姓名', '学历', '验光师等级', '证书编号', '发证日期']).slice(2)).toEqual([null, null, null]);
    expect(filled(r, '证书', ['证书名称', '证书编号'])[1]).toBe('CN-1');
  });

  it('keeps an employer\'s phone, a school leaver\'s school, a bar exam and a company to register apart', () => {
    const parts = (heads: string, more: string[]) => filledParts(en, [['About you', ['Full name', 'Phone', 'Email']], [heads, more]]).slice(3);
    expect(parts('Last two jobs', ['Company', 'Title', 'Supervisor', 'Phone'])).toEqual(['ByteDance', 'Data Analyst Intern', null, null]);
    expect(parts('Work history', ['Company', 'Title', 'Phone', 'Email', 'Zip']).slice(2)).toEqual([null, null, null]);
    expect(parts('Education', ['School name', 'Phone'])[1]).toBe(null);
    expect(filledParts(zh, [['个人', ['姓名', '电话']], ['最近两份工作', ['单位', '电话', '地址']]]).slice(3)).toEqual([null, null]);
    expect(filledParts(en, [['About you', ['First name']], ['Your school', ['School name', 'Start date', 'Leaving date']], ['GCSEs', ['Subject', 'Predicted grade']]]).slice(1, 4)).toEqual([null, null, null]);
    const r = sample('sample-zh', (x) => { for (const e of x.education) e.gpa = '3.8'; });
    expect(filled(r, '法考', ['法律职业资格证号', '取得时间', '法考成绩'])[2]).toBe(null);
    expect(filled(r, '教育经历', ['学校', '专业', '平均成绩'])[2]).not.toBe(null);
    expect(filled(en, 'Appointment', ['Company name', 'Company number', 'Date of appointment', 'Surname'])[0]).toBe(null);
  });

  it('tells the last employer from the present one, and lodging, the hiring unit and a client family from the applicant\'s own', () => {
    expect(filled(en, 'Employment', ['Present employer', 'Position', 'Last employer', 'Position'])).toEqual(['ByteDance', 'Data Analyst Intern', 'Tencent', 'Backend Developer Intern']);
    expect(filled(en, 'Employment', ['Last employer', 'Position'])).toEqual(['ByteDance', 'Data Analyst Intern']);
    const r = sample('sample-en', (x) => { x.questions.interviewAdjustments = 'None'; x.education[0]!.department = 'School of Computing'; });
    expect(filled(r, 'Application', ['Accommodation needed?'])).toEqual([null]);
    expect(filled(r, 'Application', ['Reasonable adjustments needed'])[0]).not.toBe(null);
    expect(filled(zh, '应聘岗位', ['用人单位', '岗位名称'])[0]).toBe(null);
    expect(filled(zh, '应聘单位', ['单位名称'])[0]).toBe(null);
    expect(filledParts(r, [['Contact', ['Name']], ['Most recent family', ['Family name', 'Dates']]])[1]).toBe(null);
    expect(filledParts(r, [['Personal', ['Surname']], ['School experience', ['School', 'Age range']]])[1]).toBe(null);
  });

  it('gives the children at home no name of the applicant\'s, on a form that names no applicant', () => {
    for (const title of ['Children at home', 'Dependants', 'Other adults in the home', 'Your partner']) expect(filledParts(en, [['Home', ['Address']], [title, ['Name', 'Age', 'School']]]).slice(1), title).toEqual([null, null, null]);
    expect(filledParts(zh, [['住房', ['地址']], ['同住人员', ['姓名', '年龄']]]).slice(1)).toEqual([null, null]);
  });

  it('takes an entrance exam for no average, research for no hobby, and an organisation that applies for no employer', () => {
    const r = sample('sample-zh', (x) => { for (const e of x.education) e.gpa = '3.8'; x.hobbies = '摄影'; });
    expect(filled(r, '双选信息', ['学生姓名', '本科学校', '初试成绩', '复试成绩', '研究兴趣']).slice(2)).toEqual([null, null, null]);
    expect(filled(r, '其他', ['兴趣爱好'])[0]).toBe('摄影');
    expect(filled(en, 'Applicant organisation', ['Organisation name', 'ABN', 'Street address', 'Website'])).toEqual([null, null, null, null]);
    expect(filled(zh, '申报单位', ['单位名称', '地址'])).toEqual([null, null]);
  });

  it('gives a "First name" in a later part about someone else nothing of the applicant\'s', () => {
    for (const title of ['Owner', 'Host', 'Nominee', 'Trainer', 'Billing contact', 'Carer', 'Family doctor', 'Head office', 'Delivery']) {
      expect(filledParts(en, [['Applicant', ['Full name']], [title, ['First name', 'Phone', 'Email', 'Address']]]).slice(1), title).toEqual([null, null, null, null]);
    }
    for (const title of ['Your details', 'Contact details', 'Personal information', 'Applicant details']) {
      expect(filledParts(en, [['Account', ['Full name']], [title, ['First name', 'Phone']]]).slice(1), title).toEqual(['Zhiyuan', '0412345678']);
    }
    expect(filledParts(en, [['Applicant', ['Full name']], ['Site contact', ['First name', 'Phone', 'Company']]]).slice(1)).toEqual([null, null, null]);
    expect(filledParts(zh, [['应聘者', ['姓名']], ['队友', ['姓名', '地址']], ['用人部门', ['单位']]]).slice(1)).toEqual([null, null, null]);
  });

  it('puts the first degree under "Education: Degree" beside "Education: Masters"', () => {
    expect(filledParts(en, [['Education: Degree', ['University', 'Start date']], ['Education: Masters', ['University', 'Start date']]])).toEqual([
      'Zhejiang University', '2020-09', 'The Australian National University', '2024-07',
    ]);
    // Alone on a form it is the latest one.
    expect(filled(en, 'Education: Degree', ['University'])).toEqual(['The Australian National University']);
  });
});
