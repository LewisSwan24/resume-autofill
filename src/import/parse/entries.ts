// Education, jobs and projects: a date range marks each entry, and the words around it say what is what.
import { OPTION_SYNONYMS } from '../../dictionary';
import { normalizeLabel, toSimplified } from '../../dictionary/normalize';
import { testsNamed } from '../../engine/languageAsked';
import type { TextLine } from '../extract/types';
import { findDate, findDateRange, type DateRange } from './dates';
import { marksOn } from './marksOfStudy';
import type { DraftField } from './types';

/** 1. 熟练掌握 …, （2）…: a number at the start of a line, and not 3.5 or 2023.06. */
const NUMBERED = /^\s*(?:[(（]\d{1,2}[)）]|\d{1,2}[.、)）](?!\d))\s*/;
export const BULLET = /^[\s•·●▪■◦★☆◆◇➢➤✓✔►▶\-–—*]+/;
export const SCHOOL_WORDS = /(?:大学|学院|学校|中学|高中|university|institute|college|school|academy|polytechnic|tafe|universit(?:ät|at|é|à|eit|y|et|ete)|universidade?|hochschule|fachhochschule|école|politecnico|polytechnique|instituto|institut\b|faculdade|funda[cç][aã]o)/i;
const COMPANY_WORDS = /(?:公司|集团|有限|银行|医院|研究院|工作室|事务所|\bpty\b|\bltd\b|\binc\b|\bllc\b|\bcorp\b|\bgmbh\b|\bgroup\b|\bstudio\b|\bagency\b|\bbank\b|\bconsulting\b|\bnetworks?\b|\blogistics\b|\bfreight\b|\bsoftware\b|\btechnolog(?:y|ies)\b|\bsolutions\b|\bsystems\b|\blabs?\b|\bpartners\b)/i;
const TITLE_WORDS = /(?:医师|医生|护士|药师|技师|工程师|经理|总监|主管|专员|助理|设计师|分析师|顾问|实习生|负责人|开发|架构师|产品|运营|\bfellow\b|\bprofessor\b|\bpostdoc\b|\bengineer\b|\bdeveloper\b|\bmanager\b|\bdesigner\b|\banalyst\b|\bconsultant\b|\bintern\b|\bgraduate\b|\blead\b|\bdirector\b|\bofficer\b|\bcoordinator\b|\bassistant\b|\barchitect\b|\bstoreperson\b|\bwarehouse person\b|\bfarm ?hand\b|\bspecialist\b|\bhead of\b|\bresearcher\b|\b(?:educator|tutor|teacher|lecturer|nurse|cashier|barista|wait(?:er|ress|staff)|chef|cook|kitchenhand|receptionist|clerk|technician|administrator|accountant|auditor|bookkeeper|associate|representative|supervisor|labourer|cleaner|driver|volunteer|trainee|apprentice|cadet|scientist|editor|writer|journalist|programmer|tester|strategist|planner|adviser|advisor|merchandiser|paralegal|carer|support worker|front desk agent|call cent(?:er|re) agent|receptionist|barista|working student|student assistant|team member|crew member)\b)/i;
/** Words that are a job only at the end: 会计 in 会计师事务所 is not one. */
const TITLE_END = /(?:会计|出纳|审计员?|编辑|记者|销售|客服|文员|前台|店员|家教|助教|教师|老师|翻译|策划|测试|运维|护士|医生|律师|法务|管培生|培训生|志愿者|研究员|干事|剪辑|文案)$|\b(?:[Cc]asual|[Hh]and|[Pp]icker|[Pp]acker|[Ss]erver|[Hh]ost|[Bb]artender|[Oo]perator|[Mm]echanic|[Ee]lectrician|[Pp]lumber|[Gg]uard|[Ss]torekeeper|[Tt]rader|[Bb]uyer|[Rr]ecruiter|[Ss]enior|[Ii]nstructor|[Cc]oach)$/;
/** What only a company's name ends in: 某产品设计有限公司 holds two words of a title and is none. */
const COMPANY_END = /(?:公司|集团|事务所|银行|医院|研究院|工作室|中心|学校|大学|委员会)$/;
const isTitle = (t: string): boolean => !COMPANY_END.test(t) && (TITLE_WORDS.test(t) || TITLE_END.test(t));
const isCompany = (t: string): boolean => COMPANY_END.test(t) || (COMPANY_WORDS.test(t) && !isTitle(t));

/** Long, or ending as a sentence ends: what someone did there, and no name or title. */
export const isProse = (t: string): boolean => /[。.；;]$/.test(t) || t.length > 60 || BULLET.test(t) || startsWithWhatWasDone(t);

const DID = /^(?:\p{Lu}\p{Ll}+ed|Led|Built|Ran|Won|Made|Wrote|Drove|Grew|Cut|Sold|Held|Taught|Began|Brought|Kept|Met|Set|Took)\s/u;
/** "Led the migration Mar 2019 - Jun 2019". A company can start the same way, and then it says so. */
function startsWithWhatWasDone(t: string): boolean {
  return DID.test(t) && !COMPANY_WORDS.test(t) && !TITLE_WORDS.test(t) && !SCHOOL_WORDS.test(t);
}

/**
 * A long line can still be an entry: one that starts with its dates and has a tagline beside them, or one that names a
 * degree and its school, or a job and its employer, and ends with the dates.
 */
function isDatedTitle(text: string, range: DateRange): boolean {
  const t = text.trim();
  if (t.length > MAX_DATED_LINE) return false;
  if (range.leads) return true;
  const said = toSimplified(range.rest);
  return range.trails && said.length <= MAX_TITLE_LINE && !BULLET.test(t) && !/[。.；;]$/.test(said) && !startsWithWhatWasDone(said) && /^[\p{Lu}\p{Script=Han}]/u.test(said) && (SCHOOL_WORDS.test(said) || TITLE_WORDS.test(said) || COMPANY_WORDS.test(said) || SCHOOL_EXAMS.test(said) || startsDegree(said));
}

/** More than anyone has held. Past this a file is only trying to be slow. */
const MAX_ENTRIES = 40;
const MAX_SKILLS = 100;
const MAX_SKILL = 40;
/** Past this a line that starts with dates is a paragraph all the same. */
const MAX_DATED_LINE = 200;
/** The words of an entry's own line, its dates left out. */
const MAX_TITLE_LINE = 110;

const COUNTRY = /^(?:中国|中国香港|香港|澳大利亚|澳洲|英国|美国|加拿大|新加坡|新西兰|nz|日本|韩国|德国|法国|荷兰|爱尔兰|china|hong kong|australia|united kingdom|uk|united states|usa|canada|singapore|new zealand|japan|germany|france|netherlands|ireland)$/i;
/** What was sat at the end of school, with its subjects after it. */
const SCHOOL_EXAMS = /^(?:A[- ]Levels?|AS[- ]Levels?|GCSEs?|IB Diploma|International Baccalaureate|HSC|VCE|QCE|SACE|WACE|Higher School Certificate)\b/i;
/** "2:1", "First": the class of a degree in Britain. */
const UK_CLASS = /^(?:2[:.][12]|(?:first|1st)(?: class)?(?: honours)?|(?:upper|lower) second(?: class)?(?: honours)?|second(?: class)?(?: honours)?,? (?:upper|lower)(?: division)?)$/i;
const HONORS = /荣誉|优秀毕业|\bhonou?rs\b|\bdistinction\b|\bfirst class\b|cum laude/i;

/** Degrees by their letters, which stand before the subject with no "of": "BSc Computer Science". */
const DEGREE_LETTERS: [RegExp, string][] = [
  [/^(?:PhD|DPhil)\b\.?/, 'phd'],
  [/^(?:MA|MFA|LLM|MS)\b(?=\s*(?:\(|in\b|\p{Lu}))(?!\s+(?:Office|Excel|Word|Teams|SQL|Dynamics|Power|Access|Project))/u, 'master'],
  [/^(?:BA|BFA|LLB|BS)\b(?=\s*(?:\(|in\b|\p{Lu}))/u, 'bachelor'],
  [/^(?:MSc|MEng|MDes|MPhil|MRes|MTech|MBA|MCom|M\.\s?(?:Sc|Eng|Tech|Phil|Des|Com|A|S|E)\b\.?)(?![\p{L}])/u, 'master'],
  [/^(?:BSc|BEng|BDes|BCom|BTech|BBA|B\.\s?(?:Sc|Eng|Tech|Des|Com|A|S|E|B\.?A)\b\.?)(?![\p{L}])/u, 'bachelor'],
];

export function degreeIn(text: string): { code: string; matched: string } | null {
  const t = normalizeLabel(text);
  const groups = OPTION_SYNONYMS['degree'] ?? {};
  for (const code of ['phd', 'master', 'bachelor', 'associate', 'high_school']) {
    for (const syn of groups[code] ?? []) {
      const s = normalizeLabel(syn);
      if (!s) continue;
      const hit = /[a-z]/.test(s) ? new RegExp(`(?:^|[^a-z])${s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:$|[^a-z])`).test(t) : t.includes(s);
      if (hit) return { code, matched: syn };
    }
  }
  return null;
}

/** "6 months", 3个月: how long, which the dates say too. */
const HOW_LONG = /^(?:about |约)?\d{1,2}\+?\s*(?:-?\s*)(?:months?|years?|yrs?|weeks?|个月|年|周)$/i;

/** Pieces of the text beside the dates: cells, or comma-separated in a plain line. */
export function piecesOf(line: TextLine, range: DateRange | null): string[] {
  const cells = line.cells.length > 1 ? line.cells : [line.text];
  const pieces = cells.flatMap((c) => {
    const inner = range ? (findDateRange(c)?.rest ?? (range.one ? findDate(c)?.rest : undefined) ?? c) : c;
    // A single space keeps "Bachelor of Design" whole and is all that stands between 虚构大学 and 硕士.
    // A comma inside brackets parts nothing: 海棠大学（985，双一流）.
    return inner.split(/\s*[|｜]\s*|\s*[,，]\s*(?![^(（]*[)）])|\s{2,}|　+|(?<=[\p{Script=Han})）]) (?=\p{Script=Han})/u);
  });
  return pieces.map((p) => p.replace(/\s+[–—-]+\s*$/, '').trim()).filter((p) => p && !HOW_LONG.test(p));
}

/** 晴川软件有限公司 - 前端开发工程师, "Educator – Little Pines": a dash with room on both sides parts two things. */
const piecesByDash = (line: TextLine, range: DateRange | null): string[] =>
  piecesOf(line, range).flatMap((p) => p.split(/\s+[–—-]+\s+/)).map((p) => p.replace(/[(（]\s*[)）]/g, '').replace(/^[–—·•:：-]+\s*|\s*[–—·•:：-]+\s*$/g, '').trim()).filter(Boolean);

interface Block {
  /** Lines of one entry, the one with the dates included. */
  lines: number[];
  anchor: number;
  range: DateRange;
}

const MOST_TITLE_LINES = 2;
/** "Corner Books", "BANKSIA AGED CARE, Newcastle NSW", and not "Preceptor to four graduate nurses" of the job above. */
/** "Beispiel Bank AG, Frankfurt — Working Student, Risk Reporting" is long, and names a company and a post. */
const companyAndPost = (text: string): boolean =>
  text.length <= 120 && !BULLET.test(text) && !/[.。;；]$/.test(text) && /\s[–—|]\s/.test(text) && isCompany(text.split(/\s[–—|]\s|,/)[0]!);

function headsAnEntry(text: string): boolean {
  if (isProse(text) && !companyAndPost(text)) return false;
  if (/\p{Script=Han}/u.test(text)) return true;
  const words = text.match(/[\p{L}][\p{L}'’&.-]*/gu) ?? [];
  return words.every((w) => /^\p{Lu}/u.test(w) || /^(?:of|and|the|for|at|in|on|de|la|du|van|von|to|with|a|an)$/.test(w)) || isCompany(text);
}

/**
 * A title, the dates under it, then what was done: each entry's words follow its dates. Null for a file that puts the
 * dates at the very end of an entry, after its words.
 */
function datesUnderTheTitle(section: number[], all: TextLine[], anchors: { i: number; range: DateRange }[]): Block[] | null {
  const at = new Map(section.map((line, n) => [line, n]));
  const first = at.get(anchors[0]!.i)!;
  const last = at.get(anchors[anchors.length - 1]!.i)!;
  // "Farm hand (seasonal), Mango Hill Farm, Nov 2016 to Feb 2017" at the very end is a whole job on one line.
  const end = anchors[anchors.length - 1]!;
  const wholeAtTheEnd = anchors.length > 1 && isTitle(toSimplified(end.range.rest)) && piecesOf(all[end.i]!, end.range).length >= 2 && piecesOf(all[anchors[0]!.i]!, anchors[0]!.range).length < 2;
  // The last job has nothing said about it: every date still stands right under the lines that name its job, and the first
  // one is followed by what was done there.
  const underNames =
    first > 0 &&
    anchors.length > 1 &&
    !headsAnEntry(all[section[first + 1]!]!.text) &&
    anchors.every(({ i }) => {
      const above = section.slice(Math.max(0, at.get(i)! - first), at.get(i)!);
      return above.every((k) => !/\p{Script=Han}/u.test(all[k]!.text) && headsAnEntry(all[k]!.text));
    });
  if (first > MOST_TITLE_LINES || (last === section.length - 1 && !wholeAtTheEnd && !underNames && !anchors.every((a) => isTitle(toSimplified(a.range.rest))))) return null;
  if (section.slice(0, first).some((i) => isProse(all[i]!.text))) return null;
  const starts = anchors.map(({ i, range }, n) => {
    const place = at.get(i)!;
    if (n === 0) return 0;
    // "Retail Assistant | Corner Books | Mar 2022 – Present" in the same list has its title beside the dates.
    if (piecesOf(all[i]!, range).length >= 2 && piecesOf(all[anchors[0]!.i]!, anchors[0]!.range).length < 2) return place;
    const least = at.get(anchors[n - 1]!.i)! + 1;
    let start = place;
    while (start > least && place - start < first && headsAnEntry(all[section[start - 1]!]!.text)) start -= 1;
    return start;
  });
  return anchors.map(({ i, range }, n) => ({ lines: section.slice(starts[n]!, starts[n + 1] ?? section.length), anchor: i, range }));
}

/** "Contract Developer      2020": one date at the end of a line that is no sentence, set apart from its words. */
function oneDate(line: TextLine, names: (words: string) => boolean, first = false): DateRange | null {
  const text = line.text.trim();
  // 2023    Higher School Certificate, Example High School (ATAR 88.40): long, with its year in front.
  const yearInFront = first && line.cells.length > 1 && /^(?:19|20)\d{2}$/.test(line.cells[0]!.trim());
  // A course with a long name and its school: "Wound Care Management Short Course, Example College of Nursing, 2024".
  const longName = first && text.length <= 140 && !BULLET.test(text) && !startsWithWhatWasDone(text) && /,\s*(?:\p{Lu}\p{Ll}+ )?(?:19|20)\d{2}$/u.test(text);
  if ((isProse(text) && !longName && !(yearInFront && text.length <= 110 && !/[。.；;]$/.test(text))) || (line.cells.length < 2 && !/[|｜(（,，]|\s{2,}/.test(text))) return null;
  const one = findDate(text);
  const rest = one?.rest.replace(/[(（]\s*[)）]/g, ' ').replace(/\s+/g, ' ').replace(/^[\s,，|·•/-]+|[\s,，|·•/-]+$/g, '') ?? '';
  // 2023/03  ANSYS 培训: a course taken once has its day in front.
  const inFront = first && (/^(?:19|20)\d{2}(?:\s*[./年-]|\s{2,})/.test(text) || yearInFront);
  if (!one || !rest || (!inFront && !/\d\s*[月年]?\s*[)）]?$/.test(text)) || !names(toSimplified(rest))) return null;
  return { start: one.value, end: one.monthGuessed ? `${one.value.slice(0, 4)}-12` : one.value, current: false, monthGuessed: true, rest, leads: inFront, trails: !inFront, one: true };
}

/** Dates on an entry's first line, or on its last: the first date in the section says which this file does. */
export function blocksOf(section: number[], all: TextLine[], names?: (words: string) => boolean, first = false): Block[] {
  const anchors = section.flatMap((i) => {
    // A date inside what someone did there is part of the story, and starts no new entry.
    // A long line that starts with the dates is an entry with its tagline beside it, not a sentence that mentions them.
    const text = all[i]!.text.trim();
    const range = findDateRange(text) ?? (names ? oneDate(all[i]!, names, first) : null);
    if (!range || (isProse(text) && !isDatedTitle(text, range) && !(first && text.length <= 140 && !BULLET.test(text) && !/[.。;；]$/.test(text)))) return [];
    return [{ i, range }];
  }).slice(0, MAX_ENTRIES);
  if (anchors.length === 0) return [];
  const datesLast = anchors[0]!.i !== section[0];
  const under = datesLast ? datesUnderTheTitle(section, all, anchors) : null;
  if (under) return under;
  return anchors.map(({ i, range }, n) => {
    if (datesLast) {
      const from = n === 0 ? section[0]! : anchors[n - 1]!.i + 1;
      return { lines: section.filter((x) => x >= from && x <= i), anchor: i, range };
    }
    const next = anchors[n + 1]?.i ?? Infinity;
    return { lines: section.filter((x) => x >= i && x < next), anchor: i, range };
  });
}

export function datesOf(prefix: string, b: Block): DraftField[] {
  const beside = toSimplified(b.range.rest);
  // Dates on a line that names no employer, school or role could be the dates of anything.
  const certainty = b.range.monthGuessed || !(COMPANY_WORDS.test(beside) || TITLE_WORDS.test(beside) || SCHOOL_WORDS.test(beside)) ? 'check' : 'high';
  const out: DraftField[] = [{ path: `${prefix}.startDate`, value: b.range.start, certainty, line: b.anchor }];
  if (b.range.current) out.push({ path: `${prefix}.current`, value: 'true', certainty: 'high', line: b.anchor });
  else out.push({ path: `${prefix}.endDate`, value: b.range.end!, certainty, line: b.anchor });
  return out;
}

export const check = (path: string, value: string, line: number): DraftField => ({ path, value, certainty: 'check', line });

/** "Example University · United Kingdom · Second Class Honours": long enough for a sentence, and it is not one. */
const namesSchool = (text: string): boolean => {
  const first = text.split(/\s+[·•]\s+/)[0]!;
  return first !== text && first.length <= 80 && SCHOOL_WORDS.test(toSimplified(first)) && !isProse(first);
};

/**
 * What a dated line under a coursework heading starts: the next degree when it names a school or a degree, otherwise
 * something done for a course. A line with no dates, or a sentence that mentions some, starts nothing.
 */
export function entryStartedBy(text: string): 'degree' | 'other' | null {
  const t = text.trim();
  const range = findDateRange(t);
  if (!range || (isProse(t) && !isDatedTitle(t, range))) return null;
  return SCHOOL_WORDS.test(toSimplified(range.rest)) || degreeIn(range.rest) ? 'degree' : 'other';
}

/** One course, or a run of them, on a line of its own. */
export const courseLine = (text: string): string => text.replace(BULLET, '').trim();

/** "主修课程：人机交互、设计心理学", "Relevant coursework: Interaction Design" inside a degree. */
const COURSES_LABEL = /^(?:(?:相关|主修|主要|已修|核心|专业)?课程|(?:relevant |selected |key |core |major )?(?:course ?work|courses|units|subjects|modules))\s*[:：]\s*(.+)$/i;

const COURSES_AFTER = /\s(?:(?:相关|主修|主要|已修|核心|专业)?(?:课程|課程)|(?:relevant |selected |key |core |major )?(?:course ?work|courses|units|subjects))\s*[:：]\s*(.+)$/i;
/** 海棠大学（985）: what kind of school it is, and no part of its name. */
const SCHOOL_KIND = /\s*[(（]\s*(985|211|双一流)(?:\s*[/／、,，&]\s*(?:985|211|双一流))*(?:\s*(?:高校|院校|大学|工程))?\s*[)）]/;
const KIND_CODE: Record<string, string> = { '985': 'p985', '211': 'p211', 双一流: 'double_first_class' };

interface Degree {
  lines: number[];
  anchor: number;
  /** Null for a degree with one date or none. */
  range: DateRange | null;
}

/** Certificate III, with or without the code of the course: UEE30820. */
const VOCATIONAL = /^(?:[A-Z]{3}\d{5}\s+)?certificate (?:i{1,3}|iv|[1-4])\b/i;
const startsDegree = (text: string): boolean => !!degreeIn(text) || DEGREE_LETTERS.some(([re]) => re.test(text.trim())) || VOCATIONAL.test(text.trim());

/** Degrees with the year they were finished, or with no date: a new one starts where a second degree or school does. */
function degreesWithNoRange(section: number[], all: TextLine[]): Degree[] {
  const out: (Degree & { degree: boolean; school: boolean })[] = [];
  for (const i of section) {
    const text = toSimplified(all[i]!.text.replace(BULLET, ''));
    // "2015  Higher School Certificate": gained at a school, and no school's name.
    const exam = SCHOOL_EXAMS.test(text.replace(/^(?:19|20)\d{2}\s+/, ''));
    const [degree, school] = [startsDegree(text) || exam, SCHOOL_WORDS.test(text) && !exam];
    const open = out[out.length - 1];
    // "Diploma of Early Childhood Education and Care – TAFE NSW (2021)" is long, and no sentence.
    const long = isProse(text.replace(/[.。]$/, '')) && !(text.length <= 140 && /^(?:\p{Lu}|\p{Script=Han})/u.test(text) && startsDegree(text.split(/\s+[–—-]+\s+|[,，]/)[0]!));
    if ((degree || school) && !long && (!open || (degree && open.degree) || (school && open.school)) && out.length < MAX_ENTRIES) {
      out.push({ lines: [i], anchor: i, range: null, degree, school });
    } else if (open) {
      open.lines.push(i);
      open.degree ||= degree;
      open.school ||= school;
    }
  }
  return out;
}

/** "Finished Nov 2021", (2021): when one of them ended. */
function endOf(prefix: string, b: Degree, all: TextLine[]): DraftField[] {
  for (const i of b.lines) {
    const range = findDateRange(all[i]!.text);
    if (range) return [check(`${prefix}.startDate`, range.start, i), range.current ? check(`${prefix}.current`, 'true', i) : check(`${prefix}.endDate`, range.end!, i)];
    const date = findDate(all[i]!.text);
    if (date) return [check(`${prefix}.endDate`, date.monthGuessed ? `${date.value.slice(0, 4)}-12` : date.value, i)];
  }
  return [];
}

/** Degrees whose name alone says little, so the subject beside them is the one to keep. */
const BROAD = /^(?:business|commerce|arts?|sciences?|engineering|information technology|laws?|design|education|health|applied science|technology|management)(?: administration)?$/i;
/** "Science (Computer Science)", "Science in Computer Science", "Business majoring in Finance". */
const WITHIN = /^(?:[\p{L} ]+?)\s*(?:[(（]|\bin\b|\bmajoring in\b|\bmajor(?: in)?\b\s*[:：]?)\s*([^)）]{3,60})[)）]?$/iu;
const subjectIn = (text: string): string => {
  const bare = text.replace(/\s*[(（](?:hons|honours|with distinction|荣誉)[)）]/i, '').trim();
  const inner = WITHIN.exec(bare)?.[1]?.trim();
  // "Nursing (Distinction average)": how it went.
  if (inner && (HONORS.test(inner) || /average/i.test(inner))) return bare.replace(/\s*[(（][^)）]*[)）]?\s*$/, '').trim();
  return inner && !/^(?:hons|honours)/i.test(inner) ? inner : bare;
};

const THESIS = /(?:^|[\s.;,，。；|]\s*)(?:(?:PhD|Doctoral|Master'?s?|Honours|Bachelor'?s?|毕业|学位|硕士|博士|本科)\s*)?(?:thesis|dissertation|论文)(?:\s*(?:title|题目))?\s*[:：]\s*["“《]?(.{4,200}?)["”》]?(?=\.\s+(?:Supervis|Advis)|\s*[;；。]|\.?\s*$)[.。]?/i;
const SUPERVISED = /(?:^|[.;,，。；|]\s*|\s{2,})(?:Principal |Primary |Co-?)?(?:Supervis(?:ors?|ed by)|Advis(?:ors?|ers?|ed by)|导师|指导老师|指导教师)\s*[:：].{2,120}$/i;

export function readEducation(section: number[], all: TextLine[], start = 0): DraftField[] {
  const ranged: Degree[] = blocksOf(section, all);
  // "2023    Higher School Certificate" under a degree with both its years is an entry too.
  const dated = ranged.length > 0 ? blocksOf(section, all, (words) => startsDegree(words) || SCHOOL_EXAMS.test(words), true) : ranged;
  return (dated.length > 0 ? dated : degreesWithNoRange(section, all)).flatMap((b, n) => {
    const prefix = `education.${start + n}`;
    // One year is when it was finished.
    const out = b.range ? datesOf(prefix, { ...b, range: b.range }).filter((f) => !b.range!.one || !f.path.endsWith('.startDate')) : endOf(prefix, b, all);
    let school: string | null = null;
    let degree: string | null = null;
    let major: string | null = null;
    /** A subject only because nothing else fitted. */
    let loose = null as DraftField | null;
    const honours = (said: string, i: number): void => {
      if (!out.some((f) => f.path === `${prefix}.honors`)) out.push(check(`${prefix}.honors`, said, i));
    };
    // "(Hons) Economics", "Human-Computer Interaction (Distinction)": how it went is no part of the subject.
    const plainSubject = (raw: string, i: number): string =>
      raw
        // "PhD (Transport Engineering)": all of it in brackets.
        .replace(/^\s*[(（]([^()（）]{3,60})[)）]\s*$/, (whole: string, inner: string) => (HONORS.test(inner) || /^hons$/i.test(inner.trim()) ? whole : inner))
        .replace(/\s*[(（]\s*((?:with )?(?:high )?(?:distinction|merit)|first class(?: honours)?|(?:hons|honours)(?:\s+(?:class\s+)?(?:i{1,3}|[1-3])\s*(?:[ab]|[:.][12]|div(?:ision)? ?[12ab])?)?|荣誉)\s*[)）]\s*/gi, (_, said: string) => {
          if (!/^(?:hons|honours|荣誉)$/i.test(said)) honours(said, i);
          return ' ';
        })
        .trim();
    for (const i of b.lines) {
      let line = all[i]!;
      if (SCHOOL_EXAMS.test(line.text.trim().replace(/^(?:19|20)\d{2}\s+/, ''))) {
        if (!degree) out.push(check(`${prefix}.degree`, (degree = 'high_school'), i));
        // "Higher School Certificate, Example High School (ATAR 88.40)": where, beside what.
        const at = line.text.split(/\s*[,，|｜]\s*|\s+[–—-]\s+|\s{2,}/).find((p) => SCHOOL_WORDS.test(p) && !SCHOOL_EXAMS.test(p.trim().replace(/^(?:19|20)\d{2}\s+/, '')));
        if (at && !school) out.push(check(`${prefix}.school`, (school = at.replace(/\s*[(（][^)）]*[)）]?\s*$/, '').trim()), i));
        continue;
      }
      // … 本科  GPA：3.6/4.0（专业前10%）, … 硕士  研究方向：分布式系统, 排名 5/120 at the end of the degree's own line.
      const tail = i === b.anchor ? /\s+((?:GPA|WAM|(?:平均)?(?:学分)?绩点|(?:加权)?平均分|均分|(?:专业|年级|综合|班级)?排名|研究方向|研究领域)\s*(?:[:：]\s*|(?=\d)).+)$/i.exec(line.text) : null;
      if (tail) {
        const topic = /(?:研究方向|研究领域)\s*[:：]\s*([^|｜;；]{2,60}?)(?=\s{2,}|\s+(?:GPA|排名|均分)|$)/i.exec(tail[1]!);
        const found = marksOn(toSimplified(tail[1]!), prefix, i) ?? [];
        if (topic) found.push(check(`${prefix}.researchArea`, topic[1]!.trim(), i));
        if (found.length > 0) {
          out.push(...found);
          const cut = (t: string): string => t.replace(/(?:^|\s+)(?:GPA|WAM|(?:平均)?(?:学分)?绩点|(?:加权)?平均分|均分|(?:专业|年级|综合|班级)?排名|研究方向|研究领域)\s*(?:[:：]\s*|(?=\d)).+$/i, '').trim();
          line = { ...line, text: cut(line.text), cells: line.cells.map(cut).filter(Boolean) };
        }
      }
      // "University of Maplewood — Toronto, ON": where it is.
      const placed = /\s*(?:[—–|-]|,)\s*(\p{Lu}[\p{L} .'-]{1,24}),\s*(?:AB|BC|MB|NB|NL|NS|ON|PE|QC|SK|AL|AZ|CA|CO|CT|DC|FL|GA|IL|IN|MA|MD|MI|MN|MO|NC|NJ|NY|OH|OR|PA|TN|TX|UT|VA|WA|WI)(?:,\s*(?:Canada|USA))?(?=\s|$)/u.exec(line.text);
      if (placed && SCHOOL_WORDS.test(line.text.slice(0, placed.index))) {
        out.push(check(`${prefix}.city`, placed[1]!, i));
        const whole = line.text.replace(placed[0], ' ').trim();
        line = { ...line, text: whole, cells: [whole] };
      }
      // "… Northbridge University. Thesis: Sound maps of kelp recovery. Supervisors: …", 毕业论文：…
      const written = THESIS.exec(line.text);
      if (written) out.push(check(`${prefix}.thesis`, written[1]!.trim(), i));
      const apart = (t: string): string => t.replace(SUPERVISED, '').replace(THESIS, '').trim();
      if (written || SUPERVISED.test(line.text)) {
        line = { ...line, text: apart(line.text), cells: line.cells.map(apart).filter(Boolean) };
        if (!line.text) continue;
      }
      const courses = i === b.anchor ? null : COURSES_LABEL.exec(toSimplified(line.text.trim()));
      if (courses) {
        // The label is read in simplified Chinese; the courses keep the file's own characters.
        out.push(check(`${prefix}.courses`, line.text.trim().slice(line.text.trim().length - courses[1]!.length), i));
        continue;
      }
      const prized = i === b.anchor ? null : /^(?:在校|所获)?(?:荣誉|奖励|奖学金|获奖(?:情况|荣誉)?|荣誉奖项)\s*[:：]\s*(.{2,120})$|^(?:honou?rs|awards?|scholarships?)(?: (?:and|&) awards?)?\s*:\s*(.{2,120})$/i.exec(line.text.trim());
      if (prized) {
        honours((prized[1] ?? prized[2])!.replace(/[。.]$/, ''), i);
        continue;
      }
      const research = i === b.anchor ? null : /^(?:研究方向|研究领域|research (?:area|interests?|topic|focus))\s*[:：]\s*(.{2,80})$/i.exec(line.text.trim());
      if (research) {
        out.push(check(`${prefix}.researchArea`, research[1]!, i));
        continue;
      }
      // "统计学 硕士 | GPA：3.8/4.0", "Westlake University | WAM 74.5": the marks go one way and the rest is read on.
      const parts = line.text.split(/\s*[|｜;；]\s*/).filter(Boolean);
      const graded = parts.filter((p) => marksOn(toSimplified(p), prefix, i));
      if (parts.length > 1 && graded.length > 0 && graded.length < parts.length) {
        out.push(...graded.flatMap((p) => marksOn(toSimplified(p), prefix, i) ?? []));
        const rest = parts.filter((p) => !graded.includes(p)).join(' | ');
        line = { ...line, text: rest, cells: [rest] };
      }
      const marks = marksOn(toSimplified(line.text), prefix, i);
      if (marks && i !== b.anchor) {
        out.push(...marks);
        // "First Class Honours, GPA 8.1/9.0".
        const honors = line.text.split(/\s*[,，;；|｜]\s*/).find((p) => HONORS.test(toSimplified(p)) && !/average|平均/i.test(p) && !marksOn(toSimplified(p), prefix, i));
        if (honors) out.push(check(`${prefix}.honors`, honors.trim(), i));
        // GPA：3.7/4.0　主修课程：时间序列, on one line.
        const after = COURSES_AFTER.exec(line.text)?.[1]?.trim();
        if (after) out.push(check(`${prefix}.courses`, after, i));
        continue;
      }
      // Its commas are inside what it says: "Brisbane, Australia".
      const whole = i !== b.anchor && line.cells.length === 1 && namesSchool(line.text);
      // "Bachelor of Science in Computer Science, Minor in Mathematics" is long, and no sentence.
      const degreeLine = line.text.length <= 140 && /^(?:Bachelor|Master|Doctor|Diploma|Associate)\b/.test(line.text) && !/[.。;；]$/.test(line.text);
      if (i !== b.anchor && !whole && !degreeLine && isProse(line.text)) continue;
      const undated = b.range ? line : { ...line, text: withoutDate(line.text), cells: line.cells.map(withoutDate) };
      let broad: DraftField | null = null;
      for (const cut of whole ? [line.text.trim()] : piecesByDash(undated, i === b.anchor ? b.range : null)) {
        // A mark for getting in, and no subject.
        // 专业前10%, 3/120 beside the degree.
        if (/^(?:(?:专业|年级|班级|综合)(?:排名)?|排名)\s*[:：]?\s*(?:前\s*\d{1,2}(?:\.\d)?\s*[%％]|\d{1,3}\s*[/／]\s*\d{1,4})$/.test(toSimplified(cut))) {
          out.push(...(marksOn(toSimplified(cut), prefix, i) ?? []));
          continue;
        }
        // Dean's List (2023, 2024), on a line about the marks.
        if (/^dean'?s (?:honou?r )?list\b/i.test(cut.replace(/’/g, "'"))) {
          honours(cut.replace(/\s*[(（][^)）]*[)）]?\s*$/, ''), i);
          continue;
        }
        // "Statistics Major", "Computing Minor (Co-op)".
        const studied = /^(.{3,50}?)\s+(major|minor)\b\s*(?:[(（][^)）]*[)）])?$/i.exec(cut);
        if (studied) {
          const path = `${prefix}.${studied[2]!.toLowerCase()}`;
          const known = out.find((f) => f.path === path);
          if (known) known.value = studied[1]!;
          else out.push(check(path, studied[1]!, i));
          if (path.endsWith('major')) major = studied[1]!;
          continue;
        }
        const beside = /^(?:minor(?:ing)?(?: in)?|辅修)\s*[:：]?\s*(\S.{2,50})$/i.exec(cut);
        if (beside) {
          if (!out.some((f) => f.path === `${prefix}.minor`)) out.push(check(`${prefix}.minor`, beside[1]!, i));
          continue;
        }
        // 双一流 in a cell of its own.
        const kindAlone = /^(985|211|双一流)(?:\s*[/／、]\s*(?:985|211|双一流))*(?:高校|院校|大学)?$/.exec(toSimplified(cut));
        if (kindAlone) {
          if (!out.some((f) => f.path === `${prefix}.schoolType`)) out.push(check(`${prefix}.schoolType`, /985/.test(kindAlone[0]) ? 'p985' : /211/.test(kindAlone[0]) ? 'p211' : KIND_CODE[kindAlone[1]!]!, i));
          continue;
        }
        if (UK_CLASS.test(cut)) {
          honours(cut, i);
          continue;
        }
        if (/^(?:ATAR|OP|UAI|高考(?:成绩|分数)?)\s*[:：]?\s*\d/i.test(cut)) continue;
        const piece = cut.replace(/^(?:major(?:ed|ing|s)?(?: in)?|speciali[sz](?:ing|ation)(?: in)?|专业|主修)(?:\s*[:：]\s*|\s+)(?=\S)/i, '');
        // "Bachelor of Business, Information Systems": the second says what was studied.
        if (broad && /^\p{Lu}[\p{L}& ]{3,50}$/u.test(piece) && !SCHOOL_WORDS.test(piece) && !COUNTRY.test(piece) && !HONORS.test(piece) && !/^(?:Sydney|Melbourne|Brisbane|Perth|Adelaide|Canberra|Hobart|Darwin|London)$/.test(piece)) {
          broad.value = piece;
          major = piece;
          broad = null;
          continue;
        }
        // "Example Secondary College — VCE, 2022": what was gained there.
        if (SCHOOL_EXAMS.test(piece) && piece.length <= 40) {
          if (!degree) out.push(check(`${prefix}.degree`, (degree = 'high_school'), i));
          continue;
        }
        if (/^(?:in progress|ongoing|currently studying|在读|进行中)$/i.test(piece)) {
          if (!out.some((f) => f.path === `${prefix}.current` || f.path === `${prefix}.endDate`)) out.push(check(`${prefix}.current`, 'true', i));
          continue;
        }
        const letters: [RegExp, string] | undefined = degree ? undefined : DEGREE_LETTERS.find(([re]) => re.test(piece));
        if (letters) {
          degree = letters[1];
          out.push(check(`${prefix}.degree`, letters[1], i));
          const subject = plainSubject(piece.replace(letters[0], ''), i).replace(/^\s*(?:in\s+)?/, '').trim();
          // "B.Tech in Computer Science" under "Indus Institute    Chennai": the word beside the school was its town.
          if (subject && loose && loose.line < i && /^\p{Lu}\p{Ll}+(?: \p{Lu}\p{Ll}+)?$/u.test(loose.value)) {
            if (out.some((f) => f.path === `${prefix}.city`)) out.splice(out.indexOf(loose), 1);
            else loose.path = `${prefix}.city`;
            major = '';
            loose = null;
          }
          if (subject && !major) {
            major = subject;
            out.push(check(`${prefix}.major`, major, i));
          }
          continue;
        }
        // "Certificate III in Early Childhood Education and Care": no degree on a form's list, and still a course.
        const vocational = VOCATIONAL.test(piece) ? /\bin\s+(.+)$/i.exec(piece)?.[1]?.trim() : undefined;
        if (vocational && !major) {
          major = vocational;
          out.push(check(`${prefix}.major`, piece.replace(/^[A-Z]{3}\d{5}\s+/, ''), i));
          continue;
        }
        const found = degreeIn(piece);
        // "Bachelor of Design" gives both, "本科" gives one, and a school can hold a degree's word without being one.
        // "Higher School Certificate" is what was gained there.
        if (!school && SCHOOL_WORDS.test(toSimplified(piece)) && !/\b(?:certificate|diploma)\b/i.test(piece)) {
          // "Example University · United Kingdom": the rest says where it is, or how it went.
          const [name, ...about] = piece.split(/\s+[·•]\s+/);
          const kind = SCHOOL_KIND.exec(toSimplified(name!));
          school = name!.replace(/\s*[(（][^)）]*(?:985|211|双一流|雙一流)[^)）]*[)）]/, '').replace(/\s*[(（]\s*(?:交换生?|交流生?|联合培养|exchange(?: semester| student| program(?:me)?)?|study abroad)\s*[)）]/i, '').trim();
          if (kind) out.push(check(`${prefix}.schoolType`, /985/.test(kind[0]) ? 'p985' : /211/.test(kind[0]) ? 'p211' : KIND_CODE[kind[1]!]!, i));
          out.push(check(`${prefix}.school`, school, i));
          // "Brisbane, Australia": the country comes last.
          const country = about.map((x) => x.split(/\s*[,，]\s*/).pop()!).find((x) => COUNTRY.test(toSimplified(x)));
          const honors = about.find((x) => HONORS.test(toSimplified(x)));
          if (country) out.push(check(`${prefix}.country`, country, i));
          if (honors) out.push(check(`${prefix}.honors`, honors, i));
          continue;
        }
        if (found && !degree) {
          degree = found.code;
          out.push(check(`${prefix}.degree`, found.code, i));
          // "Bachelor of Design", or a subject written before its degree: "计算机科学与技术 本科".
          // 会计学（硕士）: the bracket goes with the degree.
          const before = piece.slice(0, piece.toLowerCase().indexOf(found.matched.toLowerCase())).replace(/[\s(（[【:：·,，-]+$/, '').trim();
          const subject = subjectIn(/\bof\s+(.+)$/i.exec(piece)?.[1]?.trim() || before);
          if (subject && !major) {
            major = subject;
            const read = check(`${prefix}.major`, major, i);
            out.push(read);
            broad = BROAD.test(subject) ? read : null;
          }
          continue;
        }
        if (/^(?:交换生?|交流生?|联合培养|exchange(?: semester| student| program(?:me)?)?|study abroad)$/i.test(piece)) continue;
        // "Auckland, NZ" beside the school is where it is.
        if (CITY_ALONE.test(piece) || COUNTRY.test(toSimplified(piece))) {
          const path = `${prefix}.${CITY_ALONE.test(piece) ? 'city' : 'country'}`;
          if (!out.some((f) => f.path === path)) out.push(check(path, piece, i));
          continue;
        }
        if (!major && !found && !/^\d/.test(piece)) {
          // A subject and a degree written as one: "计算机科学与技术　本科" was already split on the space.
          major = plainSubject(piece, i);
          if (major) {
            loose = check(`${prefix}.major`, major, i);
            out.push(loose);
          }
        }
      }
    }
    return out;
  });
}

const withoutDate = (text: string): string => (findDateRange(text)?.rest ?? findDate(text)?.rest ?? text).replace(/[(（]\s*[)）]/g, ' ').replace(/(?:expected|graduated|completed|graduating|预计|毕业于?)\s*[:：]?\s*$/i, '').trim();

/** 负责…, 参与…: what someone did, on a line long enough to say it. */
const WHAT_WAS_DONE_ZH = /^(?:工作内容|主要工作|工作职责|职责描述|工作描述|实习内容|主要职责)\s*[:：]?|^(?:主要)?(?:负责|参与|协助|主导|撰写|完成|推动|独立|搭建|设计|开发|优化|整理|组织|策划|跟进|对接|输出|分析|调研|制定|维护|支持|配合|运营|带领|管理)(?!师|员|经理|专员|助理|总监|主管|实习)[^\s]{4,}/;

/** MARKETING INTERN is set in capitals, and the job is not. NSW, IBM and KPMG stay as they are. */
function notShouted(text: string): string {
  const words = text.split(' ');
  if (words.length < 2 || text !== text.toUpperCase() || !/^[A-Z]/.test(text) || !words.some((w) => w.length > 4)) return text;
  return words
    .map((w, i) => (/^(?:OF|AND|THE|FOR|IN|AT|TO|A)$/.test(w) ? (i === 0 ? w[0]! + w.slice(1).toLowerCase() : w.toLowerCase()) : w.length <= 3 || !/[AEIOUY]/.test(w) ? w : w[0]! + w.slice(1).toLowerCase()))
    .join(' ');
}

const CITY_ALONE = /^(?:Sydney|Melbourne|Brisbane|Perth|Adelaide|Canberra|Hobart|Darwin|Gold Coast|Newcastle|Wollongong|Geelong|London|Singapore|Hong Kong|Auckland|Wellington|北京|上海|广州|深圳|杭州|南京|苏州|成都|重庆|武汉|西安|长沙|天津|青岛|厦门|合肥|郑州|宁波|无锡|东莞|佛山|大连|沈阳|济南|福州|昆明|珠海)市?$/;
const DEPARTMENT = /^[\p{Script=Han}A-Za-z&/ ]{1,16}(?:部|部门|研究所|事业部|事业群|事业线|业务线|科室|[内外儿妇产骨眼皮肤急诊神经检验影像放射药剂]{1,4}科|处|组)$|\b(?:team|department|division|ward|unit|clinic|office|branch)$/iu;

/** 蓝鲸科技（后端开发实习生）: who, and in the brackets what as. */
const jobPieces = (line: TextLine, range: DateRange | null): string[] =>
  // "Marketing Intern @ Azulejo Foods", "Barista ( , part-time)" once its dates are out.
  piecesByDash(line, range).flatMap((p) => p.replace(/([(（])\s*[,，]\s*/g, '$1').split(/\s+@\s+/)).flatMap((p) => {
    const m = /^(.{2,40}?)\s*[(（]([^()（）]{2,30})[)）]$/.exec(p);
    return m && isTitle(toSimplified(m[2]!)) && !isTitle(toSimplified(m[1]!)) ? [m[1]!, m[2]!] : [p];
  });

/** 8000元/月 beside the job is what it paid. */
const PAID = /^(?:税前|税后|月薪|年薪|薪资)?\s*[:：]?\s*(?:[¥￥$]\s*\d[\d,.]*\s*[kK万]?(?:\s*元)?(?:\s*[/／每]\s*(?:月|年|小时|month|year|hour))?|\d[\d,.]*\s*[kK千万]?\s*元(?:\s*[/／每]\s*(?:月|年|小时))?|\d[\d,.]*\s*[kK万]\s*[/／]\s*(?:月|年))$/;
/** What the table of a form-like resume says beside a job, each on its line: 汇报对象：技术部经理. */
const ASIDES: readonly (readonly [string, RegExp])[] = [
  ['reportsTo', /^(?:汇报对象|直接上级|直属上级|reports? to|reporting to)\s*[:：]\s*(.{1,40})$/i],
  ['teamSize', /^(?:下属人数|管理人数|下属|team size)\s*[:：]\s*(\d{1,4})\s*(?:人|名|people)?$/i],
  ['reasonForLeaving', /^(?:离职原因|离开原因|离职理由|reason for leaving)\s*[:：]\s*(.{1,80})$/i],
  ['department', /^(?:所在部门|所属部门|部门|department)\s*[:：]\s*(.{1,30})$/i],
  ['companyIndustry', /^(?:所属行业|行业|公司行业|industry)\s*[:：]\s*(.{1,30})$/i],
  ['companySize', /^(?:公司规模|企业规模|company size)\s*[:：]\s*(.{1,20})$/i],
  ['salary', /^(?:薪资|月薪|年薪|税前月薪|薪酬|salary)\s*[:：]\s*(.{1,30})$/i],
];
function asideOf(raw: string): { field: string; value: string } | null {
  const text = raw.replace(BULLET, '').trim();
  for (const [field, re] of ASIDES) {
    const m = re.exec(text);
    if (m) return { field, value: m[1]!.trim() };
  }
  return null;
}

/** 所属行业：企业服务   公司规模：500-999人: several on one line, each with its label. */
function asidesOf(raw: string): { field: string; value: string }[] {
  const parts = raw.trim().split(/\s*[|｜]\s*|　+|\s+(?=\p{Script=Han}{2,6}\s*[:：])/u);
  const read = parts.map(asideOf);
  if (parts.length > 1 && read.every((x) => x !== null)) return read.filter((x) => x !== null);
  const whole = parts.length > 1 ? null : asideOf(raw);
  return whole ? [whole] : [];
}

export function readJobs(section: number[], all: TextLine[], start: number, kind: 'full_time' | 'internship'): DraftField[] {
  // An employer on a line of its own heads every job under it.
  let over: { text: string; line: number } | null = null;
  return blocksOf(section, all, isTitle).flatMap((b, n) => {
    const prefix = `work.${start + n}`;
    const out = datesOf(prefix, b);
    if (kind === 'internship') out.push({ path: `${prefix}.kind`, value: 'internship', certainty: 'high', line: b.anchor });
    const pieces: { text: string; line: number }[] = [];
    const prose: string[] = [];
    let proseLine = -1;
    // 蓝鲸科技　产品经理实习生 beside the dates: who and what are said, so the lines below say what was done.
    // The employer over it and the title beside the dates say as much.
    const saysBoth = b.lines[0] === b.anchor ? jobPieces(all[b.anchor]!, b.range).length >= 2 : b.lines[0]! < b.anchor && isTitle(toSimplified(b.range.rest)) && !/\p{Script=Han}/u.test(b.range.rest);
    const after = b.lines[b.lines.indexOf(b.anchor) + 1];
    // The company, the title and the dates, each on a line: what comes next is what was done, bullets or none.
    const above = b.range.rest === '' ? b.lines.filter((i) => i < b.anchor).flatMap((i) => jobPieces(all[i]!, null)) : [];
    const saidAbove = above.length >= 2 && above.some((p) => isTitle(toSimplified(p)));
    // 内容： alone on its line: everything under it says what was done.
    let duties = false;
    for (const i of b.lines) {
      const line = all[i]!;
      const asides = i === b.anchor ? [] : asidesOf(line.text);
      if (asides.length > 0) {
        out.push(...asides.map((a) => check(`${prefix}.${a.field}`, a.value, i)));
        continue;
      }
      // A short line right under it is a place or a department.
      const isAPlace = i === after && (/^\p{Lu}[\p{L} ]{1,24},\s*\p{Lu}[\p{L} ]{1,20}$/u.test(line.text.trim()) || [...line.text.trim()].length <= 12 && !/[\d，,。：:]/.test(line.text) && !WHAT_WAS_DONE_ZH.test(toSimplified(line.text.trim())));
      if (i !== b.anchor && /^【[^】]{2,10}】$/.test(line.text.trim())) continue;
      if (i > b.anchor && /^(?:工作|主要|岗位)?(?:内容|职责|业绩|成果|成绩|描述)\s*[:：]$/.test(toSimplified(line.text.trim()))) {
        duties = true;
        continue;
      }
      if (i !== b.anchor && (duties || /^\d{1,2}\s*[.、)）]\s*\D/.test(line.text.trim()) || (isProse(line.text) && !(b.lines.indexOf(i) < b.lines.indexOf(b.anchor) && companyAndPost(line.text))) || /^【[^】]*(?:项目|工作|职责|业绩|背景|内容|成果|描述|主要)[^】]*】/.test(toSimplified(line.text.trim())) || ((saysBoth || saidAbove) && i > b.anchor && !isAPlace) || WHAT_WAS_DONE_ZH.test(toSimplified(line.text.trim())))) {
        // 工作内容： alone on its line heads what follows, and says nothing itself.
        if (!/^\S{2,6}[:：]$/.test(line.text.trim())) prose.push(line.text.replace(BULLET, '').trim());
        if (proseLine < 0) proseLine = i;
        continue;
      }
      if (prose.length > 0) {
        prose.push(line.text.trim());
        continue;
      }
      for (const text of jobPieces(line, i === b.anchor ? b.range : null)) pieces.push({ text, line: i });
    }
    const paid = pieces.findIndex((p) => PAID.test(p.text.trim()));
    if (paid >= 0 && pieces.length > 1) out.push(check(`${prefix}.salary`, pieces[paid]!.text.trim(), pieces.splice(paid, 1)[0]!.line));
    // "(Casual)", "(2 years 1 month)": how, or how long, and part of no name.
    const partTime = pieces.some((p) => /[(（](?:casual|part[- ]time|兼职)[)）]|^(?:casual|part[- ]time|兼职)$/i.test(p.text));
    const cleaned = pieces
      .map((p) => ({ ...p, text: p.text.replace(/\s*[(（](?:casual|seasonal|temporary|part[- ]time|full[- ]time|contract|permanent|兼职|全职|季节性|[^)）]*(?:years?|months?|yrs?|mos?|个月|年)[^)）]*)[)）]/gi, '').trim() }))
      .filter((p) => p.text && !/^(?:casual|part[- ]time|full[- ]time|contract|兼职|全职|remote|hybrid|on-?site|远程|线上)$/i.test(p.text));
    // 蓝鲸科技　数据部　数据分析实习生: three things, and the one in the middle is a part of the first.
    // A second job under one employer: "Registered Nurse, Surgical Ward".
    const inOne = over !== null && b.lines[0] === b.anchor && cleaned.length === 2 && cleaned.some((p) => isTitle(toSimplified(p.text)));
    const department = cleaned.length >= 3 || inOne ? (cleaned.find((p) => DEPARTMENT.test(toSimplified(p.text)) && !COMPANY_WORDS.test(toSimplified(p.text)) && !isTitle(toSimplified(p.text))) ?? null) : null;
    if (department) cleaned.splice(cleaned.indexOf(department), 1);
    // "Harbour Labs — Sydney, NSW".
    const state = cleaned.findIndex((p, at) => at > 0 && /^(?:NSW|VIC|QLD|SA|WA|TAS|ACT|NT)(?: \d{4})?$/.test(p.text));
    const town = state > 0 && /^\p{Lu}[\p{L} ]{1,24}$/u.test(cleaned[state - 1]!.text) && cleaned.length - 2 >= 1 && !isTitle(cleaned[state - 1]!.text) ? cleaned.splice(state - 1, 2)[0]! : null;
    // "Data Analyst, Tidewater Group, Melbourne".
    const lone = !town && cleaned.length >= 3 ? cleaned.findIndex((p, at) => at > 0 && CITY_ALONE.test(p.text.replace(/\s+(?:NSW|VIC|QLD|SA|WA|TAS|ACT|NT)$/, ''))) : -1;
    const place = town ?? (lone > 0 ? cleaned.splice(lone, 1)[0]! : null);
    const company = cleaned.find((p) => isCompany(toSimplified(p.text))) ?? null;
    const title = cleaned.find((p) => p !== company && isTitle(toSimplified(p.text))) ?? null;
    const left = cleaned.filter((p) => p !== company && p !== title);
    const companyFound = company ?? left.shift() ?? null;
    const titleFound = title ?? left.shift() ?? null;
    const alone = cleaned.length === 1 && isTitle(toSimplified(cleaned[0]!.text)) && !/freelance|self[- ]employed|自由职业|个体/i.test(cleaned[0]!.text);
    const headed = alone && over ? over : null;
    if (companyFound && !alone) over = companyFound.line !== b.anchor ? companyFound : null;
    if (kind !== 'internship' && titleFound && /实习|\bintern(?:ship)?\b/i.test(titleFound.text)) out.push({ path: `${prefix}.kind`, value: 'internship', certainty: 'check', line: titleFound.line });
    if (kind !== 'internship' && partTime && !/实习|\bintern(?:ship)?\b/i.test(titleFound?.text ?? '')) out.push(check(`${prefix}.kind`, 'part_time', b.anchor));
    if (headed) out.push(check(`${prefix}.company`, notShouted(headed.text), headed.line), check(`${prefix}.position`, notShouted(cleaned[0]!.text), cleaned[0]!.line));
    else if (companyFound) out.push(check(`${prefix}.company`, notShouted(companyFound.text), companyFound.line));
    if (titleFound && !headed) out.push(check(`${prefix}.position`, notShouted(titleFound.text), titleFound.line));
    if (department) out.push(check(`${prefix}.department`, department.text, department.line));
    if (place) out.push(check(`${prefix}.city`, place.text.replace(/\s+(?:NSW|VIC|QLD|SA|WA|TAS|ACT|NT)$/, ''), place.line));
    if (prose.length > 0) out.push(check(`${prefix}.description`, prose.join('\n'), proseLine));
    return out;
  });
}

/** What is said about a project, and no project: "技术栈", "Role". */
const ABOUT_A_PROJECT =
  /^(?:项目)?(?:技术栈?|技术选型|工具|角色|职责|职位|分工|描述|简介|背景|问题|目标|过程|方案|设计|测试|成果|成绩|结果|进展|链接|地址|时间|地点|团队|规模|个人负责|我的(?:职责|角色|工作))$|^(?:tech(?:nolog(?:y|ies))?(?: stack)?|stack|tools?|roles?|my (?:role|part)|responsibilit(?:y|ies)|duties|summary|overview|background|problem|goal|process|solution|design|testing|results?|outcomes?|impact|progress|links?|urls?|dates?|location|team|skills?)$/i;
/** One row for several early pieces of work. It is no project, and it is not about the one above. */
const SEVERAL_PROJECTS = /^(?:原型阶段|早期原型|早期作品|(?:early|earlier) (?:prototypes|work)|prototypes)$/i;
const MAX_PROJECT_NAME = 40;

/** "Tide Clock    Solo, 2025 · a clock for the tide": the name in a font of its own, what it is beside it, and no dates. */
function namesProject(line: TextLine): boolean {
  if (!line.labelled || line.cells.length !== 2) return false;
  const name = line.cells[0]!.trim();
  // "2026.11 – 至今    Resume Autofill": the dates in a column of their own, on either side, belong to a name on this line.
  if (findDateRange(name) || findDateRange(line.cells[1]!)?.leads) return false;
  return name.length <= MAX_PROJECT_NAME && !/[:：。.；;]$/.test(name) && !BULLET.test(name) && !ABOUT_A_PROJECT.test(toSimplified(name));
}

/** Han characters take about twice the room of a Latin letter. */
const roomOf = (t: string): number => [...t].reduce((n, c) => n + (/\p{Script=Han}/u.test(c) ? 2 : 1), 0);
/** A line this much shorter than the longest one stopped because it was done. */
const FULL_LINE = 0.75;
const MIN_FULL_LINE = 50;
/** "测试：", "My part:" */
const STARTS_A_POINT = /^(?![a-z])[^\s:：][^:：]{0,24}[:：](?!\/\/)/;

/** Two lines of one sentence. Chinese needs no space between them, unless a Latin word starts the second. */
function join(a: string, b: string): string {
  const tight = /[\p{Script=Han}，、。：；“”（(]$/u.test(a) ? !/^[A-Za-z0-9]/.test(b) : /[,;:]$/.test(a) && /^\p{Script=Han}/u.test(b);
  return `${a}${tight ? '' : ' '}${b}`;
}

/** Lines that are all one paragraph. */
export const joined = (lines: string[]): string => lines.reduce(join);

/** One point to a line: what the page was too narrow for is put back together. */
function unwrapped(lines: string[]): string {
  const longest = Math.max(0, ...lines.map(roomOf));
  // Where the points say where they start, every other line belongs to the point above it.
  const startsPoint = (raw: string): boolean => BULLET.test(raw) || STARTS_A_POINT.test(raw.trim());
  const pointed = lines.filter(startsPoint).length >= 2;
  const out: string[] = [];
  let previous = '';
  let inPoint = false;
  for (const raw of lines) {
    const text = raw.replace(BULLET, '').trim();
    if (!text) continue;
    // An address alone on its line ran out of room on the line above.
    if (out.length > 0 && ADDRESS.test(text)) {
      out[out.length - 1] += ` · ${text}`;
      previous = text;
      continue;
    }
    const full = roomOf(previous) >= Math.max(MIN_FULL_LINE, longest * FULL_LINE);
    if (out.length > 0 && !startsPoint(raw) && ((pointed && inPoint) || (full && !/[。.！!?？;；]$/.test(previous)))) {
      out[out.length - 1] = join(out[out.length - 1]!, text);
    } else {
      out.push(text);
    }
    inPoint ||= startsPoint(raw);
    previous = text;
  }
  return out.join('\n');
}

/** An address a resume writes without "https://", told from "Node.js" and "Socket.io" by a path or a third part. */
const ADDRESS = /^(?:https?:\/\/\S+|(?:[a-z0-9-]+\.){2,}[a-z]{2,6}(?:\/\S*)?|(?:[a-z0-9-]+\.)+[a-z]{2,6}\/\S+)$/i;
const ROLE_WORDS = /设计|研究|开发|测试|负责|定义|验收|前端|后端|全栈|产品|运营|策划|主编|编辑|撰稿|导演|独立完成|\b(?:design|research|develop|front-?end|back-?end|full-?stack|testing|lead|acceptance|mechanics|product|owner)/i;
const IS_A_ROLE = /组长|组员|助教|志愿者|队长|队员|成员|负责|主持|参与|核心|队友|个人|主要|第[一二三四]|设计|研究|开发|测试|前端|后端|全栈|产品|运营|策划|算法|工程师|分析|主程|美术|\b(?:lead(?:er)?|member|owner|founder|solo|contributor|developer|engineer|designer|analyst|researcher|manager|team|author|maintainer|coordinator|role)\b/i;
/** What someone was in a project, and nothing else. */
const PART_IN_IT = /^(?:队长|组长|组员|队员|负责人|项目负责人|核心成员|项目成员|成员|主要成员|独立开发|独立完成|个人项目|(?:team |project )?(?:leader|lead|member)|solo|sole developer)$/i;
const MAX_ROLE = 90;
const DOT = /\s*·\s*/;

/** "用户研究与前端（五人团队）· 在线演示版 · example.com": the role, where to see it, and whatever else it says. */
function subtitleOf(texts: string[]): { role?: string; left: string; lines: number } {
  const first = texts[0]?.trim() ?? '';
  if (!first.includes('·') || BULLET.test(first) || STARTS_A_POINT.test(first)) return { left: '', lines: 0 };
  let lines = 1;
  // It goes on while a dot or an address says so.
  while (lines < texts.length && (/·\s*$/.test(texts[lines - 1]!) || /^\s*·/.test(texts[lines]!) || ADDRESS.test(texts[lines]!.trim()))) lines++;
  const parts = texts.slice(0, lines).join(' · ').split(DOT).map((x) => x.trim()).filter(Boolean);
  const role = parts[0] && parts[0].length <= MAX_ROLE && !ADDRESS.test(parts[0]) && ROLE_WORDS.test(toSimplified(parts[0])) ? parts.shift() : undefined;
  return { ...(role ? { role } : {}), left: parts.join(' · '), lines };
}

/** The first address in an entry goes to its link. The rest of the text stays, with any other address in it. */
function takeLink(text: string): { link?: string; text: string } {
  let link: string | undefined;
  const lines = text.split('\n').map((l) =>
    l.split(/(\s*·\s*)/).reduce((kept, part, i, all) => {
      if (i % 2 === 1) return kept;
      if (!link && ADDRESS.test(part.trim())) {
        link = part.trim();
        return kept;
      }
      return kept && part ? `${kept}${all[i - 1] || ' · '}${part}` : kept || part;
    }, ''),
  );
  return { ...(link ? { link: /^https?:/i.test(link) ? link : `https://${link}` } : {}), text: lines.filter((l) => l.trim()).join('\n') };
}

/** "Tide Tracker — React, Node" with a line or two under it, and no dates anywhere in the list. */
const NAME_AND_TAGLINE = /^(.{2,40}?)\s*(?:[—–|｜]+|\s-\s)\s*(.+)$/;

function projectsWithNoDates(section: number[], all: TextLine[]): DraftField[] {
  const entries: { name: string; line: number; about: string[]; date?: string }[] = [];
  for (const [n, i] of section.entries()) {
    const text = all[i]!.text.trim();
    if (!text) continue;
    // "TransitPulse | Python, FastAPI | github.com/…  2024" is long, and no sentence.
    const sentence = isProse(text) && !(/^[\p{Lu}\p{Script=Han}][^|｜]{1,40}[|｜]/u.test(text) && text.length <= 160 && !/[。.；;]$/.test(text));
    const m = sentence || STARTS_A_POINT.test(text) ? null : NAME_AND_TAGLINE.exec(text);
    // "Trail Map (github.com/a/b)    2024": one date at the end of a short line, and the name before it.
    const one = !sentence && !STARTS_A_POINT.test(text) && /(?:19|20)\d{2}(?:\s*[./年-]\s*\d{1,2}\s*月?)?\s*[)）]?$/.test(text) ? findDate(text) : null;
    const title = one?.rest.replace(/[(（]\s*[)）]/g, '').replace(/[\s,，|｜·–—-]+$/, '').trim();
    if (one && title && title.length <= 80 && (n === 0 || entries.length > 0) && entries.length < MAX_ENTRIES) {
      const parts = NAME_AND_TAGLINE.exec(title);
      const bracket = /^(.{2,60}?)\s*[(（]([^)）]+)[)）]$/.exec(title);
      const link = bracket && ADDRESS.test(bracket[2]!.trim()) ? bracket[2]!.trim() : '';
      const name = link ? bracket![1]!.trim() : parts ? parts[1]!.trim() : title;
      entries.push({ name, line: i, about: [link, parts && !link ? parts[2]!.trim() : ''].filter(Boolean), date: one.monthGuessed ? `${one.value.slice(0, 4)}-12` : one.value });
      continue;
    }
    const starts = m && !ABOUT_A_PROJECT.test(toSimplified(m[1]!.trim())) && (n === 0 || entries.length > 0);
    if (starts && entries.length < MAX_ENTRIES) entries.push({ name: m[1]!.trim(), line: i, about: [m[2]!.trim()] });
    else if (entries.length > 0) entries[entries.length - 1]!.about.push(all[i]!.text);
  }
  return entries.flatMap((e, n) => {
    const { link, text } = takeLink(unwrapped(e.about));
    return [
      ...(e.date ? [check(`projects.${n}.endDate`, e.date, e.line)] : []),
      check(`projects.${n}.name`, e.name, e.line),
      ...(link ? [check(`projects.${n}.link`, link, e.line)] : []),
      ...(text ? [check(`projects.${n}.description`, text, e.line)] : []),
    ];
  });
}

export function readProjects(section: number[], all: TextLine[]): DraftField[] {
  const dated = blocksOf(section, all);
  // Dates on the last line of each entry say nothing about where one with no dates would start.
  const datesLead = dated.length === 0 || dated[0]!.anchor === section[0] || namesProject(all[section[0]!]!);
  const starts = new Map<number, Block | null>(dated.map((b) => [b.anchor, b]));
  if (datesLead) for (const i of section) if (!starts.has(i) && namesProject(all[i]!)) starts.set(i, null);
  // One made in a single month, among others with a span: "Recipe Finder | React, Firebase    Aug 2024".
  if (datesLead && starts.size > 0) {
    for (const i of section) {
      const text = all[i]!.text.trim();
      if (starts.has(i) || isProse(text) || STARTS_A_POINT.test(text) || findDateRange(text)) continue;
      const one = findDate(text);
      if (!one || one.monthGuessed || !/\d\s*月?$/.test(text) || !/[|｜]|\s{2,}/.test(text) || one.rest.trim().length < 3) continue;
      starts.set(i, { lines: [i], anchor: i, range: { start: one.value, end: one.value, current: false, monthGuessed: true, rest: one.rest.trim(), leads: false, trails: true, one: true } });
    }
  }
  const place = new Map(section.map((line, at) => [line, at]));
  if (starts.size === 0) return projectsWithNoDates(section, all);
  const anchors = [...starts.keys()].sort((a, b) => place.get(a)! - place.get(b)!).slice(0, MAX_ENTRIES);

  let entry = 0;
  return anchors.flatMap((anchor, n) => {
    if (namesProject(all[anchor]!) && SEVERAL_PROJECTS.test(toSimplified(all[anchor]!.cells[0]!.trim()))) return [];
    const prefix = `projects.${entry++}`;
    const block = starts.get(anchor) ?? null;
    const line = all[anchor]!;
    const to = n + 1 < anchors.length ? place.get(anchors[n + 1]!)! : section.length;
    const own = datesLead ? section.slice(place.get(anchor)!, to) : block!.lines;
    const out: DraftField[] = [];
    const about: string[] = [];
    let role: string | undefined;
    // 担任角色：核心开发, 技术栈：Go、Redis: each on a line of its own.
    const rest = own.filter((i) => i !== anchor).flatMap((i) => {
      const said = all[i]!.text;
      const part = /^(?:担任角色|项目角色|我的角色|本人角色|角色|担任职务|项目职务|(?:my |project )?role)\s*[:：]\s*(.{2,30})$/i.exec(said.replace(BULLET, '').trim());
      // 主设计师 alone on the line under the name.
      if (!role && block && i === own[own.indexOf(anchor) + 1] && [...said.trim()].length <= 12 && /^\p{Script=Han}+$/u.test(said.trim()) && /(?:师|负责人|组长|队长|开发|成员|经理|产品|测试|策划|运营)$/.test(toSimplified(said.trim())) && !WHAT_WAS_DONE_ZH.test(toSimplified(said.trim()))) {
        role = said.trim();
        return [];
      }
      if (part && !role && !/[，,。；;]/.test(part[1]!)) {
        role = part[1]!.trim();
        return [];
      }
      const tools = /^(?:项目)?(?:技术栈|使用技术|所用技术|开发环境|开发工具|技术选型|tech(?:nology)? stack|technologies(?: used)?|tools(?: used)?)\s*[:：]\s*(.{2,200})$/i.exec(said.replace(BULLET, '').trim());
      if (tools && !out.some((f) => f.path === `${prefix}.tools`)) out.push(check(`${prefix}.tools`, tools[1]!.trim(), i));
      return [said];
    });
    if (namesProject(line)) {
      // Its description can say when it was made: those dates are its own, and the words stay as they are.
      if (block) out.push(...datesOf(prefix, block));
      out.push(check(`${prefix}.name`, line.cells[0]!.trim(), anchor));
      rest.unshift(line.cells[1]!);
    } else if (block) {
      out.push(...datesOf(prefix, block));
      // Set larger than the rest of its line: the name, and what follows it is a tagline.
      const lead = line.lead ? (findDateRange(line.lead)?.rest ?? line.lead).trim() : '';
      const tagline = lead && block.range.rest.startsWith(lead) ? block.range.rest.slice(lead.length).trim() : '';
      // 项目一：订单中台重构（2022.03-2022.11）: the number and the empty brackets are no part of its name.
      const pieces = tagline ? [lead] : piecesOf(line, block.range).map((p) => p.replace(/\s*[(（]\s*[)）]/g, '').replace(/^(?:项目|project)\s*(?:[一二三四五六七八九十]|\d{1,2})\s*[:：、.]\s*/i, '').trim()).filter(Boolean);
      if (tagline) about.push(tagline);
      // The name can stand on the line above its dates.
      const above = pieces[0] || own[0] === anchor ? undefined : own.find((i) => i < anchor && !isProse(all[i]!.text));
      if (above !== undefined) {
        const [name, ...more] = piecesOf(all[above]!, null);
        if (name) out.push(check(`${prefix}.name`, name, above));
        role ??= more[0];
        rest.splice(rest.indexOf(all[above]!.text), 1);
      } else {
        // 共享单车需求预测（课程项目，队长）: the part someone had in it is said in the brackets.
        const bracket = pieces[0] ? /^(.{2,60}?)\s*[(（]([^()（）]+)[)）]$/.exec(pieces[0]) : null;
        const said = bracket?.[2]!.split(/\s*[,，、/]\s*/) ?? [];
        const part = said.find((x) => PART_IN_IT.test(toSimplified(x)));
        const others = said.filter((x) => x !== part);
        if (part) role = part;
        if (pieces[0]) out.push(check(`${prefix}.name`, part ? `${bracket![1]!}${others.length > 0 ? `（${others.join('，')}）` : ''}` : pieces[0], anchor));
        // "Bus Delay Predictor | Python, XGBoost": what it was made with is no role.
        if (pieces[1] && IS_A_ROLE.test(toSimplified(pieces[1]))) role = pieces[1];
        else if (pieces.length > 1) about.push(pieces.slice(1).join(', '));
      }
    }
    const subtitle = role || namesProject(line) ? { left: '', lines: 0 } : subtitleOf(rest);
    role ??= 'role' in subtitle ? subtitle.role : undefined;
    if (role) out.push(check(`${prefix}.role`, role, anchor));
    const { link, text } = takeLink([...about, subtitle.left, unwrapped(rest.slice(subtitle.lines))].filter(Boolean).join('\n'));
    if (link) out.push(check(`${prefix}.link`, link, anchor));
    if (text) out.push(check(`${prefix}.description`, text, own.find((i) => i !== anchor) ?? anchor));
    return out;
  });
}

const LIST_MARK = /[,，、;；|｜/]|\s·\s/;
const LANGUAGE_GROUP = /^(?:语言|语言能力|外语|languages?|spoken(?: languages?)?|languages? spoken)$/i;
/** "中文（母语）": only what the words say outright. How good "taught in English" makes someone is for them to say. */
const PROFICIENCY: [RegExp, string][] = [
  [/母语|native|mother tongue/i, 'native'],
  [/流利|fluent|full professional/i, 'fluent'],
  [/limited working/i, 'intermediate'],
  [/熟练|proficient|professional|business(?: level)?|商务/i, 'proficient'],
  [/conversational|intermediate|日常交流|日常会话|中级/i, 'intermediate'],
  [/basic|beginner|elementary|基础|入门|初级/i, 'basic'],
  [/^C[12]\b/, 'proficient'],
  [/^B[12]\b/, 'intermediate'],
  [/^A[12]\b/, 'basic'],
];

const SKILL_GROUP = /^((?=\S*[\p{L}])[\p{L}&/ ]{2,28}?)\s*[:：]\s*(.+)$/u;
/** Tongues people list on resumes. "Languages: Python, SQL" names none of them. */
export const SPOKEN = /^(?:英语|英文|中文|汉语|普通话|国语|粤语|广东话|日语|日文|韩语|法语|德语|西班牙语|俄语|葡萄牙语|意大利语|阿拉伯语|越南语|泰语|印尼语|马来语|印地语|english|chinese|mandarin(?: chinese)?|cantonese|japanese|korean|french|german|spanish|russian|portuguese|italian|arabic|vietnamese|thai|indonesian|malay|hindi|urdu|punjabi|bengali|nepali|sinhala|tamil|greek|dutch|(?:te reo )?m[aā]ori|turkish|persian|farsi|polish|swedish|norwegian|danish|finnish|icelandic|czech|slovak|hungarian|romanian|bulgarian|croatian|serbian|ukrainian|hebrew|swahili|burmese|khmer|lao|mongolian|telugu|marathi|gujarati|malayalam|kannada|filipino|tagalog|irish|welsh|gaelic|catalan|basque|galician|estonian|latvian|lithuanian|slovene|slovenian|bosnian|macedonian|albanian|armenian|georgian|kazakh|uzbek|amharic|somali|yoruba|igbo|zulu|afrikaans|samoan|tongan|fijian|hokkien|hakka|teochew|shanghainese|闽南语|客家话|潮汕话|上海话|蒙古语|藏语|维吾尔语|哈萨克语|朝鲜语|荷兰语|波兰语|土耳其语|波斯语|希腊语|瑞典语|auslan)$/i;
/** Excel（熟练）, 熟练使用 Figma: how well, beside the name. */
const HOW_WELL_AFTER = /\s*[(（](?:熟练|精通|熟悉|了解|掌握|入门|基础|良好|proficient|expert|advanced|intermediate|basic|beginner|familiar)[)）]$/i;
const HOW_WELL_COMMA = /[,，]\s*(?=(?:能|会|可)?(?:熟练|精通|熟悉|了解|掌握))/;
/** One thing with a stroke in its name. */
const ONE_NAME = /\b(?:S\/4HANA|CI\/CD|A\/B|TCP\/IP|UI\/UX|UX\/UI|PL\/SQL|I\/O|B\/S|C\/S)\b/gi;
const STROKE = '\uE001';
const HOW_WELL_BEFORE = /^(?:能够|能|可以|会)?(?:熟练(?:地)?|精通|熟悉|了解|掌握)?(?:使用|运用|掌握|操作|应用)?(?=\s*[A-Za-z\p{Script=Han}])/u;
/** A line that says what someone can work with, wherever it stands. */
export const SAYS_A_SKILL = /^(?:能够|能|可以|会)?(?:熟练(?:地)?|精通|熟悉|掌握)(?:使用|运用|掌握|操作|应用)?\s*[A-Za-z\p{Script=Han}]/u;
const withoutHowWell = (name: string): string => {
  const bare = name.replace(HOW_WELL_AFTER, '');
  return (SAYS_A_SKILL.test(bare) || /^了解\s*[A-Za-z]/.test(bare) ? bare.replace(HOW_WELL_BEFORE, '') : bare).trim();
};

interface SkillLine {
  group: string;
  text: string;
  line: number;
}

/** "研究    访谈提纲、现场观察": the first cell names the group, and a line with no group goes on with the one above. */
function skillLines(section: number[], all: TextLine[]): SkillLine[] {
  const out: SkillLine[] = [];
  for (const i of section) {
    const l = all[i]!;
    const grouped = l.labelled && l.cells.length === 2 && !LIST_MARK.test(l.cells[0]!) && (LIST_MARK.test(l.cells[1]!) || LANGUAGE_GROUP.test(toSimplified(l.cells[0]!)));
    const open = out[out.length - 1];
    if (grouped) out.push({ group: toSimplified(l.cells[0]!.trim()), text: l.cells[1]!, line: i });
    else if (open?.group && !l.labelled && !NUMBERED.test(l.text) && !SKILL_GROUP.test(l.text.replace(BULLET, ''))) {
      const tight = /[\p{Script=Han}、]$/u.test(open.text) && /^\p{Script=Han}/u.test(l.text);
      open.text += `${tight ? '' : ' '}${l.text.trim()}`;
    } else {
      const [plain, ...more] = l.text.replace(BULLET, '').replace(NUMBERED, '').replace(/[。；;]\s*$/, '').replace(/\s*[•●▪]\s*/g, '; ').split(/\s*[;；]\s*(?=[\p{L}/ ]{2,14}[:：])/u) as [string, ...string[]];
      // "Tools: Git, Docker", 编程语言：Python、C++: the words before the colon name the group.
      const named = SKILL_GROUP.exec(plain);
      out.push(named ? { group: toSimplified(named[1]!.trim()), text: named[2]!, line: i } : { group: '', text: plain, line: i });
      // 语言：Go、Java；中间件：Kafka: two groups on one line.
      for (const part of more) {
        const next = SKILL_GROUP.exec(part)!;
        if (next) out.push({ group: toSimplified(next[1]!.trim()), text: next[2]!, line: i });
      }
    }
  }
  return out;
}

/** 语言：Go、Java, "Languages: Python, SQL": what one writes programs in. */
const namesSpoken = (text: string): boolean => text.split(/[,，、;；|/·]/).some((x) => SPOKEN.test(toSimplified(x.replace(/[(（].*$/, '').trim())) || /语$/.test(x.replace(/[(（].*$/, '').trim()));

/** The languages in a "语言" group, which has its own place on a form. `tested`: a list of English tests is entry 0. */
export function readLanguages(section: number[], all: TextLine[], tested: boolean, own: number[] = []): DraftField[] {
  let next = tested ? 1 : 0;
  const listed = own.map((i): SkillLine => ({ group: '语言', text: all[i]!.text.replace(BULLET, ''), line: i }));
  const seen = new Set<string>();
  return [...skillLines(section, all).filter((s) => LANGUAGE_GROUP.test(s.group) && namesSpoken(s.text)), ...listed].flatMap((s) =>
    s.text.split(/\s*[、;；|｜]\s*|\s+[/／]\s+|\s+·\s+|\s*[,，]\s*(?![^(（]*[)）])/).flatMap((item) => {
      // 英语 CET-4: the test is said beside the language.
      const test = tested ? null : /\s*((?:CET|TEM)[-\s]?[468]|专[四八]|[四六]级)\s*$/i.exec(item.trim());
      // "Arabic – native", "English: fluent", 英语（流利）.
      const said = (test ? item.trim().slice(0, test.index) : item.trim()).replace(/^([\p{L} ]{2,20}?)\s*(?:[:：]|\s[–—-])\s*(\S.{1,40})$/u, (_all: string, name: string, level: string) => `${name} (${level.replace(/[()（）]/g, ' ').trim()})`);
      const m = /^([\p{L} ]{2,20}?)\s*(?:[(（](.*)[)）])?$/u.exec(said);
      // Under a heading of its own, or after "Languages:", only what is known to be one: Python is a language too.
      if (!m || (!/^(?:语言|语言能力|外语)$/.test(s.group) || listed.includes(s) ? !SPOKEN.test(toSimplified(m[1]!.trim())) : false)) return [];
      if (seen.has(m[1]!.trim().toLowerCase())) return [];
      seen.add(m[1]!.trim().toLowerCase());
      const n = tested && /^(?:英语|english)$/i.test(m[1]!) ? 0 : next++;
      const level = PROFICIENCY.find(([re]) => re.test(m[2] ?? ''))?.[1];
      return [check(`languages.${n}.language`, m[1]!, s.line), ...(level ? [check(`languages.${n}.proficiency`, level, s.line)] : []), ...(test ? [check(`languages.${n}.certificate`, test[1]!, s.line)] : [])];
    }),
  );
}

/** 英语：CET-6（530分），能阅读英文文献: about a language, and no skill. */
const LANGUAGE_OF_ITS_OWN = (group: string): boolean => SPOKEN.test(toSimplified(group)) || /^(?:英语|外语|语言)(?:水平|能力|技能)$/.test(toSimplified(group));

/** Names in a list, one a line or several with separators between. */
/** 证书：PMP（2023/05） among the skills: papers, which the certificates take. */
export const PAPERS_GROUP = /^(?:资格|职业|专业|所获|持有|技能)?(?:证书|资格证)|^(?:certificates?|certifications?|licen[cs]es?)$/i;

export function readSkills(section: number[], all: TextLine[]): DraftField[] {
  const out: DraftField[] = [];
  const seen = new Set<string>();
  for (const { group, text, line } of skillLines(section, all)) {
    if (LANGUAGE_OF_ITS_OWN(group) || PAPERS_GROUP.test(group)) continue;
    if (LANGUAGE_GROUP.test(group) && (group === '外语' || namesSpoken(text))) continue;
    if (/^(?:driving|drivers?|driver's) licen[cs]e$|^驾(?:照|驶证)$/i.test(group)) continue;
    // Where stronger marks part the skills, a comma is inside one of them.
    const marks = group && /[、;；]|\s·\s/.test(text) ? /\s*[、;；|｜/]\s*(?![^(（]*[)）])|\s+·\s+/ : /\s*[,，、;；|｜/]\s*(?![^(（]*[)）])|\s+·\s+/;
    // Excel (advanced: pivot tables, Power Query): the brackets say what with, and name no skill of their own.
    const named = text.replace(/\s*[(（][^()（）]*[:：,，、][^()（）]*[)）]/g, '').replace(ONE_NAME, (m) => m.replace('/', STROKE)).split(HOW_WELL_COMMA).flatMap((x) => x.split(marks)).map((x) => x.replaceAll(STROKE, '/')).flatMap((x) => (x.trim().length > MAX_SKILL ? x.split(/\s*[,，]\s*/) : [x]));
    for (const raw of named) {
      // 持有初级会计职称, 中级已过两科: a paper, or part of one.
      if (/^(?:持有|已?取得|已?考取|已通过)|已(?:通)?过.{1,3}[科门]$/.test(toSimplified(raw.trim()))) continue;
      // 英语 CET-6（530）: a test, which the languages hold.
      if (testsNamed(raw).length > 0) continue;
      const name = withoutHowWell(raw.trim());
      if (!name || name.length > MAX_SKILL || seen.has(name.toLowerCase())) continue;
      seen.add(name.toLowerCase());
      if (out.length >= MAX_SKILLS) return out;
      out.push(check(`skills.${out.length}.name`, name, line));
    }
  }
  return out;
}
