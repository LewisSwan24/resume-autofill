// Lines of a resume to a draft for the applicant to check. Pure: no DOM, no storage, no network.
import { toSimplified } from '../../dictionary/normalize';
import { matchSection } from '../../dictionary/sections';
import type { SectionKey } from '../../schema/fieldKeys';
import type { TextLine } from '../extract/types';
import { cleanLines } from './clean';
import { isEmail, phoneUnderLabel, readFormats, readLabels } from './contact';
import { courseLine, entryStartedBy, joined, readEducation, readJobs, readLanguages, readProjects, readSkills } from './entries';
import { readLanguageTests } from './languageTests';
import { usesWideMarks, withWideMarks } from './marks';
import type { Draft, DraftField } from './types';

export type { Certainty, Draft, DraftField } from './types';

const MAX_HEADING_CHARS = 30;
const MIN_HEADING_CONFIDENCE = 0.9;
const NOT_A_NAME = /(?:简历|履历|resume|curriculum vitae|\bcv\b)/i;

type Heading = SectionKey | 'other_people' | 'summary' | 'courses' | 'course_projects';

function matchHeadingText(raw: string): Heading | null {
  const t = toSimplified(raw.trim().replace(/[：:]$/, ''));
  if (!t || t.length > MAX_HEADING_CHARS || /@/.test(t)) return null;
  if (/^(?:推荐人|证明人|紧急联系人|家庭成员|家庭情况|(?:professional |character |work )?(?:referees?|references?)(?: details| contacts?| information)?|emergency contacts?(?: details| information)?|next of kin)(?:\s*\d+)?$/i.test(t)) return 'other_people';
  if (/\d/.test(t)) return null;
  if (/^(?:个人简介|自我评价|自我介绍|个人总结|summary|profile|about me|professional summary|career summary)$/i.test(t)) return 'summary';
  if (/^(?:课程|课设|学术|校内|在校)(?:项目|设计|作品)(?:经历|经验)?$|^(?:course|coursework|academic|university|school|class|student) projects?$/i.test(t)) return 'course_projects';
  if (/^(?:相关|主修|主要|已修|核心|专业)?课程(?:作业|学习)?$|^(?:relevant |selected |key )?course ?work$|^(?:relevant|key|core) courses$/i.test(t)) return 'courses';
  // Resumes are shorter about this than application forms.
  if (/^(?:experience|relevant experience|工作|经历)$/i.test(t)) return 'work';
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

/** Which part of a name is which is always a reading of it, however clearly the name itself was labelled. */
function splitName(name: string, line: number): DraftField[] {
  const f = (path: string, value: string): DraftField => ({ path, value, certainty: 'check', line });
  const han = name.replace(/\s/g, '');
  if (/^\p{Script=Han}{2,5}$/u.test(han)) {
    const family = han.slice(0, ZH_TWO_CHAR_FAMILY.exec(toSimplified(han))?.[0]?.length ?? 1);
    return [f('basics.familyName', family), f('basics.givenName', han.slice(family.length))];
  }
  const preferred = /[(（]([^)）]+)[)）]/.exec(name)?.[1]?.trim();
  const plain = name.replace(/[(（][^)）]*[)）]/g, ' ').replace(/\s+/g, ' ').trim();
  // "Smith, John": the comma says the family name came first.
  const comma = /^([^,，]+)[,，]\s*(.+)$/.exec(plain);
  if (comma) return [f('basics.familyName', comma[1]!.trim()), f('basics.givenName', comma[2]!.trim())];
  const words = plain.split(' ');
  if (words.length < 2) return [f('basics.givenName', plain)];
  // "WANG Xiaoming": capitals say which one is the family name, wherever it stands.
  const capitals = words.filter((w) => w.length > 1 && w === w.toUpperCase() && w !== w.toLowerCase());
  if (capitals.length === 1) return [f('basics.familyName', capitals[0]!), f('basics.givenName', words.filter((w) => w !== capitals[0]).join(' '))];
  const out = [f('basics.givenName', words.slice(0, -1).join(' ')), f('basics.familyName', words[words.length - 1]!)];
  if (preferred) out.push(f('basics.preferredName', preferred));
  return out;
}

/** An unlabelled name: the largest text up top, or the first short line, if it reads like one. */
function findName(lines: TextLine[], firstHeading: number): { text: string; line: number } | null {
  const head = lines.slice(0, firstHeading < 0 ? lines.length : firstHeading).map((l, i) => ({ l, i }));
  // "林知远    zhiyuan@example.com": the name keeps its own end of the line.
  const nameOf = (l: TextLine): string => (l.cells[0] ?? l.text).trim();
  const looks = ({ l }: { l: TextLine }): boolean => {
    const t = nameOf(l);
    if (/[\d@:：/|]/.test(t) || NOT_A_NAME.test(t)) return false;
    if (/^\p{Script=Han}{2,5}$/u.test(t)) return true;
    const words = t.replace(/[(（][^)）]*[)）]/g, ' ').trim().split(/\s+/);
    return words.length >= 2 && words.length <= 4 && words.every((w) => /^\p{Lu}[\p{L}'’.-]*$/u.test(w));
  };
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

const GENDER_WORDS: Record<string, string> = { 男: 'male', 女: 'female', male: 'male', female: 'female' };
const POLITICAL_WORDS: Record<string, string> = { 群众: 'masses', 中共党员: 'party_member', 党员: 'party_member', 共青团员: 'league_member', 团员: 'league_member', 预备党员: 'probationary_party_member' };
const MARITAL_WORDS: Record<string, string> = { 未婚: 'single', 已婚: 'married', 离异: 'divorced', single: 'single', married: 'married', divorced: 'divorced' };

/** Words a label's value is written in, to the codes a resume keeps. What cannot be turned into a code is dropped. */
function settle(fields: DraftField[]): DraftField[] {
  return fields.flatMap((f): DraftField[] => {
    const key = toSimplified(f.value.trim().toLowerCase());
    if (f.path === 'name') return splitName(f.value, f.line);
    if (f.path === 'location') return [{ ...f, path: 'contact.address.city', certainty: 'check' }];
    if (f.path === 'contact.phone') {
      const phone = phoneUnderLabel(f.value);
      if (!phone) return [];
      if (!phone.code) return [{ ...f, value: phone.number }];
      const inferred = 'inferred' in phone && phone.inferred;
      return [{ ...f, value: phone.number }, { ...f, path: 'contact.phoneCountryCode', value: phone.code, certainty: inferred ? 'check' : f.certainty }];
    }
    if (f.path === 'nativePlace') return [{ ...f, path: 'basics.nativePlace.city' }];
    if (f.path === 'basics.gender') return GENDER_WORDS[key] ? [{ ...f, value: GENDER_WORDS[key]! }] : [];
    if (f.path === 'basics.politicalStatus') return POLITICAL_WORDS[key] ? [{ ...f, value: POLITICAL_WORDS[key]! }] : [];
    if (f.path === 'basics.maritalStatus') return MARITAL_WORDS[key] ? [{ ...f, value: MARITAL_WORDS[key]! }] : [];
    if (f.path === 'basics.birthDate') {
      const m = /((?:19|20)\d{2})\s*[./年-]\s*(\d{1,2})(?:\s*[./月-]\s*(\d{1,2}))?/.exec(f.value);
      if (!m) return [];
      const value = `${m[1]}-${m[2]!.padStart(2, '0')}${m[3] ? `-${m[3].padStart(2, '0')}` : ''}`;
      return [{ ...f, value }];
    }
    return [f];
  });
}

/** More than any resume has. A file with more than this has been made to look like one. */
export const MAX_DRAFT_FIELDS = 500;

const OTHER_PERSON_LINE = /紧急联系人|推荐人|证明人|referee|emergency contact|next of kin/i;
const isSentence = (text: string): boolean => /[.。!！?？]\s*$/.test(text) || text.length > 120;

const IS_DATE = /^\d{4}-\d{2}(?:-\d{2})?$/;
const IS_LINK = /^https?:\/\/\S+$/;
/** The fields with a format of their own. What does not meet it was misread, and is not offered at all. */
const FORMATS: [RegExp, (value: string) => boolean][] = [
  [/^contact\.email$/, isEmail],
  [/^contact\.phone$/, (v) => /^[+()\d\s.-]+$/.test(v) && v.replace(/\D/g, '').length >= 6 && v.replace(/\D/g, '').length <= 15],
  [/^contact\.phoneCountryCode$/, (v) => /^\+\d{1,4}$/.test(v)],
  [/^contact\.(?:website|linkedin|github|portfolio)$/, (v) => IS_LINK.test(v)],
  [/(?:startDate|endDate|birthDate|\.date)$/, (v) => IS_DATE.test(v)],
];
/** Whatever the applicant wrote in their own words could hold anything, and is for them to look over. */
const FREE_TEXT = /^selfIntroduction$|^skills\.|\.(?:description|courses|honors)$/;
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

export function parseResume(raw: TextLine[]): Draft {
  const lines = cleanLines(raw);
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
    const h = headings[i];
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
    [...(firstHeading >= 0 ? section('head') : section('head').slice(0, 8)), ...section('contact'), ...section('basics')].filter((n) => !isSentence(lines[n]!.text)),
  );
  const labelled = readLabels(lines, otherPeople, ownLines);
  const labelledPhone = labelled.some((f) => f.path === 'contact.phone' && phoneUnderLabel(f.value));
  const formats = readFormats(lines, otherPeople, ownLines).filter((f) => !labelledPhone || !['contact.phone', 'contact.phoneCountryCode'].includes(f.path));
  const has = (path: string): boolean => labelled.some((f) => f.path === path);
  const fields: DraftField[] = [
    ...formats,
    // A label that only repeats what the format has already proved says nothing new.
    ...labelled.filter((f) => f.path !== 'contact.email' || !formats.some((x) => x.path === f.path && x.certainty === 'high')),
  ];

  const name = has('name') ? null : findName(lines, firstHeading);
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
  if (!has('location')) fields.push(...findPlace(lines, [...section('head'), ...section('contact')]));

  const summary = section('summary');
  if (summary.length > 0) {
    fields.push({ path: 'selfIntroduction', value: summary.map((i) => lines[i]!.text.trim()).join('\n'), certainty: 'check', line: summary[0]! });
  }
  if (summary.length === 0 && firstHeading >= 0) fields.push(...findIntroduction(lines, section('head'), name?.line ?? -1));
  const education = readEducation(section('education'), lines);
  fields.push(...education, ...coursesOf(courseLists, education, lines));
  const jobs = readJobs(section('work'), lines, 0, 'full_time');
  const jobCount = new Set(jobs.map((f) => f.path.split('.')[1])).size;
  fields.push(...jobs, ...readJobs(section('internship'), lines, jobCount, 'internship'));
  fields.push(...readProjects(section('projects'), lines));
  fields.push(...readSkills(section('skills'), lines));
  // Tests sit where a resume lists what someone holds, never in the work it describes.
  const holdings = ['head', 'basics', 'skills', 'languages', 'certificates', 'awards', 'other'].flatMap(section).sort((x, y) => x - y);
  const tests = readLanguageTests(holdings, lines, locale);
  fields.push(...tests, ...readLanguages(section('skills'), lines, tests.length > 0));

  const read = oncePerPath(settle(fields).flatMap(checkedAgainstFormat)).slice(0, MAX_DRAFT_FIELDS);
  if (!usesWideMarks(raw.map((l) => l.text))) return { locale, fields: read };
  return { locale, fields: read.map((f) => (FORMATS.some(([path]) => path.test(f.path)) ? f : { ...f, value: withWideMarks(f.value) })) };
}
