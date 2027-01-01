// Layouts that lost words or put a mark on the wrong degree. All made up.
import { describe, expect, it } from 'vitest';
import mammoth from 'mammoth';
import { linesOfPage, type Piece } from '../../../src/import/extract/lines';
import type { TextLine } from '../../../src/import/extract/types';
import { extractDocx } from '../../../src/import/extract/docx';
import { ResumeSchema } from '../../../src/schema/resume';
import { renderResumeDocx } from '../../../src/templates/renderDocx';
import { renderResumeHtml } from '../../../src/templates/renderHtml';
import { parseResume } from '../../../src/import/parse';
import { draftToResume } from '../../../src/import/draft';

const read = (text: string) =>
  draftToResume(
    parseResume(text.trim().split('\n').map((t): TextLine => ({ text: t.trim().replace(/\s+/g, ' '), cells: t.trim().split(/\s{2,}/), page: 1, fontSize: 0 }))),
    { id: 'x', title: 'x', now: 1 },
  );

describe('marks under a degree', () => {
  it('stay with it when the last degree has none', () => {
    const zh = read('林疏影\n教育经历\n示例师范大学 硕士 新闻传播\n2023.09-2026.06\nGPA：3.8/4.0\n示例学院 本科 汉语言文学\n2019.09-2023.06').education;
    expect(zh.map((e) => [e.school, e.gpa])).toEqual([['示例师范大学', '3.8'], ['示例学院', '']]);
    const en = read('Jordan Lee\nEDUCATION\nExample National University\nMaster of Professional Accounting\nFeb 2024 – Dec 2025\nWAM: 74.5\nExample Institute of Technology\nBachelor of Business\nFeb 2019 – Nov 2022').education;
    expect(en.map((e) => [e.school, e.averageMark || ''])).toEqual([['Example National University', '74.5'], ['Example Institute of Technology', '']]);
  });
});

describe('what was done in a job', () => {
  it('is kept whatever word it starts with, under a title and "Company | dates"', () => {
    const { work } = read('Jordan Lee\nEMPLOYMENT HISTORY\nAccounts Assistant\nBluegum Traders | Jul 2024 – Present\n• Process up to 80 invoices a week\n• Reconcile bank statements each month\nBarista\nCorner Cafe | Jan 2023 – Jun 2024\n• Made coffee');
    expect(work.map((w) => [w.company, w.position, w.description])).toEqual([
      ['Bluegum Traders', 'Accounts Assistant', 'Process up to 80 invoices a week\nReconcile bank statements each month'],
      ['Corner Cafe', 'Barista', 'Made coffee'],
    ]);
  });
  it('is never the company of a second role', () => {
    const { work } = read('Jordan Lee\nEXPERIENCE\nHarbour Books, Wellington\nStore Supervisor | Mar 2023 – Present\n• Open the store\nSales Assistant | Feb 2021 – Feb 2023\n• Serve customers');
    expect(work.map((w) => [w.company, w.position, w.description])).toEqual([['Harbour Books', 'Store Supervisor', 'Open the store'], ['Harbour Books', 'Sales Assistant', 'Serve customers']]);
  });
  it('a last job with nothing said about it keeps its name', () => {
    const { work } = read('林疏影\n工作经历\n晨光文化传媒有限公司 新媒体运营\n2024.07-至今\n负责公众号选题与排版\n启明教育科技公司 运营实习生\n2023.06-2023.09');
    expect(work.map((w) => [w.company, w.position, w.description])).toEqual([['晨光文化传媒有限公司', '新媒体运营', '负责公众号选题与排版'], ['启明教育科技公司', '运营实习生', '']]);
  });
});

it('reads labels in brackets, and takes no tool for a certificate', () => {
  const r = read('【姓名】林疏影 【性别】女\n【电话】13800000002 【邮箱】shuying@example.com\n【求职意向】产品运营\n【技能证书】\nCET-6 512分，普通话二级甲等，熟练使用 Excel、Photoshop');
  expect([r.basics.familyName, r.basics.givenName, r.basics.gender, r.contact.phone, r.contact.email]).toEqual(['林', '疏影', 'female', '13800000002', 'shuying@example.com']);
  expect(r.jobIntention.positions).toEqual(['产品运营']);
  expect(r.certificates.map((c) => c.name)).toEqual(['普通话二级甲等']);
  expect(r.skills.map((s) => s.name)).toEqual(['Excel', 'Photoshop']);
});

it('reads back a resume this app exported', () => {
  const r = read('林知远\n求职意向\n后端开发工程师 · 深圳、杭州 · 到岗时间：2026-07\n工作与实习经历\n示例科技   后端开发实习生 · 后台开发部   2023-06 – 2023-09\n深圳\n参与内部服务的接口开发与性能优化。');
  expect(r.jobIntention.positions).toEqual(['后端开发工程师']);
  expect(r.work.map((w) => [w.company, w.position, w.department, w.city])).toEqual([['示例科技', '后端开发实习生', '后台开发部', '深圳']]);
});

it('puts back together what a narrow column cut: an introduction, a date and a part in a project', () => {
  const r = read('林知远\n个人简介\n我是一名计算机专业的研究生，热爱\n后端开发与数据分析，有多段互联网\n大厂实习经历。\n项目经历\n简历自动填写工具   2025-03 – 2025-08\n开发者\n开发浏览器扩展。\n资格证书\n全国计算机等级考试二级 · 2021-\n09');
  expect(r.selfIntroduction).toBe('我是一名计算机专业的研究生，热爱后端开发与数据分析，有多段互联网大厂实习经历。');
  expect(r.projects.map((p) => [p.name, p.role, p.description])).toEqual([['简历自动填写工具', '开发者', '开发浏览器扩展。']]);
  expect(r.certificates.map((c) => [c.name, c.date])).toEqual([['全国计算机等级考试二级', '2021-09']]);
});

it('reads dates down the left beside their entries, under headings no larger than the text', () => {
  const at = (text: string, x: number, y: number, fontSize = 9.7): Piece => ({ text, x, y, fontSize, width: [...text].length * (/\p{Script=Han}/u.test(text) ? fontSize : fontSize / 2) });
  const lines = linesOfPage([
    at('教育背景', 40, 700, 10.2), at('2020-09 – 2024-06', 40, 680.7, 9.1), at('示例理工大学   计算机科学 · 本科', 152, 680),
    at('GPA 3.8 / 4.0', 152, 666, 9.1),
    at('工作经历', 40, 640, 10.2), at('2023-06 – 2023-09', 40, 620.7, 9.1), at('示例科技   后端开发实习生', 152, 620),
    at('参与内部服务的接口开发。', 152, 606), at('写了单元测试。', 152, 592),
    at('2025-11 –', 40, 570.7, 9.1), at('至', 85, 570.7, 9.1), at('今', 94, 570.7, 9.1), at('示例数据   数据分析实习生', 152, 570), at('搭建看板。', 152, 556),
  ], 1, 595);
  const r = draftToResume(parseResume(lines), { id: 'r', title: 'r', now: 1 });
  expect(r.education.map((e) => [e.school, e.startDate])).toEqual([['示例理工大学', '2020-09']]);
  expect(r.work.map((w) => [w.company, w.startDate, w.current])).toEqual([['示例科技', '2023-06', false], ['示例数据', '2025-11', true]]);
});

it('keeps who and what as apart in an English export', async () => {
  const resume = draftToResume(parseResume(''.split('\n').map((text): TextLine => ({ text, cells: [text], page: 1, fontSize: 0 }))), { id: 'e', title: 'e', now: 1 });
  resume.locale = 'en-AU';
  resume.basics.givenName = 'Jordan';
  resume.basics.familyName = 'Lee';
  resume.jobIntention.positions = ['Graduate Software Engineer'];
  const full = ResumeSchema.parse({
    ...resume,
    work: [{ id: 'w', company: 'Example Tech', position: 'Backend Developer Intern', department: 'Platform Team', city: 'Shenzhen', startDate: '2023-06', endDate: '2023-09', description: 'Developed internal service APIs.' }],
    education: [{ id: 'd', school: 'Example University of Technology', major: 'Computer Science', degree: 'bachelor', startDate: '2020-09', endDate: '2024-06' }],
  });
  const html = renderResumeHtml(full, 'ats_clean');
  expect(html.replace(/<[^>]+>/g, '')).toContain('Example Tech | Backend Developer Intern · Platform Team');
  for (const template of ['ats_clean', 'campus_cn', 'compact_two_col', 'au_grad', 'dates_left', 'banner'] as const) {
    const read = await extractDocx(await renderResumeDocx(full, template), ({ arrayBuffer }) => mammoth.convertToHtml({ buffer: Buffer.from(arrayBuffer) }));
    if (!read.ok) throw new Error(read.reason);
    const back = draftToResume(parseResume(read.lines), { id: 'b', title: 'b', now: 1 });
    expect(back.work.map((w) => [w.company, w.position, w.department, w.city])).toEqual([['Example Tech', 'Backend Developer Intern', 'Platform Team', 'Shenzhen']]);
    expect(back.education.map((e) => [e.school, e.major, e.degree])).toEqual([['Example University of Technology', 'Computer Science', 'bachelor']]);
    expect(back.jobIntention.positions).toEqual(['Graduate Software Engineer']);
    expect([back.basics.givenName, back.basics.familyName], template).toEqual(['Jordan', 'Lee']);
    expect(back.work[0]!.description, template).toBe('Developed internal service APIs.');
  }
});

it.each([
  ['市场营销 本科 GPA 3.6/4.0', 'bachelor', '市场营销', '3.6'],
  ['市场营销（本科） GPA：3.6/4.0 专业排名：前10%', 'bachelor', '市场营销', '3.6'],
  ['Bachelor of Business GPA 6.1/7.0', 'bachelor', 'Business', '6.1'],
])('reads the degree and its marks on one line with a space between: %s', (text, degree, major, gpa) => {
  const [e] = read(`许知夏\n教育背景\n示例财经大学   2022.09 - 2026.06\n${text}`).education;
  expect([e?.degree, e?.major, e?.gpa]).toEqual([degree, major, gpa]);
});

it.each([
  ['Australian citizen with full working rights', 'citizen', ''],
  ['Visa status: New Zealand citizen', 'citizen', 'New Zealand'],
  ['Work rights: not an Australian citizen, student visa', 'student_visa', ''],
  ['Visa: Postgraduate student visa', 'student_visa', ''],
  ['Right to work: Australian Permanent Resident', 'permanent_resident', ''],
  ['Working rights: Working Holiday (subclass 417)', 'working_holiday', ''],
  ['Work rights: Full working rights', null, ''],
])('reads the right to work: %s', (text, status, nationality) => {
  const r = read(`Jordan Lee\n0491 570 006 | jordan@example.com | Hobart TAS\n${text}\nEducation\nExample University   2022 - 2025\nBachelor of Arts`);
  expect([r.workRights.status, r.basics.nationality]).toEqual([status, nationality]);
});

it.each([
  ['英语（六级 512）、日语（N2）', [['英语', 'cet6', '512'], ['日语', 'jlpt_n2', '']]],
  ['日语 N1', [['日语', 'jlpt_n1', '']]],
  ['日语（JLPT N2，流利）、韩语 TOPIK 5级', [['日语', 'jlpt_n2', ''], ['韩语', 'topik', '5']]],
  ['Japanese (JLPT N2), French (DELF B2)', [['Japanese', 'jlpt_n2', ''], ['French', 'delf', 'B2']]],
])('reads the test beside each language: %s', (text, want) => {
  const found = read(`许知夏\n教育背景\n示例财经大学   2022.09 - 2026.06\n语言能力\n${text}`).languages;
  expect(found.map((l) => [l.language, l.tests[0]?.test, l.tests[0]?.score ?? ''])).toEqual(want);
});

it('takes a level of Japanese for no English test', () => {
  for (const text of ['日语四级', '法语专四', '日语专业八级']) {
    const found = read(`许知夏\n教育背景\n示例财经大学   2022.09 - 2026.06\n语言能力\n${text}`).languages;
    expect(found.map((l) => l.language), text).toEqual([text.slice(0, 2)]);
    expect(found.flatMap((l) => l.tests.map((x) => x.test ?? '')).filter((x) => /cet|tem/.test(x)), text).toEqual([]);
  }
});

it('reads the labelled lines under 其他 and Additional information', () => {
  const zh = read('许知夏\n教育背景\n示例财经大学   2022.09 - 2026.06\n其他信息\n语言：英语六级、日语（N2）\n技能：熟练使用 Excel、SPSS\n证书：普通话二级甲等\n驾照：C1\n兴趣：摄影');
  expect([zh.languages.map((l) => l.language), zh.skills.map((s) => s.name), zh.certificates.map((c) => c.name), zh.hobbies]).toEqual([['英语', '日语'], ['Excel', 'SPSS'], ['普通话二级甲等', '驾驶证 C1'], '摄影']);
  const en = read('Jo Reed\n0491 570 156 | jo@example.com\nEducation\nExample University   2022 - 2025\nBachelor of Arts\nAdditional information\nLanguages: English (native), Hindi\nTechnical skills: Excel, Python\nDriver licence: C class');
  expect([en.languages.map((l) => l.language), en.skills.map((s) => s.name), en.certificates.map((c) => c.name)]).toEqual([['English', 'Hindi'], ['Excel', 'Python'], ['Driver licence C class']]);
});

it('tells a department from the company it stands beside', () => {
  const r = read('许知夏\n工作经历\n星河示例科技有限公司 · 数据平台部\n2022.07 - 至今\n数据分析师\n负责报表。\n示例银行 · 零售业务部    客户经理    2020.07 - 2022.06\n维护客户。');
  expect(r.work.map((w) => [w.company, w.department, w.position])).toEqual([['星河示例科技有限公司', '数据平台部', '数据分析师'], ['示例银行', '零售业务部', '客户经理']]);
});

it('keeps the school year out of the name of a prize', () => {
  const r = read('许知夏\n荣誉奖项\n2022-2023 学年 校级一等奖学金\n三好学生（2021-2022学年）');
  expect(r.awards.map((a) => a.name)).toEqual(['校级一等奖学金', '三好学生']);
});

it('reads a grid of skills set apart by the gap alone', () => {
  const r = read('Marcus Reed\n0491 572 665\nKEY SKILLS\nFault finding  |  Switchboard upgrades  |  Solar PV installation\nWelding   Rigging   Forklift\nEDUCATION\nExample University 2017 - 2020');
  expect(r.skills.map((s) => s.name)).toEqual(['Fault finding', 'Switchboard upgrades', 'Solar PV installation', 'Welding', 'Rigging', 'Forklift']);
});

it('takes 教学经历 for jobs, and no school that someone taught at for one they went to', () => {
  const r = read('周若兰\n■ 教育经历\n示例师范大学 | 数学 | 本科 | 2015.09-2019.06\n■ 教学经历\n示例实验中学 | 数学教师、班主任 | 2019.08-至今\n• 任教毕业班');
  expect([r.education.map((e) => e.school), r.work.map((w) => [w.company, w.position])]).toEqual([['示例师范大学'], [['示例实验中学', '数学教师、班主任']]]);
});

it('reads a job over its dates after one with the dates beside it', () => {
  const r = read('Tomasz Reyes\nExperience\nBarista – Example Roasters   Nov 2024 – Present\n- Make 300+ coffees a shift\nKitchen Hand, Sample Bistro\n06/2023 – 10/2024\n- Food prep and dishwashing\nEducation\nBachelor of Information Technology (in progress)\nUniversity of Example, expected completion Nov 2027\nCertificates\nRSA (Tas), Food Safety Level 2, First Aid (HLTAID011) - exp 05/2027\nReferences available on request');
  expect(r.work.map((w) => [w.company, w.position, w.startDate, w.description])).toEqual([['Example Roasters', 'Barista', '2024-11', 'Make 300+ coffees a shift'], ['Sample Bistro', 'Kitchen Hand', '2023-06', 'Food prep and dishwashing']]);
  expect(r.education[0]?.major).toBe('Information Technology');
  expect(r.certificates.map((c) => [c.name, c.expiryDate])).toEqual([['RSA (Tas)', ''], ['Food Safety Level 2', ''], ['First Aid (HLTAID011)', '2027-05']]);
});

it('keeps Co., Ltd. in the name of a company', () => {
  const r = read('Jo Reed\nEXPERIENCE\nSenior Engineer, Example Automation (Suzhou) Co., Ltd., Apr 2021 - Present\n- Lead a team\nExample Foods, Inc. | Analyst | Jan 2019 - Mar 2021\n- Reports');
  expect(r.work.map((w) => w.company)).toEqual(['Example Automation (Suzhou) Co., Ltd.', 'Example Foods, Inc.']);
});

it.each([
  ['Chen Yiming (Simon)', 'Chen', 'Yiming'],
  ['Yiming Chen', 'Chen', 'Yiming'],
  ['Song Reed', 'Reed', 'Song'],
  ['Ma Rainey', 'Rainey', 'Ma'],
  ['Lin Zhao', 'Zhao', 'Lin'],
  ['何思远 男 28岁', '何', '思远'],
])('tells which name is the family name in %s', (name, family, given) => {
  const r = read(`${name}\njo@example.com\n${/\p{Script=Han}/u.test(name) ? '教育背景\n示例药科大学 药学 本科 2015.09-2019.06' : 'Education\nExample University   2022 - 2025'}`);
  expect([r.basics.familyName, r.basics.givenName]).toEqual([family, given]);
});

it('takes 广州市天河区 for a city and its district', () => {
  const r = read('何思远\n电话:13800004444 地址:广州市天河区\n教育背景\n示例药科大学 药学 本科 2015.09-2019.06');
  expect([r.contact.address.city, r.contact.address.district, r.contact.address.street]).toEqual(['广州市', '天河区', '']);
});

it('takes 职位, 城市, 薪资 and 状态 under 求职意向 for what is wanted, and not for a home', () => {
  const r = read('叶书瑶    会计\nshuyao.ye@example.com\n求职意向\n职位：总账会计 | 城市：武汉 | 薪资：8-10K | 状态：离职-随时到岗\n教育经历\n示例经济学院    会计学    本科    2018-2022');
  expect([r.jobIntention.positions, r.jobIntention.cities, r.jobIntention.salaryMin, r.jobIntention.salaryMax]).toEqual([['总账会计'], ['武汉'], 8000, 10000]);
  expect(r.contact.address.city).toBe('');
});

it.each([
  ['Example State University, B.S. Computer Science, GPA 3.6            May 2019', 'Computer Science', '2019-05'],
  ['University of Example, LLB Law (predicted 2:1)                       2023 – 2026', 'Law', '2026-12'],
])('reads the degree in %s', (line, major, end) => {
  const e = read(`Jo Reed\njo@example.com\nEDUCATION\n${line}`).education;
  expect(e.map((x) => [x.degree, x.major, x.endDate])).toEqual([['bachelor', major, end]]);
});

it('starts a job at a line with one date set apart', () => {
  const r = read('Amelia Hart\nWORK EXPERIENCE\nVacation Scheme Student, Sample & Hart LLP, Leeds                      June 2025\n• Drafted research notes\nSales Assistant (part-time), Example Bookshop, Leeds       Sept 2023 – present\n• Handled returns');
  expect(r.work.map((w) => [w.company, w.position, w.startDate])).toEqual([['Sample & Hart LLP', 'Vacation Scheme Student', '2025-06'], ['Example Bookshop', 'Sales Assistant', '2023-09']]);
});

it('fills in from the table on top what the one school further down leaves out', () => {
  const r = read('姓名  许言          性别  女\n学历  本科          专业  行政管理\n教育背景\n2021.09—2025.06  示例大学  行政管理专业\n主修课程  管理学原理、公共政策');
  expect(r.education.map((e) => [e.school, e.degree, e.major, e.courses])).toEqual([['示例大学', 'bachelor', '行政管理', '管理学原理、公共政策']]);
});

it('takes a nurse\'s licences for certificates, and the ward for a department', () => {
  const r = read('唐婉清\n■ 教育背景\n2016.09 - 2020.06  示例医科大学  护理学  本科\n■ 临床经历\n2020.07 - 至今  示例市第一人民医院  重症医学科  护师\n1、负责危重患者监护\n■ 资质证书\n护士执业资格证（2020）\n护师资格证（2023）\n■ 科研\n《示例护理干预在ICU中的应用》，示例护理杂志，2023');
  expect(r.work.map((w) => [w.company, w.department, w.position])).toEqual([['示例市第一人民医院', '重症医学科', '护师']]);
  expect(r.certificates.map((c) => c.name.replace(/[（(].*/, ''))).toEqual(['护士执业资格证', '护师资格证']);
  expect(r.papers).toHaveLength(1);
});

it('reads the skills and languages written right after a list of papers', () => {
  const r = read('沈亦航\n教育经历\n示例理工大学 — 硕士 — 控制科学与工程      2024.09 – 2027.06\n论文\nShen Y., et al. "Example Fusion for 3D Detection", ICRA 2026\n技能：C++、Python、ROS2\n英语：CET-6 545，IELTS 7.0');
  expect(r.skills.map((s) => s.name)).toEqual(['C++', 'Python', 'ROS2']);
  expect(r.languages[0]?.tests.map((x) => x.test)).toEqual(['cet6', 'ielts']);
  expect(r.papers).toHaveLength(1);
});
