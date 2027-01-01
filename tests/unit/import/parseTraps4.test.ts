// Resumes of kinds not tried before: two degrees abroad, gaps, part-time work, traditional characters. All made up.
import { describe, expect, it } from 'vitest';
import { draftToResume } from '../../../src/import/draft';
import { parseResume } from '../../../src/import/parse';
import type { TextLine } from '../../../src/import/extract/types';

const read = (text: string) => {
  const lines = text.trim().split('\n').map((l): TextLine => ({ text: l.trim().replace(/\s+/g, ' '), cells: l.trim().split(/\s{2,}/), page: 1, fontSize: 0 }));
  return draftToResume(parseResume(lines), { id: 'x', title: 'x', now: 1 });
};
const jobs = (text: string) => read(text).work.map((w) => [w.position, w.company, w.kind, w.description]);

describe('jobs', () => {
  it('reads a town and a state beside the employer as a place', () => {
    const r = read(`Erin Example
PROFESSIONAL EXPERIENCE
Northfield Capital LLP, London          Oct 2025 – Present
Analyst, Credit Research
- Built cash-flow models
First Example Bank, Columbus, OH          Jun 2023 – Aug 2023
Summer Analyst
- Automated a monthly report`);
    expect(r.work.map((w) => [w.company, w.position, w.city, w.kind])).toEqual([['Northfield Capital LLP', 'Analyst', 'London', 'full_time'], ['First Example Bank', 'Summer Analyst', 'Columbus', 'internship']]);
  });

  it('keeps what was done with the job above it when every date stands alone', () => {
    expect(jobs(`Sam Example
WORK HISTORY
Crew Member, Example Burgers, Footscray (casual)
November 2023 - current
Took orders, ran the fryer and closed the store twice a week.
Babysitter, private family
2021 - 2023`)).toEqual([['Crew Member', 'Example Burgers', 'part_time', 'Took orders, ran the fryer and closed the store twice a week.'], ['Babysitter', 'private family', 'full_time', '']]);
    expect(jobs(`Ana Example
EXPERIENCE
Career break (parental leave)
Jan 2022 - Dec 2022
Office Manager, Example Dental
Mar 2018 - Dec 2021
Ran the front desk and ordered stock.
Receptionist, Sample Clinic
Feb 2016 - Feb 2018`)).toEqual([['Office Manager', 'Example Dental', 'full_time', 'Ran the front desk and ordered stock.'], ['Receptionist', 'Sample Clinic', 'full_time', '']]);
  });

  it('takes a gap for no job, and 兼职经历 for part-time ones', () => {
    expect(jobs(`陆子安
工作经历
2023.03-2024.01  示例商贸有限公司  行政专员
2022.02-2023.02  家庭原因离职，照顾家人（空窗期）
2018.07-2022.01  样例物流有限公司  人事助理
兼职经历
2016.09-2018.06  示例奶茶店  店员`).map((j) => j.slice(0, 3))).toEqual([['行政专员', '示例商贸有限公司', 'full_time'], ['人事助理', '样例物流有限公司', 'full_time'], ['店员', '示例奶茶店', 'part_time']]);
  });

  it('keeps a short first point', () => {
    expect(jobs(`陈品妤
工作经历
示例软件股份有限公司 前端工程师 2023/08 - 至今
• 以 Vue 开发后台系统
• 导入单元测试`)[0]![3]).toBe('以 Vue 开发后台系统\n导入单元测试');
  });
});

describe('schooling', () => {
  it('keeps a year after the degree apart from the degree', () => {
    const r = read(`Priyanka Example
Education
PGCE Secondary Mathematics, University of Exampleton, 2016
PhD Applied Mathematics, Example University London, 2011 – 2015
Thesis: Waves in layered media
BSc (Hons) Mathematics, First Class, Example University, 2008 – 2011`);
    expect(r.education.map((e) => [e.school, e.degree, e.thesis])).toEqual([['University of Exampleton', null, ''], ['Example University London', 'phd', 'Waves in layered media'], ['Example University', 'bachelor', '']]);
  });

  it('takes a town abroad for no subject, and a state for no town', () => {
    const r = read(`沈予墨
教育经历
示例大学（University of Example） 墨尔本    信息技术硕士    2024.02-2026.01`);
    expect(r.education.map((e) => [e.major, e.city])).toEqual([['信息技术', '墨尔本']]);
    expect(read(`Erin Example
EDUCATION
Example State University, Ohio, USA          Aug 2020 – May 2024
BSc Economics`).education.map((e) => [e.major, e.city, e.country])).toEqual([['Economics', '', 'USA']]);
  });
});

describe('what belongs to which entry', () => {
  it('keeps the marks with the degree above them, not the school on the next line', () => {
    const r = read(`Liam Example
Education
Bachelor of Arts (Psychology and Linguistics)
Example University, Feb 2023 – Nov 2025
Distinction average (WAM 76)
Relevant units: Research Methods, Child Development
Year 12, Example Secondary College, 2022`);
    expect(r.education.map((e) => [e.school, e.averageMark, e.courses])).toEqual([['Example University', '76', 'Research Methods, Child Development'], ['Example Secondary College', '', '']]);
  });
  it('reads roles that have their month on a line below', () => {
    const r = read(`Liam Example
Volunteering
Example Food Bank – Volunteer
Mar 2024 – Present
Sort donations every second Saturday
University Orientation Leader
Feb 2024
Showed 40 first-year students around campus`);
    expect(r.campus.map((c) => [c.organization, c.role, c.description])).toEqual([['Example Food Bank', 'Volunteer', 'Sort donations every second Saturday'], ['', 'University Orientation Leader', 'Showed 40 first-year students around campus']]);
  });
  it('tells a newspaper from the part of it, and an 实习 from both', () => {
    expect(jobs(`程雨桐
实践经历
2025-03 至 2025-08    示例日报社    新媒体中心    编辑实习
撰写推文 60 余篇。`).map((j) => j.slice(0, 2))).toEqual([['编辑实习', '示例日报社']]);
  });
  it('lists no grant or review work as a paper or a prize', () => {
    const r = read(`宋知行
论文
1. Song Z., Wang X. Stable perovskite films. Example Journal, 2023.
2. Song Z. et al. Interface layers. Sample Letters, 2022.
专利
一种薄膜制备方法，ZL202110000000.0，第一发明人
基金项目
示例基金青年项目（主持，30 万元）
获奖
2023  示例省优秀博士论文
学术兼职
Example Journal 审稿人`);
    expect(r.papers.map((p) => p.title)).toEqual(['Stable perovskite films', 'Interface layers', '一种薄膜制备方法']);
    expect(r.awards).toHaveLength(1);
  });
  it('keeps every tool of a mixed line out of the certificates', () => {
    const r = read(`程雨桐
技能证书
普通话一级乙等  教师资格证（高中语文）
剪映、秀米、Photoshop`);
    expect(r.certificates.map((c) => c.name)).toEqual(['普通话一级乙等', '教师资格证（高中语文）']);
    expect(r.skills.map((k) => k.name)).toEqual(['剪映', '秀米', 'Photoshop']);
  });
});

describe('words beside a name', () => {
  it('keeps when and how well out of the school and the subject', () => {
    const r = read(`Aisha Example
EDUCATION
Bachelor of Engineering (Civil) (Honours Class 1), Example University of Harbourside, 2012 – 2015`);
    expect(r.education.map((e) => [e.school, e.major, e.honors])).toEqual([['Example University of Harbourside', 'Civil', 'Honours Class 1']]);
    expect(read(`Aisha Example
EDUCATION
Bachelor of Laws
Example University (current, expected 2029)`).education[0]!.school).toBe('Example University');
    expect(read(`何晓雯
教育经历
2016.09-2020.06    示例民族大学    英语    本科    辅修：法学`).education[0]!.minor).toBe('法学');
  });
  it('takes the line under someone self-employed for what they do', () => {
    expect(jobs(`Aisha Example
WORK EXPERIENCE
Tutor (self-employed) 2023 – present
English and Legal Studies for Years 9 to 12
Work experience student, Example Lawyers, June 2023 (1 week)
Filing and photocopying`).map((j) => [j[0], j[1], j[3]])).toEqual([['Tutor (self-employed)', '', 'English and Legal Studies for Years 9 to 12'], ['Work experience student', 'Example Lawyers', 'Filing and photocopying']]);
  });
  it('reads a course and who gave it, and the papers under them', () => {
    const r = read(`罗一凡
培训经历
2024.03-2024.08 示例数据训练营 数据分析
证书：CDA 一级`);
    expect(r.training.map((t) => [t.name, t.organization, t.description])).toEqual([['数据分析', '示例数据训练营', '']]);
    expect(r.certificates.map((c) => c.name)).toEqual(['CDA 一级']);
  });
});

describe('names, towns and headings', () => {
  it('takes the town someone lives in for no job and no subject', () => {
    const r = read(`Tom Example
12 Example Road, Sheffield, S1 2AB
Education
Example College, Sheffield — September 2022 to June 2024
BTEC Level 3 Diploma in Engineering
Work Experience
Example Garage, Sheffield — July 2023 to present
Saturday Assistant
Help with tyre changes and stock.
Example Primary School — June 2022
One-week work experience placement`);
    expect(r.education.map((e) => [e.school, e.major === 'Sheffield'])).toEqual([['Example College', false]]);
    expect(r.work.map((w) => [w.position, w.company, w.description])).toEqual([['Saturday Assistant', 'Example Garage', 'Help with tyre changes and stock.'], ['One-week work experience placement', 'Example Primary School', '']]);
  });
  it('takes a heading for no name', () => {
    const r = read(`白景行 / Jason Bai
北京 · 13800000151
教育
示例大学 | 计算机科学 | 本科 | 2017.09 – 2021.06
经历
后端开发工程师 | 示例云计算 | 2021.07 – 2022.04`);
    expect(r.basics.familyName + r.basics.givenName).toBe('白景行');
    expect(r.education.map((e) => e.school)).toEqual(['示例大学']);
    const she = read(`Dr Wei Example (she/her)
wei@example.com
EMPLOYMENT
2023 – present Lecturer, Example Institute`);
    expect([she.basics.givenName, she.basics.familyName]).toEqual(['Wei', 'Example']);
  });
});

describe('headings in other words', () => {
  it('ends the skills and the schooling where the jobs begin', () => {
    const r = read(`Olivia Example
CORE COMPETENCIES
Email marketing | Copywriting
PROFESSIONAL HISTORY
Marketing Manager
Example Outdoor Co., Austin, TX
2021 – Present
Run a team of three
EDUCATION
BS, Communications
Example State University, 2017`);
    expect(r.skills.map((k) => k.name)).toEqual(['Email marketing', 'Copywriting']);
    expect(r.work.map((w) => [w.position, w.company])).toEqual([['Marketing Manager', 'Example Outdoor Co.']]);
    expect(r.education.map((e) => [e.degree, e.major])).toEqual([['bachelor', 'Communications']]);
  });
  it('gives the last job nothing of the parts after it', () => {
    const r = read(`Grace Example
QUALIFICATIONS
Bachelor of Business – Example University – 2009
EMPLOYMENT SUMMARY
2010–2016: Function Coordinator, Sample Hotel
2009–2010: Working holiday, Canada
KEY ACHIEVEMENTS
Reduced staff turnover by half in two years
SKILLS
Rostering, Budgets
COMMUNITY INVOLVEMENT ROLES
Netball umpire`);
    expect(r.education).toHaveLength(1);
    expect(r.work.map((w) => [w.position, w.company, w.description])).toEqual([['Function Coordinator', 'Sample Hotel', ''], ['Working holiday', '', '']]);
    expect(r.skills.map((k) => k.name)).toEqual(['Rostering', 'Budgets']);
  });
});

describe('parts in words no form uses', () => {
  it('keeps what follows such a heading out of the schooling', () => {
    const r = read(`江宥蓁
女｜2002/05/14｜新北市
學歷
國立示例大學  資訊管理學系  2020/09 – 2024/06  學士
工讀經驗
示例書店  門市工讀生  2022/07 – 2023/06
社團經驗
吉他社  公關長  2021/09 – 2022/06
專題
校園二手書平台  2023/03 – 2023/12
駐點情況
示例小學  2021/03 – 2021/05`);
    expect(r.basics.birthDate).toBe('2002-05-14');
    expect(r.education.map((e) => e.school)).toEqual(['國立示例大學']);
    expect(r.work.map((w) => [w.position, w.company, w.kind])).toEqual([['門市工讀生', '示例書店', 'part_time']]);
    expect(r.campus.map((c) => [c.role, c.organization])).toEqual([['公關長', '吉他社']]);
    expect(r.projects.map((p) => p.name)).toEqual(['校園二手書平台']);
  });
  it('takes a state, a way of studying and a course code for what they are', () => {
    const r = read(`Jordan Example
Study
B.S. in Computer Science, Minor in Mathematics
Example College, Boston, MA                     May 2025
Bachelor of Design (part-time), Example Institute of Technology, 2020 – 2023
Experience
Teaching Assistant, CS 101, Example College                     Sep 2023 – May 2025
- Held weekly office hours`);
    expect(r.education.map((e) => e.major)).toEqual(['Computer Science', 'Design']);
    expect(r.work.map((w) => [w.position, w.company])).toEqual([['Teaching Assistant, CS 101', 'Example College']]);
  });
  it('reads papers cited without marks, and no grant as one', () => {
    const r = read(`梁思衡 博士
示例大学材料学院 博士后 | siheng@example.com
工作经历
2023.07-至今    示例大学材料学院    博士后（合作导师：吴某某 教授）
主持项目
1. 国家自然科学基金青年项目，固态电解质界面研究，30 万元，2025.01-2027.12
代表论文
1. Liang S., Wu X.* Solid electrolyte interfaces. Example Energy, 2024, 9, 100-110.
2. 梁思衡，周某某. 固态电池综述. 示例学报, 2022, 40(3): 1-12.`);
    expect(r.basics.familyName + r.basics.givenName).toBe('梁思衡');
    expect(r.work.map((w) => w.position)).toEqual(['博士后（合作导师：吴某某 教授）']);
    expect(r.papers.map((p) => [p.title, p.venue])).toEqual([['Solid electrolyte interfaces', 'Example Energy'], ['固态电池综述', '示例学报']]);
  });
  it('names the shop someone ran, and gives no post to a sentence', () => {
    expect(jobs(`郝建业
工作经历
2013.07—2016.02    个体经营    水果店`).map((j) => [j[0], j[1]])).toEqual([['个体经营', '水果店']]);
    expect(read(`Leilani Example
VOLUNTEERING
Example Food Bank, 2023 – present: packing and deliveries`).campus.map((c) => [c.organization, c.role])).toEqual([['Example Food Bank', '']]);
  });
});

describe('jobs under a break, and two parts under one heading', () => {
  it('gives each job the two lines over its dates', () => {
    expect(jobs(`Hannah Example
Experience
Career break – full-time parent
Feb 2020 – Dec 2025
Volunteer canteen manager at Example Primary School, 2023 – 2025
Office Administrator
Example Plumbing Supplies, Geelong
Mar 2014 – Jan 2020
• Payroll for 18 staff using MYOB
• Answered phones and booked jobs
Receptionist
Sample Dental, Ballarat
Jan 2011 – Feb 2014`).slice(1).map((j) => [j[0], j[1]])).toEqual([['Office Administrator', 'Example Plumbing Supplies'], ['Receptionist', 'Sample Dental']]);
  });
  it('reads 学历背景 and 获奖与荣誉, and a name with letters after it', () => {
    const r = read(`叶知秋
学历背景
2015.09 — 2019.06    示例民族大学    汉语言文学    文学学士
教学经历
2021.03 — 2021.06    示例附属中学    教育实习
获奖与荣誉
2023.12    校级优秀班主任`);
    expect(r.education.map((e) => e.school)).toEqual(['示例民族大学']);
    expect(r.work.map((w) => w.description)).toEqual(['']);
    expect(r.awards.map((a) => a.name)).toEqual(['校级优秀班主任']);
    const n = read(`MARIA EXAMPLE, RN, BSN
Phoenix, AZ 85001 | (602) 555-0281 | maria@example.com`);
    expect([n.basics.givenName, n.basics.familyName]).toEqual(['Maria', 'Example']);
  });
});

describe('letters, grades and towns', () => {
  it('reads letters after the subject, and takes a grade for no subject', () => {
    const r = read(`陆思齐 (Siqi Lu)
siqi@example.com
教育背景
University College Example    经济学 BSc    2023.09 - 2026.06（预计）
示例外国语学校    A-Level    2021.09 - 2023.06
数学 A*，进阶数学 A，经济 A
活动经历
中国学生学者联谊会    宣传部成员    2023.10 - 2024.06`);
    expect(r.basics.familyName + r.basics.givenName).toBe('陆思齐');
    expect(r.education.map((e) => [e.degree, e.major])).toEqual([['bachelor', '经济学'], ['high_school', '']]);
    expect(r.campus.map((c) => c.organization)).toEqual(['中国学生学者联谊会']);
  });
  it('knows Seattle from Perth, and keeps a half-done certificate whole', () => {
    const us = read(`Taylor Example
Seattle, WA | taylor@example.com
EXPERIENCE
Product Manager, Sample Bank — Charlotte, NC
2018–2021`);
    expect([us.contact.address.country, us.contact.phoneCountryCode]).toEqual(['United States', '+1']);
    expect(read(`Marco Example
Fremantle, WA | marco@example.com`).contact.address.country).toBe('Australia');
    expect(read(`谭雨桐
技能证书
初级会计师；CPA 已过会计、税法`).certificates.map((c) => c.name)).toEqual(['初级会计师', 'CPA 已过会计、税法']);
  });
});

describe('people who work for themselves, and commissions', () => {
  it('gives a freelance writer a post, no employer and what they wrote', () => {
    expect(jobs(`顾南枝
工作经历
自由撰稿人                         2022.06 至今
为多家媒体供稿，题材为城市与人
《示例周刊》  编辑、记者             2018.07 至 2022.05
- 负责人物栏目选题与编辑`).map((j) => [j[0], j[1], j[3]])).toEqual([['自由撰稿人', '', '为多家媒体供稿，题材为城市与人'], ['编辑、记者', '《示例周刊》', '负责人物栏目选题与编辑']]);
  });
  it('takes a commission for a place, and 英语及计算机 for no prize', () => {
    const r = read(`许嘉禾
实践经历
2021.07 – 2021.09  示例省发展和改革委员会  见习生
获奖情况
2022.10  研究生国家奖学金
英语及计算机
英语六级 545 分；计算机二级（MS Office）`);
    expect(r.campus.map((c) => [c.organization, c.role])).toEqual([['示例省发展和改革委员会', '见习生']]);
    expect(r.awards.map((a) => a.name)).toEqual(['研究生国家奖学金']);
    expect(r.certificates.map((c) => c.name)).toEqual(['计算机二级（MS Office）']);
  });
  it('reads a degree over the school with its dates, and a British number with its (0)', () => {
    const r = read(`Tomas Example
tomas@example.com | +44 (0)7700 900371
Education
PhD Robotics (expected September 2026)
University of Exampleburgh, 2022 – present
MEng Mechanical Engineering, First Class
University of Sampleshire, 2017 – 2022`);
    expect(r.education.map((e) => [e.degree, e.major, e.school, e.startDate])).toEqual([['phd', 'Robotics', 'University of Exampleburgh', '2022-01'], ['master', 'Mechanical Engineering', 'University of Sampleshire', '2017-01']]);
    expect([r.contact.phoneCountryCode, r.contact.phone]).toEqual(['+44', '7700900371']);
  });
});

describe('lines of short things', () => {
  it('parts what a dot stands between', () => {
    const r = read(`姜予安
工作经历
示例家居旗舰店 · 天猫运营主管 · 2022/06-2025/09
店铺年销从 800 万做到 2300 万；
教育经历
示例商学院 · 电子商务 · 本科 · 2016/09-2020/06`);
    expect(r.work.map((w) => [w.position, w.company])).toEqual([['天猫运营主管', '示例家居旗舰店']]);
    expect(r.education.map((e) => [e.school, e.major, e.degree])).toEqual([['示例商学院', '电子商务', 'bachelor']]);
  });
  it('starts a job at a long line of names and dates, and takes a year or a town for no subject', () => {
    const r = read(`Linh Example
EDUCATION
Bachelor of Nursing (Year 2 of 3)
Example University Melbourne, Feb 2024 – Nov 2026
High School Diploma
Example High School, Hanoi, Vietnam, 2020 – 2023
WORK EXPERIENCE
Wait staff (casual), Example Noodle House, Footscray, Mar 2024 – present
• Take orders and handle EFTPOS
Shop assistant, family business, Hanoi, 2021 – 2023
• Served customers and restocked`);
    expect(r.education.map((e) => [e.degree, e.major])).toEqual([['bachelor', 'Nursing'], ['high_school', '']]);
    expect(r.work.map((w) => [w.position, w.company, w.description])).toEqual([['Wait staff', 'Example Noodle House', 'Take orders and handle EFTPOS'], ['Shop assistant', 'family business', 'Served customers and restocked']]);
  });
});

describe('short headings after a list', () => {
  it('ends the patents at 培训, and the skills at 英语', () => {
    const r = read(`邓启航
专利
一种压铸冷却装置（实用新型，第二发明人）
培训
2022.05  六西格玛绿带培训  示例咨询公司
技能
AutoCAD、UG、Minitab
英语
CET-4，能阅读图纸及技术资料`);
    expect(r.papers.map((p) => p.title)).toEqual(['一种压铸冷却装置']);
    expect(r.training.map((t) => t.name)).toEqual(['六西格玛绿带培训']);
    expect(r.skills.map((k) => k.name)).toEqual(['AutoCAD', 'UG', 'Minitab']);
  });
  it('takes the years before a prize for no part of its name, and NCEA for no subject', () => {
    expect(read(`胡青禾
荣誉
2025 全国大学生电子设计竞赛省级一等奖
2023、2024 校一等奖学金`).awards.map((a) => a.name)).toEqual(['全国大学生电子设计竞赛省级一等奖', '校一等奖学金']);
    const r = read(`Wiremu Example
School
Example Boys' High School 2020 – 2024
NCEA Level 2 (Merit), NCEA Level 3
Work
Labourer, Sample Builders, 2024 – 2025
Paper run, 2019 – 2021`);
    expect(r.education.map((e) => [e.degree, e.major])).toEqual([['high_school', '']]);
    expect(r.work.map((w) => [w.position, w.company])).toEqual([['Labourer', 'Sample Builders'], ['Paper run', '']]);
  });
});

describe('jobs written with labels, and what is no job', () => {
  it('reads Employer:, Position: and Duties:', () => {
    expect(jobs(`Sione Example
EMPLOYMENT
Dates: 05/2021 – current
Employer: Example Care Services
Position: Disability Support Worker
Duties: personal care, community access
Dates: 02/2018 – 04/2021
Employer: Sample Security Pty Ltd
Position: Security Officer`).map((j) => [j[0], j[1], j[3]])).toEqual([['Disability Support Worker', 'Example Care Services', 'personal care, community access'], ['Security Officer', 'Sample Security Pty Ltd', '']]);
  });
  it('leaves a stretch between out, and parts two holiday jobs', () => {
    expect(jobs(`钟书遥
工作经历
示例咨询 用户研究实习生 2023.12-2024.02
2022.01-2022.08 间隔期，准备雅思与申请`).map((j) => j[1])).toEqual(['示例咨询']);
    expect(jobs(`林小满
兼职经历
奶茶店店员 2025年7月-8月
示例超市 促销员 2025年寒假
想找周末兼职`).map((j) => [j[0], j[1]])).toEqual([['奶茶店店员', ''], ['促销员', '示例超市']]);
  });
  it('reads papers by people named in full, and ends them at the internships', () => {
    const r = read(`Zhou Example
SELECTED PUBLICATIONS
[1] Zhou Example, Sample Li. Sparse Maps for Fast Planning. ICEX 2025 (Oral).
[2] A. Other, Zhou Example. Learning to Dock. IEEE Transactions on Examples, 2024.
RESEARCH INTERNSHIPS
Example AI Lab, Beijing, Research Intern, 2024.06 - 2024.12`);
    expect(r.papers.map((p) => [p.title, p.venue])).toEqual([['Sparse Maps for Fast Planning', 'ICEX'], ['Learning to Dock', 'IEEE Transactions on Examples']]);
    expect(r.work.map((w) => [w.position, w.company])).toEqual([['Research Intern', 'Example AI Lab']]);
  });
});

describe('two languages, slashes and years at home', () => {
  it('keeps the language the file is in', () => {
    const r = read(`Grace Shen 沈若兰
Work Experience 工作经历
Sample Auto Parts Co., Ltd.          2016.07 – 2020.04
Senior Buyer 高级采购
- Managed 45 suppliers and wrote the yearly plan for packaging
Education 教育背景
Example University of Foreign Languages 示例外国语大学          2012.09 – 2016.06
BA in English 英语 学士`);
    expect(r.basics.familyName + r.basics.givenName).toBe('沈若兰');
    expect(r.work.map((w) => w.position)).toEqual(['Senior Buyer']);
    expect(r.education.map((e) => [e.school, e.major])).toEqual([['Example University of Foreign Languages', 'English']]);
    expect(jobs(`沈若兰
工作经历
2020.05-2024.06  示例科技有限公司  Google Cloud 架构师`).map((j) => j[0])).toEqual(['Google Cloud 架构师']);
  });
  it('parts what a slash stands between', () => {
    const r = read(`贺子谦
工作经历
示例出行 / 高级产品经理 / 2022 - 至今
学历
示例大学 / 工商管理 / 本科 / 2016 - 2020`);
    expect(r.work.map((w) => [w.position, w.company])).toEqual([['高级产品经理', '示例出行']]);
    expect(r.education.map((e) => [e.school, e.major, e.degree])).toEqual([['示例大学', '工商管理', 'bachelor']]);
  });
  it('takes years at home and a language course for no job, and voluntary work for none either', () => {
    const r = read(`Janet Example
Employment History
2010 – 2023 Teaching Assistant, Example Primary School, Leeds
2001 – 2010 At home raising a family
1996 – 2001 Bank Clerk, Sample Building Society, Leeds
Voluntary work
2024 – present Helpline listener, Example Listening Service`);
    expect(r.work.map((w) => w.position)).toEqual(['Teaching Assistant', 'Bank Clerk']);
    expect(r.campus.map((c) => [c.role, c.organization])).toEqual([['Helpline listener', 'Example Listening Service']]);
  });
  it('gives up at once on a run of capitals that is no citation', () => {
    const at = performance.now();
    read(`Zhou Example
Publications
${Array.from({ length: 200 }, () => 'Example').join(' ')}
${Array.from({ length: 60 }, () => 'Example').join(' ')}`);
    expect(performance.now() - at).toBeLessThan(2000);
  });
});

describe('a course and its school on one line, and summers', () => {
  it('keeps two one-line schools apart, whichever comes first', () => {
    const r = read(`Bethany Example
Education
CIPD Level 3, Example College, 2022
BA History (2:1), Example University of Wales, 2016 – 2019`);
    expect(r.education.map((e) => [e.school, e.major, e.endDate, e.honors])).toEqual([['Example College', 'CIPD Level 3', '2022-12', ''], ['Example University of Wales', 'History', '2019-12', '2:1']]);
  });
  it('reads "Summers 2022 and 2023" as the dates of a job', () => {
    const r = read(`Marcus Example
marcus@example.com | (404) 555-0601 | Atlanta, GA
Experience
Example Credit Union, Atlanta, GA
Teller (Part-time), August 2024 – Present
• Balance a drawer daily
Sample Pool Club, Decatur, GA
Lifeguard, Summers 2022 and 2023`);
    expect(r.work.map((w) => [w.position, w.company, w.startDate, w.endDate])).toEqual([['Teller', 'Example Credit Union', '2024-08', null], ['Lifeguard', 'Sample Pool Club', '2022-01', '2023-12']]);
  });
  it('takes the town in brackets out of the wanted job', () => {
    const r = read(`陶思远
求职意向：客服主管（成都）`);
    expect([r.jobIntention.positions, r.jobIntention.cities]).toEqual([['客服主管'], ['成都']]);
  });
});

describe('certificates after a job, letters after a name, and wards', () => {
  it('ends the last job at 证书：', () => {
    const r = read(`范文清
工作经历：
2017年7月—2020年2月　示例会计师事务所　审计员
证书：中级会计师、初级审计师`);
    expect(r.work.map((w) => w.description)).toEqual(['']);
    expect(r.certificates.map((c) => c.name)).toEqual(['中级会计师', '初级审计师']);
  });
  it('reads a nurse with RN after the name, in a ward of a hospital', () => {
    const r = read(`Fiona Example RN
Mobile: 07700 900641
Career History
Sept 2012 – Feb 2018: Staff Nurse, A&E, Sample General Hospital`);
    expect([r.basics.givenName, r.basics.familyName]).toEqual(['Fiona', 'Example']);
    expect(r.work.map((w) => [w.position, w.company, w.department])).toEqual([['Staff Nurse', 'Sample General Hospital', 'A&E']]);
  });
  it('parts a project from the role after its dot', () => {
    const r = read(`卫清和
项目经历
订单中台 · 负责人 · 2024.03 - 2024.09
- 首屏时间从 3.2s 降到 1.1s`);
    expect(r.projects.map((p) => [p.name, p.role])).toEqual([['订单中台', '负责人']]);
  });
});

describe('labels by turns, years in brackets, and posts with no date', () => {
  it('reads a line of labels and values with spaces between', () => {
    const r = read(`简 历
姓名 梁若溪 性别 女 出生年月 1998.11
电话 13800000651 邮箱 ruoxi@example.com
规培经历
2021.09-2024.06 示例大学附属医院 内科住院医师`);
    expect([r.basics.familyName, r.basics.givenName, r.basics.birthDate, r.contact.phone]).toEqual(['梁', '若溪', '1998-11', '13800000651']);
    expect(r.work.map((w) => [w.company, w.position])).toEqual([['示例大学附属医院', '内科住院医师']]);
  });
  it('keeps what stands after the years out of the school', () => {
    const r = read(`Oluwaseun Example
Qualifications
MA Public Policy, Example University London (2020-2022, part-time) Merit
BSc Politics, University of Examplebridge (2016-2019) 2:1`);
    expect(r.education.map((e) => [e.school, e.honors])).toEqual([['Example University London', 'Merit'], ['University of Examplebridge', '2:1']]);
  });
  it('takes no state for a subject and no second post for the role in the first', () => {
    const r = read(`Tyler Example
Boise, ID | 208-555-0661 | tyler@example.com
EDUCATION
Example High School, Boise, ID
Expected graduation June 2027 | GPA 3.4
ACTIVITIES
Varsity Soccer, 2024 – present
Food bank volunteer, 30 hours`);
    expect(r.education.map((e) => [e.school, e.major])).toEqual([['Example High School', '']]);
    expect(r.campus.map((c) => [c.organization, c.role])).toEqual([['Varsity Soccer', ''], ['', 'Food bank volunteer']]);
  });
  it('knows 职历 and 修士', () => {
    const r = read(`郁千帆
学历
2019.04～2021.03 示例大学大学院（日本东京） 日语教育 修士
职历
2021.05～现在 示例信息技术（大连）有限公司 日语翻译兼项目助理`);
    expect(r.education.map((e) => e.degree)).toEqual(['master']);
    expect(r.work.map((w) => w.company)).toEqual(['示例信息技术（大连）有限公司']);
  });
});

describe('told as one would say it, and employers over titles', () => {
  it('reads jobs under Career Overview, and an employer with its town over a title', () => {
    expect(jobs(`Mei Example
CAREER OVERVIEW
APS5 Program Officer, Department of Examples | Feb 2022 - present
* Managed 30 grant agreements worth $4.2 million
APS4 Service Officer, Services Example | July 2019 - Jan 2022`).map((j) => [j[0], j[1]])).toEqual([['APS5 Program Officer', 'Department of Examples'], ['APS4 Service Officer', 'Services Example']]);
    expect(jobs(`Aisha Example
Experience
Example Robotics          Austin, TX
Software Engineering Intern          May 2025 – Aug 2025
• Cut simulation time by 30% with caching in C++
Example University at Austin          Austin, TX
Undergraduate Teaching Assistant, Data Structures          Jan 2025 – May 2025
• Held weekly office hours for 60 students`).map((j) => [j[0], j[1]])).toEqual([['Software Engineering Intern', 'Example Robotics'], ['Undergraduate Teaching Assistant', 'Example University at Austin']]);
  });
  it('reads 我叫, 在…做… and 学历 with no headings of the usual kind', () => {
    const r = read(`我叫梅晓，99年的，现在在杭州
手机 13800000731
之前的经历
2022年6月到2024年3月 在示例传媒做场控，后来转运营
2024年4月到现在 示例优选（直播电商） 直播运营
学历 示例职业学院 大专 电子商务 2018-2021`);
    expect(r.basics.familyName + r.basics.givenName).toBe('梅晓');
    expect(r.work.map((w) => [w.company, w.position])).toEqual([['示例传媒', '场控'], ['示例优选（直播电商）', '直播运营']]);
    expect(r.education.map((e) => [e.school, e.major])).toEqual([['示例职业学院', '电子商务']]);
  });
  it('keeps the points, the department and both schools where each has its town beside it', () => {
    const r = read(`林疏桐
教育背景
示例金融大学 Example University of Finance          上海
金融硕士 Master of Finance          2024.09 – 2026.06
• GPA 3.8/4.0（前10%）
示例外国语大学          北京
经济学学士，英语双学位          2020.09 – 2024.06
实习经历
示例证券股份有限公司          上海
投资银行部 实习生          2025.06 – 2025.09
• 参与一单 IPO 的底稿整理与行业研究`);
    expect(r.education.map((e) => [e.school, e.major])).toEqual([['示例金融大学', '金融'], ['示例外国语大学', '经济学']]);
    expect(r.work.map((w) => [w.company, w.department, w.position, w.description])).toEqual([['示例证券股份有限公司', '投资银行部', '实习生', '参与一单 IPO 的底稿整理与行业研究']]);
  });
  it('reads 部队服役, and papers held after the last job', () => {
    const r = read(`程大勇
工作经历
2005年12月至2010年12月 在部队服役
2019年6月至今 示例商场 安保主管
有保安员证、消防设施操作员证`);
    expect(r.work.map((w) => [w.company, w.position, w.description])).toEqual([['部队', '服役', ''], ['示例商场', '安保主管', '']]);
    expect(r.certificates.map((c) => c.name)).toEqual(['保安员证', '消防设施操作员证']);
  });
  it('reads semesters, a research degree, a prize over years, and the town beside a school', () => {
    const r = read(`Dr Wen Example
Academic Qualifications
MSc (Research), Example University, 2020
Example Academy, Hull (2010 – 2015)
Teaching Experience
Casual Tutor, BIOL1001, Example University, Sem 1 2022 – Sem 2 2024
Lab Demonstrator, Example University, 2021
Awards
Research Training Scholarship (2021–2024)`);
    expect(r.education.map((e) => [e.school, e.major, e.city])).toEqual([['Example University', '', ''], ['Example Academy', '', 'Hull']]);
    expect(r.work.map((w) => [w.position, w.company])).toEqual([['Casual Tutor, BIOL1001', 'Example University'], ['Lab Demonstrator', 'Example University']]);
    expect(r.awards.map((a) => a.name)).toEqual(['Research Training Scholarship']);
  });
});

describe('labels on lines of their own under the last job, and what a dash parts', () => {
  it('reads contact details between dashes, and Certificates:, Study:, Languages: and Visa: after a job', () => {
    const r = read(`LUCA EXAMPLE
Fitzroy, VIC 3065 - 0400 000 821 - luca@example.com
Work experience:
Example Wine Bar, Fitzroy (Bartender) - Oct 2023 to now
Certificates: RSA, Food Handling
Study: Diploma of Hospitality Management, Example Institute Melbourne (2023 - 2025)
Languages: Italian (mother tongue)
Visa: Student visa until March 2026`);
    expect([r.contact.phone, r.contact.address.city, r.workRights.status, r.workRights.visaExpiry]).toEqual(['0400000821', 'Fitzroy', 'student_visa', '2026-03']);
    expect(r.work.map((w) => [w.position, w.company, w.description])).toEqual([['Bartender', 'Example Wine Bar', '']]);
    expect(r.education.map((e) => [e.school, e.major])).toEqual([['Example Institute Melbourne', 'Hospitality Management']]);
    expect(r.certificates.map((c) => c.name)).toEqual(['RSA', 'Food Handling']);
  });
  it('reads a level in brackets after the school, and a name with commas after it', () => {
    const r = read(`俞小满，女，2001年出生，身高 168cm
【教育】
示例航空学校（中专）空中乘务 2017.09-2020.06`);
    expect([r.basics.familyName, r.basics.givenName]).toEqual(['俞', '小满']);
    expect(r.education.map((e) => [e.school, e.major])).toEqual([['示例航空学校', '空中乘务']]);
  });
  it('ends prizes at 英语水平 and jobs at Positions of Responsibility', () => {
    const r = read(`Hannah Example
EXPERIENCE
Sample Cinema          Sep 2021 – Jun 2023
Customer Assistant
POSITIONS OF RESPONSIBILITY
Treasurer, Netball Society (2022 – 2023)`);
    expect(r.work.map((w) => w.company)).toEqual(['Sample Cinema']);
    expect(r.campus.map((c) => [c.role, c.organization])).toEqual([['Treasurer', 'Netball Society']]);
    expect(read(`沈砚秋
四、获奖情况
2023 国家奖学金
五、英语水平
CET-6：540`).awards.map((a) => a.name)).toEqual(['国家奖学金']);
  });
  it('gives up at once on a long run of 证', () => {
    const at = performance.now();
    read(`程大勇
工作经历
2019年6月至今 示例商场 安保主管
有${'甲乙证和丙丁证及'.repeat(60)}完`);
    expect(performance.now() - at).toBeLessThan(2000);
  });
});

describe('labels with no colons, and names beside them', () => {
  it('reads 姓    名  闻人语    性    别  女', () => {
    const r = read(`个 人 简 历
姓    名  闻人语    性    别  女
出生日期  1996-11-02    民    族  回族
毕业院校  示例财经学院    专    业  金融学
学    历  本科    毕业时间  2018年6月
工作经历
2021年9月至今  示例银行示例分行  大堂经理`);
    expect([r.basics.familyName, r.basics.givenName, r.basics.gender, r.basics.birthDate, r.basics.ethnicity]).toEqual(['闻人', '语', 'female', '1996-11-02', '回族']);
    expect(r.education.map((e) => [e.school, e.major])).toEqual([['示例财经学院', '金融学']]);
  });
  it('takes no heading for a name, and reads a name with letters after a comma or with its Cantonese spelling', () => {
    const hk = read(`陳樂怡 CHAN Lok Yi
教育程度
2015 – 2021　示例中學　香港中學文憑考試（中文5、英文5*、數學4）`);
    expect([hk.basics.familyName, hk.basics.givenName, hk.education[0]?.degree, hk.education[0]?.major]).toEqual(['陳', '樂怡', 'high_school', '']);
    const us = read(`RENEE EXAMPLE, MSW
LICENSES
Licensed Social Worker (LSW), Ohio, #S.0000000
VOLUNTEER
Board Member, Example Food Pantry, 2020–Present`);
    expect([us.basics.givenName, us.basics.familyName]).toEqual(['Renee', 'Example']);
    expect(us.certificates).toHaveLength(1);
    expect(us.campus.map((c) => [c.role, c.organization])).toEqual([['Board Member', 'Example Food Pantry']]);
  });
  it('reads jobs under "Now" and "Before", and gives no Australian code to someone with no phone', () => {
    const r = read(`Leo Zhuang
hi@leozhuang.example | Shanghai
Now
Founding Engineer @ Example Notes (2024.06 - Now)
- Built a sync engine in Rust
Before
Software Engineer @ Sample Cloud (2021.07 - 2024.05)
Education
Example Jiaotong University, B.Eng. Software Engineering, 2017 - 2021`);
    expect(r.work.map((w) => [w.position, w.company])).toEqual([['Founding Engineer', 'Example Notes'], ['Software Engineer', 'Sample Cloud']]);
    expect(r.contact.phoneCountryCode).toBe('');
  });
});

describe('schools with one date and with two', () => {
  it('parts them, whichever way each is dated', () => {
    const r = read(`Jordan Example
Education
Example College, Boston, MA                     May 2025
B.S. in Computer Science
Sample University, Austin, TX                     Aug 2018 – May 2021
B.A. in History`);
    expect(r.education.map((e) => [e.school, e.major, e.startDate, e.endDate])).toEqual([['Example College', 'Computer Science', '', '2025-05'], ['Sample University', 'History', '2018-08', '2021-05']]);
  });
});

describe('a resume in traditional characters', () => {
  const r = read(`陳品妤
手機：0912-345-678
地址：新北市板橋區範例路 10 號
學歷
範例科技大學 資訊管理系 學士 2019/09 - 2023/06
工作經歷
範例軟體股份有限公司 前端工程師 2023/08 - 至今
• 以 Vue 開發後台系統
語言能力
英文：TOEIC 865
日文：N3`);
  it('is read whole, and stays as it was written', () => {
    expect(r.education.map((e) => [e.school, e.degree, e.major])).toEqual([['範例科技大學', 'bachelor', '資訊管理系']]);
    expect(r.work.map((w) => [w.company, w.position, w.description])).toEqual([['範例軟體股份有限公司', '前端工程師', '以 Vue 開發後台系統']]);
    expect(r.basics.familyName + r.basics.givenName).toBe('陳品妤');
  });
  it('knows a number in Taiwan, and lists English once', () => {
    expect([r.contact.phoneCountryCode, r.contact.phone]).toEqual(['+886', '0912345678']);
    expect(r.languages).toHaveLength(2);
  });
});

it('starts a new role at school at each date', () => {
  expect(read(`周小禾
在校经历
2023.09-2024.06  学生会宣传部  副部长
组织迎新晚会的海报与推文
2023.07  三下乡社会实践  队员`).campus.map((c) => [c.organization, c.role, c.description])).toEqual([['学生会宣传部', '副部长', '组织迎新晚会的海报与推文'], ['三下乡社会实践', '队员', '']]);
});

describe('a year in front, and lines with labels after the last job', () => {
  it('keeps two schools apart when the first has one year in front of it', () => {
    const r = read('Maria Example\nQUALIFICATIONS\n2021 Diploma of Nursing, Example Institute\n2013-2017 Bachelor of Science in Nursing, Example University of Manila');
    expect(r.education.map((e) => [e.school, e.degree, e.startDate, e.endDate])).toEqual([
      ['Example Institute', 'associate', '', '2021-12'],
      ['Example University of Manila', 'bachelor', '2013-01', '2017-12'],
    ]);
  });
  it('reads 文化程度, 奖励 and 证件 for themselves, and not as duties of the last job', () => {
    const r = read('赵铁柱\n手机 13700000002\n2014.9—2022.9 在某部队服役，历任战士、班长\n2022.10—至今 示例物流有限公司 仓储主管\n文化程度：大专（2020年自考，示例开放大学 行政管理）\n奖励：2019年三等功一次\n证件：退役军人证、叉车证');
    expect(r.education.map((e) => [e.school, e.degree, e.major])).toEqual([['示例开放大学', 'associate', '行政管理']]);
    expect(r.work.map((w) => [w.company, w.position, w.description])).toEqual([['某部队', '服役', expect.any(String)], ['示例物流有限公司', '仓储主管', '']]);
    expect(r.certificates.map((c) => c.name)).toEqual(['退役军人证', '叉车证']);
  });
  it('takes no number of an identity card for a certificate', () => {
    const r = read('赵铁柱\n手机 13700000002\n工作经历\n2022.10—至今 示例物流有限公司 仓储主管\n证件：身份证 000000200001010000');
    expect(r.certificates).toEqual([]);
  });
  it('knows a round of deliveries for the job, and the city of an industrial park', () => {
    const r = read('Priya Example\nExperience\nNewspaper delivery - Example News - Jan 2025 to now');
    expect([r.work[0]!.company, r.work[0]!.position]).toEqual(['Example News', 'Newspaper delivery']);
    expect(read('王小满\n现居：苏州工业园区').contact.address).toMatchObject({ city: '苏州', district: '工业园区' });
  });
});
