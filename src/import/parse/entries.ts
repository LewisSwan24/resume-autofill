// Education, jobs and projects: a date range marks each entry, and the words around it say what is what.
import { OPTION_SYNONYMS } from '../../dictionary';
import { normalizeLabel, toSimplified } from '../../dictionary/normalize';
import type { TextLine } from '../extract/types';
import { findDateRange, type DateRange } from './dates';
import type { DraftField } from './types';

const BULLET = /^[\s•·●▪■◦\-–—*]+/;
const SCHOOL_WORDS = /(?:大学|学院|学校|中学|高中|university|institute|college|school|academy|polytechnic|tafe)/i;
const COMPANY_WORDS = /(?:公司|集团|有限|银行|医院|研究院|工作室|事务所|\bpty\b|\bltd\b|\binc\b|\bllc\b|\bcorp\b|\bgmbh\b|\bgroup\b|\bstudio\b|\bagency\b|\bbank\b|\bconsulting\b|\bnetworks?\b|\blogistics\b|\bfreight\b|\bsoftware\b|\btechnolog(?:y|ies)\b|\bsolutions\b|\bsystems\b|\blabs?\b|\bpartners\b)/i;
const TITLE_WORDS = /(?:工程师|经理|总监|主管|专员|助理|设计师|分析师|顾问|实习生|负责人|开发|架构师|产品|运营|\bengineer\b|\bdeveloper\b|\bmanager\b|\bdesigner\b|\banalyst\b|\bconsultant\b|\bintern\b|\bgraduate\b|\blead\b|\bdirector\b|\bofficer\b|\bcoordinator\b|\bassistant\b|\barchitect\b|\bspecialist\b|\bhead of\b|\bresearcher\b)/i;

/** Long, or ending as a sentence ends: what someone did there, and no name or title. */
const isProse = (t: string): boolean => /[。.；;]$/.test(t) || t.length > 60 || BULLET.test(t) || startsWithWhatWasDone(t);

const DID = /^(?:\p{Lu}\p{Ll}+ed|Led|Built|Ran|Won|Made|Wrote|Drove|Grew|Cut|Sold|Held|Taught|Began|Brought|Kept|Met|Set|Took)\s/u;
/** "Led the migration Mar 2019 - Jun 2019". A company can start the same way, and then it says so. */
function startsWithWhatWasDone(t: string): boolean {
  return DID.test(t) && !COMPANY_WORDS.test(t) && !TITLE_WORDS.test(t) && !SCHOOL_WORDS.test(t);
}

/** More than anyone has held. Past this a file is only trying to be slow. */
const MAX_ENTRIES = 40;
const MAX_SKILLS = 100;
const MAX_SKILL = 40;
/** Past this a line that starts with dates is a paragraph all the same. */
const MAX_DATED_LINE = 200;

const COUNTRY = /^(?:中国|中国香港|香港|澳大利亚|澳洲|英国|美国|加拿大|新加坡|新西兰|日本|韩国|德国|法国|荷兰|爱尔兰|china|hong kong|australia|united kingdom|uk|united states|usa|canada|singapore|new zealand|japan|germany|france|netherlands|ireland)$/i;
const HONORS = /荣誉|优秀毕业|\bhonou?rs\b|\bdistinction\b|\bfirst class\b|cum laude/i;

/** Degrees by their letters, which stand before the subject with no "of": "BSc Computer Science". */
const DEGREE_LETTERS: [RegExp, string][] = [
  [/^(?:PhD|DPhil)\b\.?/, 'phd'],
  [/^(?:MSc|MEng|MDes|MPhil|MRes)\b/, 'master'],
  [/^(?:BSc|BEng|BDes|BCom|BTech)\b/, 'bachelor'],
];

function degreeIn(text: string): { code: string; matched: string } | null {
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

/** Pieces of the text beside the dates: cells, or comma-separated in a plain line. */
function piecesOf(line: TextLine, range: DateRange | null): string[] {
  const cells = line.cells.length > 1 ? line.cells : [line.text];
  const pieces = cells.flatMap((c) => {
    const inner = range ? (findDateRange(c)?.rest ?? c) : c;
    // A single space keeps "Bachelor of Design" whole and is all that stands between 虚构大学 and 硕士.
    return inner.split(/\s*[,，|｜]\s*|\s{2,}|　+|(?<=\p{Script=Han}) (?=\p{Script=Han})/u);
  });
  return pieces.map((p) => p.trim()).filter(Boolean);
}

interface Block {
  /** Lines of one entry, the one with the dates included. */
  lines: number[];
  anchor: number;
  range: DateRange;
}

/** Dates on an entry's first line, or on its last: the first date in the section says which this file does. */
function blocksOf(section: number[], all: TextLine[]): Block[] {
  const anchors = section.flatMap((i) => {
    // A date inside what someone did there is part of the story, and starts no new entry.
    // A long line that starts with the dates is an entry with its tagline beside it, not a sentence that mentions them.
    const text = all[i]!.text.trim();
    const range = findDateRange(text);
    if (!range || (isProse(text) && !(range.leads && text.length <= MAX_DATED_LINE))) return [];
    return [{ i, range }];
  }).slice(0, MAX_ENTRIES);
  if (anchors.length === 0) return [];
  const datesLast = anchors[0]!.i !== section[0];
  return anchors.map(({ i, range }, n) => {
    if (datesLast) {
      const from = n === 0 ? section[0]! : anchors[n - 1]!.i + 1;
      return { lines: section.filter((x) => x >= from && x <= i), anchor: i, range };
    }
    const next = anchors[n + 1]?.i ?? Infinity;
    return { lines: section.filter((x) => x >= i && x < next), anchor: i, range };
  });
}

function datesOf(prefix: string, b: Block): DraftField[] {
  const beside = toSimplified(b.range.rest);
  // Dates on a line that names no employer, school or role could be the dates of anything.
  const certainty = b.range.monthGuessed || !(COMPANY_WORDS.test(beside) || TITLE_WORDS.test(beside) || SCHOOL_WORDS.test(beside)) ? 'check' : 'high';
  const out: DraftField[] = [{ path: `${prefix}.startDate`, value: b.range.start, certainty, line: b.anchor }];
  if (b.range.current) out.push({ path: `${prefix}.current`, value: 'true', certainty: 'high', line: b.anchor });
  else out.push({ path: `${prefix}.endDate`, value: b.range.end!, certainty, line: b.anchor });
  return out;
}

const check = (path: string, value: string, line: number): DraftField => ({ path, value, certainty: 'check', line });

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
  if (!range || (isProse(t) && !(range.leads && t.length <= MAX_DATED_LINE))) return null;
  return SCHOOL_WORDS.test(toSimplified(range.rest)) || degreeIn(range.rest) ? 'degree' : 'other';
}

/** One course, or a run of them, on a line of its own. */
export const courseLine = (text: string): string => text.replace(BULLET, '').trim();

/** "主修课程：人机交互、设计心理学", "Relevant coursework: Interaction Design" inside a degree. */
const COURSES_LABEL = /^(?:(?:相关|主修|主要|已修|核心|专业)?课程|(?:relevant |selected |key )?(?:course ?work|courses))\s*[:：]\s*(.+)$/i;

export function readEducation(section: number[], all: TextLine[], start = 0): DraftField[] {
  return blocksOf(section, all).flatMap((b, n) => {
    const prefix = `education.${start + n}`;
    const out = datesOf(prefix, b);
    let school: string | null = null;
    let degree: string | null = null;
    let major: string | null = null;
    for (const i of b.lines) {
      const line = all[i]!;
      const courses = i === b.anchor ? null : COURSES_LABEL.exec(toSimplified(line.text.trim()));
      if (courses) {
        // The label is read in simplified Chinese; the courses keep the file's own characters.
        out.push(check(`${prefix}.courses`, line.text.trim().slice(line.text.trim().length - courses[1]!.length), i));
        continue;
      }
      // Its commas are inside what it says: "Brisbane, Australia".
      const whole = i !== b.anchor && line.cells.length === 1 && namesSchool(line.text);
      if (i !== b.anchor && !whole && isProse(line.text)) continue;
      for (const piece of whole ? [line.text.trim()] : piecesOf(line, i === b.anchor ? b.range : null)) {
        const letters: [RegExp, string] | undefined = degree ? undefined : DEGREE_LETTERS.find(([re]) => re.test(piece));
        if (letters) {
          degree = letters[1];
          out.push(check(`${prefix}.degree`, letters[1], i));
          const subject = piece.replace(letters[0], '').replace(/^\s*(?:in\s+)?/, '').trim();
          if (subject && !major) {
            major = subject;
            out.push(check(`${prefix}.major`, major, i));
          }
          continue;
        }
        const found = degreeIn(piece);
        // "Bachelor of Design" gives both, "本科" gives one, and a school can hold a degree's word without being one.
        if (!school && SCHOOL_WORDS.test(toSimplified(piece))) {
          // "Example University · United Kingdom": the rest says where it is, or how it went.
          const [name, ...about] = piece.split(/\s+[·•]\s+/);
          school = name!;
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
          const before = piece.slice(0, piece.toLowerCase().indexOf(found.matched.toLowerCase())).trim();
          const subject = /\bof\s+(.+)$/i.exec(piece)?.[1]?.trim() || before;
          if (subject && !major) {
            major = subject;
            out.push(check(`${prefix}.major`, major, i));
          }
          continue;
        }
        if (!major && !found && !/^\d/.test(piece)) {
          // A subject and a degree written as one: "计算机科学与技术　本科" was already split on the space.
          major = piece;
          out.push(check(`${prefix}.major`, piece, i));
        }
      }
    }
    return out;
  });
}

export function readJobs(section: number[], all: TextLine[], start: number, kind: 'full_time' | 'internship'): DraftField[] {
  return blocksOf(section, all).flatMap((b, n) => {
    const prefix = `work.${start + n}`;
    const out = datesOf(prefix, b);
    if (kind === 'internship') out.push({ path: `${prefix}.kind`, value: 'internship', certainty: 'high', line: b.anchor });
    const pieces: { text: string; line: number }[] = [];
    const prose: string[] = [];
    let proseLine = -1;
    for (const i of b.lines) {
      const line = all[i]!;
      if (i !== b.anchor && isProse(line.text)) {
        prose.push(line.text.replace(BULLET, '').trim());
        if (proseLine < 0) proseLine = i;
        continue;
      }
      if (prose.length > 0) {
        prose.push(line.text.trim());
        continue;
      }
      for (const text of piecesOf(line, i === b.anchor ? b.range : null)) pieces.push({ text, line: i });
    }
    const company = pieces.find((p) => COMPANY_WORDS.test(toSimplified(p.text)) && !TITLE_WORDS.test(toSimplified(p.text))) ?? null;
    const title = pieces.find((p) => p !== company && TITLE_WORDS.test(toSimplified(p.text))) ?? null;
    const left = pieces.filter((p) => p !== company && p !== title);
    const companyFound = company ?? left.shift() ?? null;
    const titleFound = title ?? left.shift() ?? null;
    if (companyFound) out.push(check(`${prefix}.company`, companyFound.text, companyFound.line));
    if (titleFound) out.push(check(`${prefix}.position`, titleFound.text, titleFound.line));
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
const ROLE_WORDS = /设计|研究|开发|测试|负责|定义|验收|前端|后端|全栈|产品|运营|策划|独立完成|\b(?:design|research|develop|front-?end|back-?end|full-?stack|testing|lead|acceptance|mechanics|product|owner)/i;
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

export function readProjects(section: number[], all: TextLine[]): DraftField[] {
  const dated = blocksOf(section, all);
  // Dates on the last line of each entry say nothing about where one with no dates would start.
  const datesLead = dated.length === 0 || dated[0]!.anchor === section[0] || namesProject(all[section[0]!]!);
  const starts = new Map<number, Block | null>(dated.map((b) => [b.anchor, b]));
  if (datesLead) for (const i of section) if (!starts.has(i) && namesProject(all[i]!)) starts.set(i, null);
  const place = new Map(section.map((line, at) => [line, at]));
  const anchors = [...starts.keys()].sort((a, b) => place.get(a)! - place.get(b)!).slice(0, MAX_ENTRIES);

  let entry = 0;
  return anchors.flatMap((anchor, n) => {
    if (namesProject(all[anchor]!) && SEVERAL_PROJECTS.test(toSimplified(all[anchor]!.cells[0]!.trim()))) return [];
    const prefix = `projects.${entry++}`;
    const block = starts.get(anchor) ?? null;
    const line = all[anchor]!;
    const to = n + 1 < anchors.length ? place.get(anchors[n + 1]!)! : section.length;
    const own = datesLead ? section.slice(place.get(anchor)!, to) : block!.lines;
    const rest = own.filter((i) => i !== anchor).map((i) => all[i]!.text);
    const out: DraftField[] = [];
    const about: string[] = [];
    let role: string | undefined;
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
      const pieces = tagline ? [lead] : piecesOf(line, block.range);
      if (tagline) about.push(tagline);
      if (pieces[0]) out.push(check(`${prefix}.name`, pieces[0], anchor));
      role = pieces[1];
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
const LANGUAGE_GROUP = /^(?:语言|语言能力|外语|languages?)$/i;
/** "中文（母语）": only what the words say outright. How good "taught in English" makes someone is for them to say. */
const PROFICIENCY: [RegExp, string][] = [
  [/母语|native|mother tongue/i, 'native'],
  [/流利|fluent/i, 'fluent'],
  [/熟练|proficient|professional/i, 'proficient'],
];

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
    else if (open?.group && !l.labelled) {
      const tight = /[\p{Script=Han}、]$/u.test(open.text) && /^\p{Script=Han}/u.test(l.text);
      open.text += `${tight ? '' : ' '}${l.text.trim()}`;
    } else out.push({ group: '', text: l.text.replace(BULLET, ''), line: i });
  }
  return out;
}

/** The languages in a "语言" group, which has its own place on a form. `tested`: a list of English tests is entry 0. */
export function readLanguages(section: number[], all: TextLine[], tested: boolean): DraftField[] {
  let next = tested ? 1 : 0;
  return skillLines(section, all).filter((s) => LANGUAGE_GROUP.test(s.group)).flatMap((s) =>
    s.text.split(/\s*[、;；]\s*|\s+·\s+|\s*[,，]\s*(?![^(（]*[)）])/).flatMap((item) => {
      const m = /^([\p{L} ]{2,20}?)\s*(?:[(（](.*)[)）])?$/u.exec(item.trim());
      if (!m) return [];
      const n = tested && /^(?:英语|english)$/i.test(m[1]!) ? 0 : next++;
      const level = PROFICIENCY.find(([re]) => re.test(m[2] ?? ''))?.[1];
      return [check(`languages.${n}.language`, m[1]!, s.line), ...(level ? [check(`languages.${n}.proficiency`, level, s.line)] : [])];
    }),
  );
}

/** Names in a list, one a line or several with separators between. */
export function readSkills(section: number[], all: TextLine[]): DraftField[] {
  const out: DraftField[] = [];
  const seen = new Set<string>();
  for (const { group, text, line } of skillLines(section, all)) {
    if (LANGUAGE_GROUP.test(group)) continue;
    // Where stronger marks part the skills, a comma is inside one of them.
    const marks = group && /[、;；]|\s·\s/.test(text) ? /\s*[、;；|｜/]\s*|\s+·\s+/ : /\s*[,，、;；|｜/]\s*|\s+·\s+/;
    const named = text.split(marks).flatMap((x) => (x.trim().length > MAX_SKILL ? x.split(/\s*[,，]\s*/) : [x]));
    for (const raw of named) {
      const name = raw.trim();
      if (!name || name.length > MAX_SKILL || seen.has(name.toLowerCase())) continue;
      seen.add(name.toLowerCase());
      if (out.length >= MAX_SKILLS) return out;
      out.push(check(`skills.${out.length}.name`, name, line));
    }
  }
  return out;
}
