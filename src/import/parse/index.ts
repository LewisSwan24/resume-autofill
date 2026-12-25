// Lines of a resume to a draft for the applicant to check. Pure: no DOM, no storage, no network.
import { toSimplified } from '../../dictionary/normalize';
import { matchSection } from '../../dictionary/sections';
import type { SectionKey } from '../../schema/fieldKeys';
import type { TextLine } from '../extract/types';
import { cleanLines } from './clean';
import { degreeIn } from './entries';
import { isEmail, phoneUnderLabel, readFormats, readLabels } from './contact';
import { BULLET, PAPERS_GROUP, SCHOOL_WORDS, blocksOf, SAYS_A_SKILL, courseLine, entryStartedBy, joined, readEducation, readJobs, readLanguages, readProjects, readSkills } from './entries';
import { JOB_END, isWish, wishesAfter, nameAfterSideColumn, addressInChina, readAddress, readBareFacts, readStart, readTown, readWantedJob, readWantedPay } from './head';
import { findDate, findDateRange } from './dates';
import { readLanguageTests } from './languageTests';
import { readAwards, readCampus, readCertificates, readPapers, readTraining } from './lists';
import { namesTool } from '../../tailor/keywords';
import { usesWideMarks, withWideMarks } from './marks';
import type { Draft, DraftField } from './types';

export type { Certainty, Draft, DraftField } from './types';

const MAX_HEADING_CHARS = 30;
const MIN_HEADING_CONFIDENCE = 0.9;
const NOT_A_NAME = /(?:简历|履历|resume|curriculum vitae|\bcv\b)/i;

type Heading = SectionKey | 'other_people' | 'hobbies' | 'summary' | 'courses' | 'course_projects';

/** 【教育背景】, 一、教育背景, ■ 教育背景, —— 教育背景 ——: the words of a heading without what dresses it. */
const undressed = (raw: string): string =>
  raw
    .trim()
    .replace(/^[【〖[「『《<■◆◇●▍▎▌▋█►▶★☆※|#\s]+|[】〗\]」』》>■◆◇●▍▎▌▋█◀◄★☆※|#\s]+$/g, '')
    .replace(/^[-–—=_]{1,}\s*(.+?)\s*[-–—=_]{1,}$/, '$1')
    .replace(/^(?:[一二三四五六七八九十]{1,3}|\d{1,2})\s*[、.．)）]\s*(?=\D)/, '')
    .replace(/[：:]$/, '')
    .trim();

/** Headings resumes use and forms do not. */
const RESUME_HEADINGS: readonly (readonly [Heading, RegExp])[] = [
  ['education', /^(?:求学|受教育)(?:经历|背景)$|^(?:school|schooling|schools|secondary (?:school|education|schooling)|high school|trade training|tertiary education|studies)$/i],
  ['work', /^(?:从业|任职|工作(?:与|和|及|\/)?实习|实习(?:与|和|及|\/)?工作)(?:经历|经验)$|^(?:teaching|industry|retail|hospitality|clinical|customer service|management|consulting|freelance|paid|casual|legal|military|other professional|other work) experience$|^(?:work|professional) experience (?:and|&|\/) internships?$|^experience (?:and|&) internships?$/i],
  ['work', /^(?:(?:academic|research|professional) )?appointments$|^positions held$/i],
  // Read by nobody, and no paper or prize either.
  ['other', /^(?:availability|work availability|teaching|research interests|supervision|(?:academic|professional) service|peer review)$/i],
  ['internship', /^实习(?:(?:与|和|及)?(?:社会)?实践(?:经历|经验)?|工作)$/],
  ['projects', /^(?:项目(?:\/|与|和|及)(?:科研|研究)|科研(?:\/|与|和|及)项目)(?:经历|经验)$|^(?:项目实践|实践项目|竞赛项目|个人项目|开源项目|开源贡献)$|^(?:side projects?|open[- ]source(?: (?:projects|contributions|work))?|projects? (?:and|&) research)$/i],
  ['papers', /^(?:科研|学术|发表)?论文(?:发表|成果|情况)?$|^(?:发表文章|论文与专利|论文专利)$/],
  ['certificates', /^(?:执业|从业|职业)(?:资格|资质)$|^(?:registrations?|licen[cs]es|training) (?:and|&) certificates?$/i],
  ['training', /^(?:(?:continuing )?professional development|continuing education|short courses|courses (?:and|&) training)$/i],
  ['papers', /^(?:publications?|papers|patents) (?:and|&) (?:patents|publications?|presentations|conferences|talks)$/i],
  ['campus', /^(?:在校任职|学校任职|社团活动|社团与志愿|学生活动|班级任职)(?:经历)?$|^(?:leadership|leadership experience|activities|clubs (?:and|&) societies|societies (?:and|&) clubs|student leadership|campus involvement|community|speaking (?:and|&) community|community (?:and|&) (?:speaking|leadership|volunteering)|leadership (?:and|&) (?:volunteering|involvement|community)|volunteer(?:ing)? (?:and|&) (?:leadership|activities|community)|extra-?curricular (?:involvement|experience))$/i],
  ['awards', /^(?:奖学金|获奖荣誉|荣誉获奖|奖项|荣誉|所获奖项|奖励|获奖)$|^(?:honou?rs|awards|scholarships|achievements|prizes)(?:,? (?:and|&) (?:honou?rs|awards|scholarships|achievements|prizes|recognition))?$/i],
  ['awards', /^(?:grants?|fellowships?|funding)(?: (?:and|&) (?:grants?|funding|awards|fellowships))?$/i],
  ['certificates', /^(?:registrations?|memberships?|credentials|accreditations?|affiliations)(?:,? (?:and|&) (?:licen[cs]es|registrations?|memberships?|certifications?|affiliations|credentials))?$|^licen[cs]es (?:and|&) registrations?$|^professional (?:registrations?|memberships?|affiliations)$/i],
  ['certificates', /^(?:tickets|licen[cs]es) (?:and|&) (?:licen[cs]es|tickets|checks)$/i],
  ['skills', /^(?:掌握技能|技能水平|技能与工具|工具与技能|专业技能与工具)$|^(?:technical skills|skills|key skills) (?:and|&) (?:tools|technologies|software|expertise|competenc(?:y|ies)|interests)$|^(?:technical expertise|technical proficienc(?:y|ies)|skills summary|summary of skills|areas of expertise|tools (?:and|&) technologies)$/i],
  ['languages', /^语言$/],
  ['summary', /^(?:个人优势|核心优势|自我总结|个人概述|个人介绍|关于我|优势亮点|个人亮点|个人特点|个人特色|我的优势)$|^(?:profile summary|summary of qualifications|executive summary|personal summary|career overview)$/i],
  ['hobbies', /^(?:特长爱好|兴趣(?:与|和|及)特长|爱好(?:与|和|及)特长|个人特长|特长)$|^(?:activities (?:and|&) interests|personal interests|outside (?:of )?work)$/i],
];

/** "High Risk Work Licence (LF)", "White Card" among the courses: a licence, and no degree. */
const LICENCE = /^(?!.*\b(?:bachelor|master|diploma|certificate (?:i{1,3}|iv|[1-4]))\b)(?:[^.]{0,40}\b(?:licen[cs]e|white card|blue card|working with children check|WWCC|first aid|RSA|RSG|forklift ticket)\b)[^.]{0,50}$/i;

/** 教育背景 EDUCATION, "Education / 教育背景": one heading in both languages. */
const IN_BOTH = /^(\p{Script=Han}{2,10})\s*[|/／·•]?\s*([A-Za-z][A-Za-z &]{2,40})$|^([A-Za-z][A-Za-z &]{2,40}?)\s*[|/／·•]?\s*(\p{Script=Han}{2,10})$/u;

export function matchHeadingText(raw: string): Heading | null {
  const t = toSimplified(undressed(raw));
  const both = IN_BOTH.exec(t);
  if (both) {
    const zh = matchHeadingText((both[1] ?? both[4])!);
    return zh && matchHeadingText((both[2] ?? both[3])!) === zh ? zh : null;
  }
  if (!t || t.length > MAX_HEADING_CHARS || /@/.test(t)) return null;
  if (/^(?:推荐人|证明人|紧急联系人|家庭成员|家庭情况|(?:professional |character |work )?(?:referees?|references?)(?: details| contacts?| information)?|emergency contacts?(?: details| information)?|next of kin)(?:\s*\d+)?$/i.test(t)) return 'other_people';
  if (/\d/.test(t)) return null;
  const known = RESUME_HEADINGS.find(([, words]) => words.test(t));
  if (known) return known[0];
  if (/^(?:个人简介|自我评价|自我介绍|个人总结|summary|profile|about|about me|professional (?:summary|profile)|career (?:summary|objective|profile|goals?)|objective|personal (?:statement|profile))$/i.test(t)) return 'summary';
  if (/^(?:top|key|core|technical|professional|hard|soft) skills$/i.test(t)) return 'skills';
  if (/^(?:荣誉证书|证书荣誉|(?:荣誉|奖项|获奖|奖励)(?:与|和|及|\/|、)?(?:资格)?证书|(?:所获)?证书(?:与|和|及|\/|、)?(?:荣誉|奖项|获奖|奖励)|(?:所获)?荣誉(?:与|和|及)(?:奖项|奖励))$/i.test(t)) return 'awards';
  if (/^(?:技能证书|证书技能|技能(?:与|和|及|\/|、)证书|证书(?:与|和|及|\/|、)技能|(?:certificat(?:es|ions)|licen[cs]es) (?:and|&) (?:training|courses|awards|professional development)|(?:training|professional development) (?:and|&) (?:certificat(?:es|ions)|licen[cs]es)|skills (?:and|&) certificat(?:es|ions))$/i.test(t)) return 'certificates';
  if (/^(?:licen[cs]es?|licen[cs]es? (?:and|&) (?:certificat(?:es|ions)|tickets|checks)|certificat(?:es|ions) (?:and|&) licen[cs]es?|checks (?:and|&) licen[cs]es)$/i.test(t)) return 'certificates';
  if (/^(?:qualifications?|academic qualifications?|education (?:and|&) (?:training|qualifications?|licen[cs]es|certificat(?:es|ions)|tickets))$/i.test(t)) return 'education';
  if (/^(?:兴趣爱好|个人爱好|业余爱好|爱好|兴趣|兴趣特长|爱好特长|hobbies|interests|hobbies (?:and|&) interests|interests (?:and|&) hobbies)$/i.test(t)) return 'hobbies';
  if (/^(?:课程|课设|学术|校内|在校)(?:项目|设计|作品)(?:经历|经验)?$|^(?:course|coursework|academic|university|school|class|student) projects?$/i.test(t)) return 'course_projects';
  if (/^(?:相关|主修|主要|已修|核心|专业)?课程(?:作业|学习)?$|^(?:relevant |selected |key )?course ?work$|^(?:relevant|key|core) courses$/i.test(t)) return 'courses';
  // Resumes are shorter about this than application forms.
  if (/^(?:experience|relevant experience|work|employment|工作|经历)$/i.test(t)) return 'work';
  if (/^(?:(?:专业)?技能(?:与|和|及|\/|、)(?:外语|语言)(?:能力)?|(?:外语|语言)(?:能力)?(?:与|和|及|\/|、)(?:专业)?技能|skills (?:and|&|\/) languages?|languages? (?:and|&|\/) skills)$/i.test(t)) return 'skills';
  if (/^(?:tools|systems|software|technology|technologies|tech stack|toolkit|tools (?:and|&) software|systems (?:and|&) software|software (?:and|&) systems)$/i.test(t)) return 'skills';
  if (/^(?:recognition|awards (?:and|&) recognition)$/i.test(t)) return 'awards';
  const m = matchSection(t);
  if (m && m.confidence >= MIN_HEADING_CONFIDENCE) return m.section;
  // "项目经验（续）", "Other projects": more of the same.
  const same = t.replace(/\s*[(（]?(?:续|continued|cont\.?)[)）]?$/i, '').replace(/^(?:其他|其它|更多|较早的|早期|以往|过往|other|more|additional|selected|earlier|past|previous)\s*/i, '');
  if (same !== t && /^(?:项目|projects?)$/i.test(same)) return 'projects';
  return same && same !== t ? matchHeadingText(same) : null;
}

/** A heading stands alone (or pairs with a decorative/bilingual subtitle in cell 2), says what follows, and holds no value. */
function headingOf(line: TextLine): Heading | null {
  if (line.cells.length === 1 || line.cells.length === 0) return matchHeadingText(line.text);
  if (line.cells.length === 2) {
    const left = matchHeadingText(line.cells[0]!);
    if (!left) return null;
    const right = line.cells[1]!.trim();
    const rightHeading = matchHeadingText(right);
    if (rightHeading === left || /^[-–—_=|/\\·•─]+$/.test(right)) return left;
  }
  return null;
}

const ZH_TWO_CHAR_FAMILY = /^(?:钟离|万俟|闻人|赫连|公羊|澹台|公冶|宗政|濮阳|淳于|单于|太叔|申屠|仲孙|轩辕|鲜于|闾丘|司空|亓官|司寇|子车|颛孙|端木|巫马|公西|漆雕|乐正|壤驷|公良|拓跋|夹谷|宰父|谷梁|段干|百里|东郭|南门|呼延|羊舌|微生|梁丘|左丘|东门|西门|南宫|第五|欧阳|司马|上官|诸葛|令狐|皇甫|尉迟|公孙|慕容|东方|夏侯|司徒|长孙|宇文|轩辕|端木|南宫|独孤|百里|呼延)/;

/** A whole name in its parts: { familyName, givenName, preferredName }. */
export const nameParts = (name: string): Record<string, string> =>
  name.trim() ? Object.fromEntries(splitName(name.trim(), 0).map((f) => [f.path.replace('basics.', ''), f.value])) : {};

/** Which part of a name is which is always a reading of it, however clearly the name itself was labelled. */
function splitName(name: string, line: number): DraftField[] {
  const f = (path: string, value: string): DraftField => ({ path, value, certainty: 'check', line });
  const han = name.replace(/\s/g, '');
  if (/^\p{Script=Han}{2,5}$/u.test(han)) {
    const family = han.slice(0, ZH_TWO_CHAR_FAMILY.exec(toSimplified(han))?.[0]?.length ?? 1);
    return [f('basics.familyName', family), f('basics.givenName', han.slice(family.length))];
  }
  const called = /^(Dr|Prof|Professor|Mr|Mrs|Ms|Miss|Mx)\.?\s+(?=\p{Lu}\S*\s+\S)/u.exec(name);
  if (called) {
    const code = called[1]!.toLowerCase();
    return [...(code.startsWith('prof') ? [] : [f('basics.salutation', code)]), ...splitName(name.slice(called[0].length), line)];
  }
  const preferred = /[(（]([^)）]+)[)）]/.exec(name)?.[1]?.trim();
  const plain = name.replace(/[(（][^)）]*[)）]/g, ' ').replace(/\s+/g, ' ').trim();
  // "Smith, John": the comma says the family name came first.
  const comma = /^([^,，]+)[,，]\s*(.+)$/.exec(plain);
  if (comma) return [f('basics.familyName', comma[1]!.trim()), f('basics.givenName', comma[2]!.trim())];
  const letters = plain.split(' ');
  // "MAYA HARLOW" is set in capitals; the name is not.
  const words = letters.length >= 2 && letters.every((w) => w.length > 1 && w === w.toUpperCase() && w !== w.toLowerCase()) ? letters.map((w) => w.toLowerCase().replace(/(?:^|[-'’])\p{L}/gu, (x) => x.toUpperCase())) : letters;
  if (words.length < 2) return [f('basics.givenName', plain)];
  // "WANG Xiaoming": capitals say which one is the family name, wherever it stands.
  const capitals = words.filter((w) => w.length > 1 && w === w.toUpperCase() && w !== w.toLowerCase());
  if (capitals.length === 1) return [f('basics.familyName', capitals[0]!), f('basics.givenName', words.filter((w) => w !== capitals[0]).join(' '))];
  const out = [f('basics.givenName', words.slice(0, -1).join(' ')), f('basics.familyName', words[words.length - 1]!)];
  if (preferred) out.push(f('basics.preferredName', preferred));
  return out;
}

/** "Morgan Vale, MSc, CPA": what stands after a name and is no part of it. */
const AFTER_A_NAME = /(?:\s*[,，]\s*(?:Ph\.?D|DPhil|M\.?Sc|M\.?A|MBA|M\.?Eng|MPhil|MPH|MDes|B\.?Sc|B\.?A|B\.?Eng|BCom|BDes|LL[BM]|JD|MD|CPA|FCPA|CA|CFA|ACCA|PMP|CSM|RN|C\.?Eng|P\.?Eng)\.?(?:\s*\((?:Hons|Cand\.?)\))?)+$/;
/** 周 雨 桐: a name set wide. */
const SET_WIDE = /^\p{Script=Han}(?:[\s　]+\p{Script=Han}){1,3}$/u;
/** "林疏影 产品经理": the name, and what they do. 高级 产品经理 is a job and no more. */
const nameAndJob = (raw: string): string | undefined => {
  const m = /^(\p{Script=Han}{2,4})\s+(\p{Script=Han}[\p{Script=Han}A-Za-z/]{1,13})$/u.exec(raw.trim());
  return m && JOB_END.test(toSimplified(m[2]!)) && !/^(?:高级|资深|初级|中级|首席|见习|实习|助理|应聘|求职|意向|岗位|职位)/.test(toSimplified(m[1]!)) && !JOB_END.test(toSimplified(m[1]!)) ? m[1] : undefined;
};
const plainName = (raw: string): string => nameAndJob(raw) ?? (SET_WIDE.test(raw.trim()) ? raw.replace(/[\s　]+/g, '') : (NAME_AND_PINYIN.exec(raw.trim())?.[1] ?? raw.replace(AFTER_A_NAME, '').trim()));
/** "陈一诺 Chen Yinuo": the name, and how it is said. */
const NAME_AND_PINYIN = /^(\p{Script=Han}{2,4})\s+\p{Lu}[a-z]{1,6}\s+\p{Lu}[a-z]{1,12}$/u;
/** "Senior Product Designer" is written like a name and is a job. */
const IS_A_JOB = /\b(?:Engineer|Developer|Analyst|Designer|Manager|Consultant|Accountant|Coordinator|Officer|Specialist|Administrator|Nurse|Technician|Scientist|Assistant|Director|Architect|Researcher|Teacher|Graduate|Student|Resident|Citizen)$/;

function looksLikeName(raw: string): boolean {
  const t = plainName(raw.split(/\s*[|｜]\s*/)[0]!.trim());
  if (/[\d@:：/]/.test(t) || NOT_A_NAME.test(t)) return false;
  if (/^\p{Script=Han}{2,5}$/u.test(t)) return !/^(?:姓名|性别|手机|电话|邮箱|学历|专业|籍贯|民族|出生年月|政治面貌|联系方式|基本信息|个人信息)$/.test(toSimplified(t));
  const words = t.replace(/[(（][^)）]*[)）]/g, ' ').trim().split(/\s+/);
  return words.length >= 2 && words.length <= 4 && !IS_A_JOB.test(t) && words.every((w) => /^\p{Lu}[\p{L}'’.-]*$/u.test(w));
}

/** An unlabelled name: the largest text up top, or the first short line, if it reads like one. */
function findName(lines: TextLine[], firstHeading: number): { text: string; line: number } | null {
  const head = lines.slice(0, firstHeading < 0 ? lines.length : firstHeading).map((l, i) => ({ l, i }));
  // "林知远    zhiyuan@example.com": the name keeps its own end of the line.
  const nameOf = (l: TextLine): string => (SET_WIDE.test(l.text.trim()) ? plainName(l.text) : plainName((l.cells[0] ?? l.text).split(/\s*[|｜]\s*/)[0]!.trim()));
  const looks = ({ l }: { l: TextLine }): boolean => looksLikeName(nameOf(l));
  const candidates = head.filter(looks);
  if (candidates.length === 0) return null;
  const best = candidates.reduce((a, b) => (b.l.fontSize > a.l.fontSize ? b : a), candidates[0]!);
  return { text: nameOf(best.l), line: best.i };
}

const AU_STATE = /\b(NSW|VIC|QLD|SA|WA|TAS|ACT|NT)\b/;

/** The paragraph a resume opens with under its contact lines, when no heading names it. */
function findIntroduction(lines: TextLine[], head: number[], nameLine: number): DraftField[] {
  const wide = (t: string): boolean => [...t].reduce((n, c) => n + (/\p{Script=Han}/u.test(c) ? 2 : 1), 0) >= 60;
  const plain = (i: number): boolean => lines[i]!.cells.length === 1 && !/@|https?:/.test(lines[i]!.text);
  for (let a = 0; a < head.length; a++) {
    const first = lines[head[a]!]!;
    if (head[a]! <= nameLine || !plain(head[a]!) || !wide(first.text)) continue;
    let b = a + 1;
    while (b < head.length && plain(head[b]!) && Math.abs(lines[head[b]!]!.fontSize - first.fontSize) < 0.5 && wide(lines[head[b - 1]!]!.text)) b++;
    const own = head.slice(a, b).map((i) => lines[i]!.text.trim());
    if (own.length >= 2 && /[。.！!]$/.test(own[own.length - 1]!)) {
      return [{ path: 'selfIntroduction', value: joined(own), certainty: 'check', line: head[a]! }];
    }
  }
  return [];
}

const SITE = /^(?:[a-z0-9-]+\.)+(?:com|cn|net|org|io|dev|me|app|ai|co|au|site|xyz|tech|design)(?:\/\S*)?$/i;
const CHINA_PHONE = /\+\s?86[\s-]*(1[3-9]\d)[\s-]*(\d{4})[\s-]*(\d{4})(?!\d)/;
const LIVES_IN = /现居(?:住于|住地|地)?\s*[:：]?\s*(\p{Script=Han}{2,8})(?![\p{Script=Han}])/u;

/** What the contact lines say without a label or "https://": a site, the town someone lives in, a second phone. */
function findUnlabelled(lines: TextLine[], own: number[], locale: Draft['locale']): DraftField[] {
  const out: DraftField[] = [];
  const add = (path: string, value: string, line: number): void => void out.push({ path, value, certainty: 'check', line });
  for (const line of own) {
    const { text, cells } = lines[line]!;
    const site = cells.flatMap((c) => c.split(/\s*[|｜•·,]\s*|\s+/)).find((x) => SITE.test(x));
    if (site && !/linkedin|github/i.test(site)) add('contact.website', `https://${site}`, line);
    const town = LIVES_IN.exec(toSimplified(text));
    if (town) add('contact.address.city', town[1]!, line);
    // A Chinese resume with two numbers goes to employers who call the Chinese one.
    const phone = locale === 'zh-CN' ? CHINA_PHONE.exec(text) : null;
    if (phone) {
      add('contact.phone', phone.slice(1).join(''), line);
      add('contact.phoneCountryCode', '+86', line);
    }
  }
  return out;
}

/** "第 2 页 / 共 2 页", "Page 2 of 2": the foot of a page, wherever it lands among the lines. */
const PAGE_NUMBER = /第\s*\d{1,2}\s*页|\bpage\s+\d{1,2}\s*(?:of|\/)\s*\d{1,2}\b/i;
const MAX_PAGE_FOOT = 120;

/** A place by itself on a contact line: "Brisbane QLD". */
function findPlace(lines: TextLine[], head: number[]): DraftField[] {
  for (const i of head) {
    for (const part of lines[i]!.text.split(/\s*[|｜•·,]\s*/)) {
      const m = /^(\p{Lu}[\p{L} ]{1,24}?)\s+(NSW|VIC|QLD|SA|WA|TAS|ACT|NT)$/u.exec(part.trim());
      if (m && AU_STATE.test(part)) {
        return [
          { path: 'contact.address.city', value: m[1]!, certainty: 'check', line: i },
          { path: 'contact.address.province', value: m[2]!, certainty: 'check', line: i },
          { path: 'contact.address.country', value: 'Australia', certainty: 'check', line: i },
        ];
      }
    }
  }
  return [];
}

/** 浙江宁波, 浙江省宁波市: the province, then the city. */
const PROVINCE_AND_CITY = /^((?:河北|山西|辽宁|吉林|黑龙江|江苏|浙江|安徽|福建|江西|山东|河南|湖北|湖南|广东|海南|四川|贵州|云南|陕西|甘肃|青海|台湾)省|(?:河北|山西|辽宁|黑龙江|江苏|浙江|安徽|福建|江西|山东|河南|湖北|湖南|广东|海南|四川|贵州|云南|陕西|甘肃|青海|内蒙古|广西|西藏|宁夏|新疆)(?:自治区)?)(\p{Script=Han}{2,8})?$/u;

const GENDER_WORDS: Record<string, string> = { 男: 'male', 女: 'female', male: 'male', female: 'female' };
const POLITICAL_WORDS: Record<string, string> = { 群众: 'masses', 中共党员: 'party_member', 党员: 'party_member', 正式党员: 'party_member', 中共预备党员: 'probationary_party_member', 共青团员: 'league_member', 团员: 'league_member', 预备党员: 'probationary_party_member' };
const MARITAL_WORDS: Record<string, string> = { 未婚: 'single', 已婚: 'married', 离异: 'divorced', single: 'single', married: 'married', divorced: 'divorced' };

const RIGHTS_WORDS: [RegExp, string][] = [
  [/\b(?:australian )?citizen\b(?!.*not)|澳大利亚公民/, 'citizen'],
  [/permanent resident|\bpr\b|永久居民/, 'permanent_resident'],
  [/graduate|\b485\b|毕业生/, 'graduate_visa'],
  [/student|\b500\b|学生/, 'student_visa'],
];

/** 广东深圳, 广东省深圳市: a province and its city. */
function cityFields(f: DraftField): DraftField[] {
  const place = PROVINCE_AND_CITY.exec(toSimplified(f.value).replace(/\s+/g, ''));
  const parted = /^(\p{Script=Han}{2,5}?市)(\p{Script=Han}{1,6}[区县市])$/u.exec(f.value.replace(/\s+/g, ''));
  if (parted) return [{ ...f, path: 'contact.address.city', value: parted[1]!, certainty: 'check' }, { ...f, path: 'contact.address.district', value: parted[2]!, certainty: 'check' }];
  if (!place?.[2]) return [{ ...f, path: 'contact.address.city', certainty: 'check' }];
  return [
    { ...f, path: 'contact.address.province', value: place[1]!, certainty: 'check' },
    { ...f, path: 'contact.address.city', value: place[2], certainty: 'check' },
  ];
}

/** Words a label's value is written in, to the codes a resume keeps. What cannot be turned into a code is dropped. */
function settle(fields: DraftField[]): DraftField[] {
  return fields.flatMap((f): DraftField[] => {
    const key = toSimplified(f.value.trim().toLowerCase());
    if (f.path === 'name') return splitName(f.value, f.line);
    if (f.path === 'location') return cityFields(f);
    if (f.path === 'contact.address.city') return cityFields(f);
    if (f.path === 'workRights.status') {
      const code = RIGHTS_WORDS.find(([re]) => re.test(key))?.[1];
      // "Working Holiday (subclass 462), expires November 2027".
      const ends = /(?:expir(?:es|y|ing)|valid (?:to|until)|until|有效期(?:至|到)?|到期)[:：]?\s*(.{4,24})$/i.exec(f.value);
      const until = ends ? findDate(ends[1]!) : null;
      return [...(code ? [{ ...f, value: code }] : []), ...(until && !until.monthGuessed ? [{ ...f, path: 'workRights.visaExpiry', value: until.value, certainty: 'check' as const }] : [])];
    }
    // 设备维修技师 / 8K-10K / 可倒班: only the first is a job.
    if (f.path === 'jobIntention.positions' && /\s[/／]\s/.test(f.value) && /\d\s*[kK千万元]/.test(f.value)) {
      const jobs = f.value.split(/\s+[/／]\s+/).filter((p) => !/\d|^(?:可|能|接受|随时|全职|兼职|实习$)|到岗|面议/.test(toSimplified(p)));
      return jobs.length > 0 ? [{ ...f, value: jobs.join('、') }] : [];
    }
    if (f.path === 'contact.phone') {
      // Read together with its code: +49 151 … without the code looks like a mobile number in China.
      if (fields.some((x) => x.path === 'contact.phoneCountryCode' && x.line === f.line)) return [f];
      const phone = phoneUnderLabel(f.value);
      if (!phone) return [];
      if (!phone.code) return [{ ...f, value: phone.number }];
      const inferred = 'inferred' in phone && phone.inferred;
      return [{ ...f, value: phone.number }, { ...f, path: 'contact.phoneCountryCode', value: phone.code, certainty: inferred ? 'check' : f.certainty }];
    }
    if (f.path === 'household') {
      const parts = addressInChina(toSimplified(f.value).replace(/\s+/g, ''), f.line).filter((x) => !x.path.endsWith('.street'));
      if (parts.length > 0) return parts.map((x) => ({ ...x, path: x.path.replace('contact.address.', 'basics.household.') }));
    }
    if (f.path === 'basics.height' || f.path === 'basics.weight') {
      const m = /^(\d{2,3})(?:\.\d)?\s*(cm|kg|厘米|公斤|千克)?$/i.exec(f.value.trim());
      return m ? [{ ...f, value: m[1]! }] : [];
    }
    if (f.path === 'nativePlace' || f.path === 'household' || f.path === 'birthPlace') {
      const place = PROVINCE_AND_CITY.exec(toSimplified(f.value).replace(/\s+/g, ''));
      if (!place) return [{ ...f, path: `basics.${f.path}.city` }];
      return [{ ...f, path: `basics.${f.path}.province`, value: place[1]! }, ...(place[2] ? [{ ...f, path: `basics.${f.path}.city`, value: place[2] }] : [])];
    }
    if (f.path === 'basics.ethnicity' && /^\p{Script=Han}{1,4}$/u.test(key) && !key.endsWith('族')) return [{ ...f, value: `${f.value.trim()}族` }];
    if (f.path === 'basics.gender') return GENDER_WORDS[key] ? [{ ...f, value: GENDER_WORDS[key]! }] : [];
    if (f.path === 'basics.politicalStatus') return POLITICAL_WORDS[key] ? [{ ...f, value: POLITICAL_WORDS[key]! }] : [];
    if (f.path === 'basics.maritalStatus') return MARITAL_WORDS[key] ? [{ ...f, value: MARITAL_WORDS[key]! }] : [];
    if (f.path === 'basics.birthDate') {
      const m = /((?:19|20)\d{2})\s*[./年-]\s*(\d{1,2})(?:\s*[./月-]\s*(\d{1,2}))?/.exec(f.value);
      if (!m) {
        // 14 March 1998, March 14, 1998: a month in words cannot be read two ways.
        const day = /(?<!\d)(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?[A-Za-z]{3,9}\.?,?\s+(?:19|20)\d{2}|[A-Za-z]{3,9}\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(?:19|20)\d{2}/.exec(f.value);
        const at = findDate(day?.[2] ? f.value.replace(/(\s)\d{1,2}(?:st|nd|rd|th)?,?(?=\s+(?:19|20)\d{2})/, '') : f.value);
        const n = Number(day?.[1] ?? day?.[2] ?? 0);
        return at && !at.monthGuessed && at.value.length === 7 ? [{ ...f, value: n >= 1 && n <= 31 ? `${at.value}-${String(n).padStart(2, '0')}` : at.value }] : [];
      }
      const value = `${m[1]}-${m[2]!.padStart(2, '0')}${m[3] ? `-${m[3].padStart(2, '0')}` : ''}`;
      return [{ ...f, value }];
    }
    return [f];
  });
}

/** More than any resume has. A file with more than this has been made to look like one. */
export const MAX_DRAFT_FIELDS = 500;

const OTHER_PERSON_LINE = /紧急联系人|推荐人|证明人|referee|emergency contact|next of kin/i;
/** Every way to reach someone on one long line, parted by strokes. */
const holdsContacts = (text: string): boolean => text.length <= 300 && /@/.test(text) && (text.match(/[|｜•·]/g)?.length ?? 0) >= 2;
const isSentence = (text: string): boolean => /[.。!！?？]\s*$/.test(text) || text.length > 120;

const IS_DATE = /^\d{4}-\d{2}(?:-\d{2})?$/;
const IS_LINK = /^https?:\/\/\S+$/;
/** The fields with a format of their own. What does not meet it was misread, and is not offered at all. */
const FORMATS: [RegExp, (value: string) => boolean][] = [
  [/^contact\.email$/, isEmail],
  [/^contact\.(?:phone|altPhone)$/, (v) => /^[+()\d\s.-]+$/.test(v) && v.replace(/\D/g, '').length >= 6 && v.replace(/\D/g, '').length <= 15],
  [/^contact\.phoneCountryCode$/, (v) => /^\+\d{1,4}$/.test(v)],
  [/^contact\.(?:website|linkedin|github|portfolio)$/, (v) => IS_LINK.test(v)],
  [/(?:startDate|endDate|birthDate|\.date)$/, (v) => IS_DATE.test(v)],
];
/** Whatever the applicant wrote in their own words could hold anything, and is for them to look over. */
const FREE_TEXT = /^selfIntroduction$|^hobbies$|^skills\.|\.(?:description|courses|honors)$/;
/** A name, a school, a company: none of them has a reason to hold this much of a number. */
const LONG_NUMBER = /\d(?:[ .()/_-]{0,2}\d){5,}|(?<![A-Za-z0-9])[A-Za-z]{0,3}\d{4,}[A-Za-z0-9]*/;

function checkedAgainstFormat(f: DraftField): DraftField[] {
  const format = FORMATS.find(([path]) => path.test(f.path));
  if (format) return format[1](f.value.trim()) ? [f] : [];
  if (FREE_TEXT.test(f.path) || LONG_NUMBER.test(f.value)) return [{ ...f, certainty: 'check' }];
  return [f];
}

function oncePerPath(fields: DraftField[]): DraftField[] {
  const out = new Map<string, DraftField>();
  const disputed = new Set<string>();
  for (const f of fields) {
    const seen = out.get(f.path);
    if (seen && seen.value.trim().toLowerCase() !== f.value.trim().toLowerCase()) disputed.add(f.path);
    if (!seen || (seen.certainty === 'check' && f.certainty === 'high')) out.set(f.path, f);
  }
  // Two different answers in the same file: which is meant is for the applicant to say.
  return [...out.values()].map((f) => (disputed.has(f.path) ? { ...f, certainty: 'check' as const } : f));
}

interface Coursework {
  kind: 'courses' | 'course_projects';
  heading: number;
  /** The heading stands among the degrees, so its courses are those of the degree above it. */
  underEducation: boolean;
  lines: number[];
}

interface CourseList {
  heading: number;
  underEducation: boolean;
  lines: number[];
}

/**
 * Lines under a coursework heading go where they belong. A dated line that names a school or a degree is the next
 * degree, as a resume lists the courses under each one; any other dated line is a project done for a course. Lines
 * with no dates follow the entry above them, and before any entry a list under "Coursework" is a list of courses.
 */
function sortCoursework(coursework: Coursework[], lines: TextLine[], sections: Map<string, number[]>): CourseList[] {
  const lists: CourseList[] = [];
  const into = (key: string, i: number): void => {
    if (!sections.has(key)) sections.set(key, []);
    sections.get(key)!.push(i);
  };
  for (const run of coursework) {
    let goesTo: 'courses' | 'projects' | 'education' = run.kind === 'courses' ? 'courses' : 'projects';
    const list: CourseList = { heading: run.heading, underEducation: run.underEducation, lines: [] };
    for (const i of run.lines) {
      const starts = entryStartedBy(lines[i]!.text);
      if (starts) goesTo = starts === 'degree' ? 'education' : 'projects';
      if (goesTo === 'courses') list.lines.push(i);
      else into(goesTo, i);
    }
    if (list.lines.length > 0) lists.push(list);
  }
  for (const list of sections.values()) list.sort((a, b) => a - b);
  return lists;
}

/** Each list of courses goes to the degree it stands under, or to the first degree when it stands apart. */
function coursesOf(lists: CourseList[], education: DraftField[], lines: TextLine[]): DraftField[] {
  const anchors = education.filter((f) => /^education\.\d+\.startDate$/.test(f.path)).map((f) => ({ n: Number(f.path.split('.')[1]), line: f.line }));
  if (anchors.length === 0) return [];
  const byDegree = new Map<number, { text: string[]; line: number }>();
  for (const list of lists) {
    const n = list.underEducation ? (anchors.filter((a) => a.line < list.heading).at(-1)?.n ?? anchors[0]!.n) : anchors[0]!.n;
    const entry = byDegree.get(n) ?? { text: [], line: list.lines[0]! };
    entry.text.push(...list.lines.map((i) => courseLine(lines[i]!.text)).filter(Boolean));
    byDegree.set(n, entry);
  }
  const already = new Set(education.filter((f) => f.path.endsWith('.courses')).map((f) => f.path));
  return [...byDegree].flatMap(([n, { text, line }]) => {
    const path = `education.${n}.courses`;
    // A degree that names its courses on its own line keeps them; the list under a heading adds to them.
    if (text.length === 0) return [];
    if (already.has(path)) {
      const own = education.find((f) => f.path === path)!;
      own.value = `${own.value}\n${text.join('\n')}`;
      return [];
    }
    return [{ path, value: text.join('\n'), certainty: 'check' as const, line }];
  });
}

/** 姓　名：, 性    别：: two characters set apart to line up with a longer label. */
const APART: readonly string[] = ['姓名', '性别', '民族', '籍贯', '学历', '专业', '年龄', '邮箱', '电话', '手机', '生日', '地址', '微信', '国籍', '婚否', '身高', '体重', '户籍', '政治', '职位', '城市'];
const SET_APART = new RegExp(`(?<!\\p{Script=Han})(${APART.map((w) => `${w[0]}[\\s　]+${w[1]}`).join('|')})(?=[\\s　]*[:：])`, 'gu');

function withWholeLabels(line: TextLine): TextLine {
  const cells: string[] = [];
  for (const cell of line.cells) {
    const before = cells[cells.length - 1]?.trim() ?? '';
    // The gap between them was wide enough to part two cells.
    if (/^\p{Script=Han}$/u.test(before) && APART.some((w) => w[0] === before && new RegExp(`^${w[1]}[\\s　]*[:：]`).test(cell.trim()))) cells[cells.length - 1] = before + cell.trim();
    else cells.push(cell);
  }
  const whole = (t: string): string => t.replace(SET_APART, (m) => m.replace(/[\s　]+/g, ''));
  const text = whole(line.text);
  return text === line.text && cells.length === line.cells.length ? line : { ...line, text, cells: cells.map(whole) };
}

/** ☎ 137…, ✉ a@b.co: a picture in place of a label says nothing the detail does not. */
const PICTURES = /[\u260E\u260F\u2706\u2709\u{1F3E0}\u{1F310}\u{1F4CD}\u{1F4DE}\u{1F4DF}\u{1F4E7}\u{1F4E8}\u{1F4EE}\u{1F4F1}\u{1F517}]\uFE0F?\s*/gu;
const withoutPictures = (line: TextLine): TextLine =>
  line.text.search(PICTURES) < 0 ? line : { ...line, text: line.text.replace(PICTURES, ''), cells: line.cells.map((c) => c.replace(PICTURES, '').trim()).filter(Boolean) };

/** Inside a job, "Achievements:" over its points is a part of that job. */
const PART_OF_A_JOB = /^(?:key |main |selected )?(?:achievements?|accomplishments?|responsibilities|duties|highlights)\s*:$/i;

/** ■ 2023/07 ~ 至今  湘江重工…: the mark stands before an entry's dates, and makes it no sentence. */
const MARKED_DATE = /^\s*[■◆●•▪◦►▶◇□*·-]\s*(?=(?:19|20)\d{2}\s*[./年-]\s*\d{1,2})/;
function withoutDateMark(line: TextLine): TextLine {
  const text = line.text.replace(MARKED_DATE, '');
  if (text === line.text || !findDateRange(text)?.leads) return line;
  const first = (line.cells[0] ?? '').replace(/^\s*[■◆●•▪◦►▶◇□*·-]\s*/, '');
  return { ...line, text, cells: first ? [first, ...line.cells.slice(1)] : line.cells.slice(1) };
}

/** 兴趣爱好：骑行、羽毛球 at the end of another part: a heading and what it heads, on one line. */
const HEADED_LINE: readonly (readonly ['languages' | 'hobbies' | 'summary' | 'skills', RegExp])[] = [
  ['skills', /^(?:计算机水平|计算机能力|计算机技能|办公软件|computer skills)\s*[:：]\s*(?=\S)/i],
  ['languages', /^(?:语言能力|外语能力|外语水平|语言水平|英语水平|英语能力)\s*[:：]\s*(?=\S)/],
  ['hobbies', /^(?:兴趣爱好|业余爱好|个人爱好|爱好特长|hobbies(?: (?:and|&) interests)?|interests)\s*[:：]\s*(?=\S)/i],
  ['summary', /^(?:自我评价|个人评价|自我总结)\s*[:：]\s*(?=\S)/],
];

const NO_HEADINGS: readonly (readonly ['skills' | 'certificates', RegExp])[] = [
  ['skills', /^(?:专业|个人|掌握)?技能\s*[:：]\s*(?=\S)|^skills\s*[:：]\s*(?=\S)/i],
  ['certificates', /^(?:资格|职业|技能)?证书\s*[:：]\s*(?=\S)|^(?:certificates?|certifications?)\s*[:：]\s*(?=\S)/i],
];
/** Someone who works at a university, and does not study there. */
const A_POST = /工程师|经理|助理|助教|讲师|教师|专员|实习|\b(?:assistant|tutor|officer|lecturer|intern|engineer|coordinator|manager)\b/i;

export function parseResume(raw: TextLine[]): Draft {
  const lines = cleanLines(raw.map(withoutPictures).map(withWholeLabels)).map(withoutDateMark);
  const whole = lines.map((l) => l.text).join('');
  const han = (whole.match(/\p{Script=Han}/gu) ?? []).length;
  const letters = (whole.match(/[A-Za-z]/g) ?? []).length;
  const locale: Draft['locale'] = han > 0 && han * 4 >= letters ? 'zh-CN' : 'en-AU';

  // Cut the file by its headings.
  const sections = new Map<string, number[]>();
  const headings = lines.map(headingOf);
  const firstHeading = headings.findIndex(Boolean);
  const coursework: Coursework[] = [];
  let current: string = 'head';
  lines.forEach((line, i) => {
    const h = (current === 'work' || current === 'internship') && PART_OF_A_JOB.test(line.text.trim()) ? null : headings[i];
    if (PART_OF_A_JOB.test(line.text.trim()) && (current === 'work' || current === 'internship')) return;
    if (line.text.length <= MAX_PAGE_FOOT && PAGE_NUMBER.test(line.text)) return;
    // Courses, and the projects done for them, are read apart: what they belong to depends on what they say.
    if ((h === 'courses' || h === 'course_projects') && current !== 'other_people') {
      coursework.push({ kind: h, heading: i, underEducation: current === 'education' || (current === 'coursework' && coursework.at(-1)!.underEducation), lines: [] });
      current = 'coursework';
      return;
    }
    // "Contact" inside the referees is how to reach them. A part of the applicant's own takes over from there.
    if (h && !(current === 'other_people' && (h === 'contact' || h === 'basics'))) {
      current = h;
      if (!sections.has(current)) sections.set(current, []);
      return;
    }
    if (current === 'coursework') {
      coursework.at(-1)!.lines.push(i);
      return;
    }
    // No headings at all: the dates say where the parts begin, and 技能：… names its own.
    if (firstHeading < 0) {
      const text = toSimplified(line.text.replace(BULLET, '').trim());
      const own = NO_HEADINGS.find(([, re]) => re.test(text));
      if (own) {
        sections.set(own[0], [...(sections.get(own[0]) ?? []), i]);
        lines[i] = { ...line, text: line.text.replace(/^[^:：]{1,20}[:：]\s*/, ''), cells: [line.text.replace(/^[^:：]{1,20}[:：]\s*/, '')] };
        current = 'head';
        return;
      }
      const range = findDateRange(text);
      const beside = range?.rest.trim() ?? '';
      if (range && (range.leads || range.trails) && beside.length >= 4 && beside.length <= 80) {
        current = SCHOOL_WORDS.test(beside) && !A_POST.test(beside) ? 'education' : /实习|\bintern\b/i.test(beside) ? 'internship' : 'work';
      }
    }
    const headed = ['other_people', 'languages', 'skills', 'hobbies', 'summary'].includes(current) ? undefined : HEADED_LINE.find(([, re]) => re.test(toSimplified(line.text.replace(BULLET, '').trim())));
    if (headed) {
      const said = line.text.replace(BULLET, '').trim().replace(/^[^:：]{1,30}[:：]\s*/, '');
      lines[i] = { ...line, text: said, cells: [said] };
      sections.set(headed[0], [...(sections.get(headed[0]) ?? []), i]);
      return;
    }
    if (!sections.has(current)) sections.set(current, []);
    sections.get(current)!.push(i);
  });
  const courseLists = sortCoursework(coursework, lines, sections);
  const section = (key: string): number[] => sections.get(key) ?? [];
  const otherPeople = new Set(section('other_people'));
  // A line that says whose details it holds, wherever it stands.
  lines.forEach((l, i) => {
    if (OTHER_PERSON_LINE.test(toSimplified(l.text))) otherPeople.add(i);
  });

  // A file with no headings at all has only a top, and no reason to call all of it the applicant's own. A sentence is
  // someone talking, as in a note above the resume, and no contact line.
  const ownLines = new Set(
    [...(firstHeading >= 0 ? section('head') : section('head').slice(0, 8)), ...section('contact'), ...section('basics')].filter((n) => !isSentence(lines[n]!.text) || holdsContacts(lines[n]!.text)),
  );
  // 求职意向 as a heading, with 期望职位：… and 期望城市：… under it.
  const labelled = readLabels(lines, otherPeople, new Set([...ownLines, ...section('jobIntention')]));
  const labelledPhone = labelled.some((f) => f.path === 'contact.phone' && phoneUnderLabel(f.value));
  const formats = readFormats(lines, otherPeople, ownLines).filter((f) => !labelledPhone || !['contact.phone', 'contact.phoneCountryCode'].includes(f.path));
  // "Address: 14 Harbour Lane, Hobart TAS 7000" holds a town and a state as well as the street.
  const street = labelled.findIndex((f) => f.path === 'contact.address.street');
  if (street >= 0) {
    const whole = readAddress(lines, [labelled[street]!.line]);
    const parts = whole.some((f) => f.path === 'contact.address.street') ? whole : addressInChina(labelled[street]!.value, labelled[street]!.line);
    if (parts.length > 1) labelled.splice(street, 1, ...parts);
  }
  const has = (path: string): boolean => labelled.some((f) => f.path === path);
  const fields: DraftField[] = [
    ...formats,
    // A label that only repeats what the format has already proved says nothing new.
    ...labelled.filter((f) => f.path !== 'contact.email' || !formats.some((x) => x.path === f.path && x.certainty === 'high')),
  ];

  const links = formats.filter((f) => f.path === 'contact.email' || f.path === 'contact.linkedin').map((f) => f.value);
  const name = has('name') ? null : (findName(lines, firstHeading) ?? nameAfterSideColumn(lines, links, looksLikeName));
  if (name) {
    fields.push({ path: 'name', value: name.text, certainty: 'check', line: name.line });
  }
  const unlabelled = findUnlabelled(lines, [...ownLines].filter((i) => !otherPeople.has(i)), locale);
  for (const path of new Set(unlabelled.map((f) => f.path))) {
    const isPhone = path.startsWith('contact.phone');
    if (isPhone ? labelledPhone : fields.some((f) => f.path === path || (f.path === 'location' && path.endsWith('.city')))) continue;
    // A number certain for its place in the file still gives way to the one this resume is for.
    if (isPhone) fields.splice(0, fields.length, ...fields.filter((f) => f.path !== path));
    fields.push(unlabelled.find((f) => f.path === path)!);
  }
  const top = [...section('head'), ...section('contact')].filter((i) => ownLines.has(i) && !otherPeople.has(i));
  const placed = (): boolean => fields.some((f) => f.path === 'location' || f.path.startsWith('contact.address.'));
  if (!placed()) fields.push(...readAddress(lines, top));
  if (!placed()) fields.push(...findPlace(lines, top));
  // The town in the wish is where the job should be.
  if (!placed()) fields.push(...readTown(lines, top.filter((i) => !isWish(lines[i]!.text)), name?.line ?? -1));
  for (const f of wishesAfter(lines, [...top, ...section('basics').filter((i) => !otherPeople.has(i))], locale)) if (!fields.some((x) => x.path === f.path)) fields.push(f);
  // Seattle, WA with a number that starts with +1 is not in Western Australia.
  const country = fields.find((f) => f.path === 'contact.address.country');
  if (country?.value === 'Australia' && fields.some((f) => f.path === 'contact.address.province' && f.value === 'WA') && fields.some((f) => f.path === 'contact.phoneCountryCode' && f.value === '+1')) country.value = 'United States';
  if (!has('jobIntention.positions')) fields.push(...readWantedJob(lines, name?.line ?? -1, firstHeading));

  for (const f of readBareFacts(lines, [...top, ...section('basics').filter((i) => ownLines.has(i) && !otherPeople.has(i))])) if (!has(f.path)) fields.push(f);
  // One label, several fields: 期望薪资 is two figures, a currency and a period.
  for (const f of labelled) {
    if (f.path === 'wantedPay') fields.push(...readWantedPay(f.value, f.line, locale));
    if (f.path === 'startsWork') fields.push(...readStart(f.value, f.line));
  }
  fields.splice(0, fields.length, ...fields.filter((f) => f.path !== 'wantedPay' && f.path !== 'startsWork'));

  const summary = section('summary');
  if (summary.length > 0) {
    fields.push({ path: 'selfIntroduction', value: summary.map((i) => lines[i]!.text.trim()).join('\n'), certainty: 'check', line: summary[0]! });
  }
  const hobbies = section('hobbies');
  if (hobbies.length > 0) fields.push({ path: 'hobbies', value: hobbies.map((i) => lines[i]!.text.replace(BULLET, '').trim()).join('\n'), certainty: 'check', line: hobbies[0]! });
  if (summary.length === 0 && firstHeading >= 0) fields.push(...findIntroduction(lines, section('head'), name?.line ?? -1));
  // 技能证书 holds both: CET-6, and 熟练使用 Figma.
  // 荣誉证书: a line of papers among the prizes.
  const papersAmongAwards = section('awards').filter((i) => {
    const text = toSimplified(lines[i]!.text);
    return /证|资格|[一二三四]级|[甲乙]等|certif|licen[cs]e/i.test(text) && !/奖|优秀|荣誉称号|竞赛|比赛|award|prize/i.test(text);
  });
  const skillsAmongCertificates = section('certificates').filter((i) => {
    const text = toSimplified(lines[i]!.text.replace(BULLET, '').trim());
    return SAYS_A_SKILL.test(text) || (/^(?:计算机|办公|编程|软件|工具|技术|专业技能|技能|数据|设计|programming|tools?|software|computer|technical|skills?)[^:：]{0,8}[:：]/i.test(text) && !/证|[一二三四]级|certif|licen[cs]e/i.test(text));
  });
  // 作品集, and its address on a line of its own.
  const shown = section('works').map((i) => ({ i, url: /^(?:\S{0,8}[:：]\s*)?(https?:\/\/\S+)$/i.exec(lines[i]!.text.trim())?.[1] })).find((x) => x.url);
  if (shown?.url) fields.push({ path: 'contact.portfolio', value: shown.url, certainty: 'check', line: shown.i });
  // "CPA Australia, admitted 2020" among the qualifications: a standing, and no degree.
  const standing = section('education').filter((i) => /^(?:CPA|CA|CFA|FCPA|ACCA|CIMA|FRM|PMP)\b(?!.*\b(?:bachelor|master|diploma)\b)[^.]{0,80}$/i.test(lines[i]!.text.replace(BULLET, '').trim()) && !findDateRange(lines[i]!.text) || LICENCE.test(lines[i]!.text.replace(BULLET, '').trim()));
  if (standing.length > 0) {
    sections.set('certificates', [...section('certificates'), ...standing]);
    sections.set('education', section('education').filter((i) => !standing.includes(i)));
  }
  const education = readEducation(section('education'), lines);
  fields.push(...education, ...coursesOf(courseLists, education, lines));
  // A form of a resume with its one degree in the table at the top and nowhere else.
  const inHead = education.length === 0 ? fields.filter((f) => f.path.startsWith('head.')) : [];
  fields.splice(0, fields.length, ...fields.filter((f) => !f.path.startsWith('head.')));
  for (const f of inHead) {
    const value = f.path === 'head.degree' ? degreeIn(f.value)?.code : f.value;
    if (value) fields.push({ ...f, path: f.path.replace('head.', 'education.0.'), value });
  }
  // 实践经历 holds both: 实习教师 at a kindergarten is an internship, and a club is not.
  const practice = blocksOf(section('campus'), lines).filter((b) => /实习|\bintern(?:ship)?\b/i.test(toSimplified(lines[b.anchor]!.text)) && !/社团|学生会|协会/.test(toSimplified(lines[b.anchor]!.text)));
  if (practice.length > 0) {
    const moved = new Set(practice.flatMap((b) => b.lines));
    sections.set('internship', [...section('internship'), ...section('campus').filter((i) => moved.has(i))]);
    sections.set('campus', section('campus').filter((i) => !moved.has(i)));
  }
  // SolidWorks、MATLAB；CET-6；计算机二级 under 技能证书: tools and papers on one line, each to its own part.
  const papersOnly = [...lines];
  const toolsOnly = [...lines];
  const mixed = section('certificates').filter((i) => {
    if (skillsAmongCertificates.includes(i)) return false;
    const parts = lines[i]!.text.replace(BULLET, '').split(/\s*[;；、,，|｜]\s*(?![^(（]*[)）])/).filter(Boolean);
    const tools = parts.filter((p) => namesTool(p));
    if (tools.length < 2) return false;
    const only = (list: string[]): TextLine => ({ ...lines[i]!, text: list.join('；'), cells: [list.join('；')] });
    papersOnly[i] = only(parts.filter((p) => !tools.includes(p)));
    toolsOnly[i] = only(tools);
    return true;
  });
  // 证书：PMP（2023/05） on a line of its own among the skills.
  const papersAmongSkills = section('skills').filter((i) => PAPERS_GROUP.test(/^([^:：]{2,14})[:：]/.exec(toSimplified(lines[i]!.text.replace(BULLET, '').trim()))?.[1]?.trim() ?? ''));
  const jobs = readJobs(section('work'), lines, 0, 'full_time');
  const jobCount = new Set(jobs.map((f) => f.path.split('.')[1])).size;
  fields.push(...jobs, ...readJobs(section('internship'), lines, jobCount, 'internship'));
  fields.push(...readProjects(section('projects'), lines));
  fields.push(
    ...readPapers(section('papers'), lines),
    ...readTraining(section('training'), lines),
    ...readCampus(section('campus'), lines),
    ...readAwards(section('awards').filter((i) => !papersAmongAwards.includes(i)), lines),
    ...readCertificates([...section('certificates').filter((i) => !skillsAmongCertificates.includes(i)), ...papersAmongAwards, ...papersAmongSkills], papersOnly),
  );
  const spoken = new Set(skillsAmongCertificates);
  fields.push(...readSkills([...section('skills'), ...spoken, ...mixed], toolsOnly));
  // Tests sit where a resume lists what someone holds, never in the work it describes.
  const holdings = ['head', 'basics', 'skills', 'languages', 'certificates', 'awards', 'other'].flatMap(section).sort((x, y) => x - y);
  const tests = readLanguageTests(holdings, lines, locale);
  fields.push(...tests, ...readLanguages(section('skills'), lines, tests.length > 0, section('languages')));

  const read = oncePerPath(settle(fields).flatMap(checkedAgainstFormat)).slice(0, MAX_DRAFT_FIELDS);
  if (!usesWideMarks(raw.map((l) => l.text))) return { locale, fields: read };
  return { locale, fields: read.map((f) => (FORMATS.some(([path]) => path.test(f.path)) ? f : { ...f, value: withWideMarks(f.value) })) };
}
