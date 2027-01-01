// What a job asks for that is either so or not: a degree, a graduation year, years of work, a language test, a
// certificate, the right to work, and the papers to send. Each is set beside what the resume says. It says what is on
// the page and what is in the resume, never whether to apply. Pure.
import { LANGUAGE_TEST_LABELS, isLanguageTestCode } from '../schema/languageTests';
import type { Resume } from '../schema';
import { countriesNamed } from '../dictionary/countries';
import { rightsCountry } from '../engine/rightsCountry';
import { moreAsked } from './moreConditions';

export type ConditionKind =
  | 'degree' | 'graduation' | 'years' | 'test' | 'certificate' | 'workRights' | 'party'
  | 'major' | 'school' | 'gpa' | 'average' | 'ranking' | 'days' | 'length' | 'language' | 'sponsorship' | 'arrangement' | 'when' | 'age' | 'clearance';
export interface Condition {
  kind: ConditionKind;
  /** What is asked, in few words of the page's own kind: 本科, 2027, 3, CET-6 500. */
  asked: string;
  /** What the resume has; empty when it says nothing. */
  has: string;
  state: 'met' | 'short' | 'unknown';
  /** "Preferred", not "required". */
  soft: boolean;
  /** The sentence it was read from. */
  said: string;
}

export interface Paper {
  id: PaperId;
  /** The resume already holds this file. */
  ready: boolean;
  said: string;
}

/** Set before a line that stands under a heading such as "Nice to have". */
const UNDER_SOFT = '\uE000';
const SOFT = /\uE000|优先|加分|更佳|最好|preferred|desirable|nice to have|a plus|advantage|bonus|ideally/i;
const SOFT_HEADING = /^[\s【\[#*•·\-–\d.、]*(?:nice[- ]to[- ]haves?|(?:preferred|desirable|desired|bonus)(?: (?:points?|skills?|qualifications?|criteria|experience|requirements?|but not essential))*|加分项|加分条件|优先条件|优先考虑|优先录用)[\s】\]*:：]*$/i;
const HEADING = /^[\s【\[#*]*[^,，。;；]{2,30}[】\]:：]\s*$|^\s*(?:requirements?|responsibilities|about (?:you|us|the role)|benefits|essential(?: criteria)?|how to apply|what we offer|what you(?:'|’)ll (?:do|bring|need)|任职要求|岗位要求|岗位职责|工作职责|职位要求|福利待遇|工作地点)\s*$/i;

/** Marks what stands under a heading of wishes, up to the next heading. */
function wishesMarked(text: string): string {
  let soft = false;
  return text
    .split('\n')
    .map((line) => {
      if (SOFT_HEADING.test(line)) {
        soft = true;
        return '';
      }
      if (HEADING.test(line)) soft = false;
      return soft && line.trim() ? UNDER_SOFT + line : line;
    })
    .join('\n');
}
const sentences = (text: string): string[] =>
  wishesMarked(text.normalize('NFKC'))
    .split(/[\n。;；!！]+|\.\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 1 && s.length < 400);

/** 本科及以上，985 优先: the wish belongs to its own clause, not to the degree before it. */
function softAt(said: string, at: number): boolean {
  if (said.startsWith(UNDER_SOFT) || /^(?:preferred|nice to have|desirable|ideally|加分|优先)/i.test(said)) return true;
  let from = 0;
  const clauses = said.split(/(?<=[,，])/);
  for (const [n, clause] of clauses.entries()) {
    from += clause.length;
    if (at >= from) continue;
    // 有相关经验者，优先考虑; "a Master's degree, preferred": said right after it.
    return SOFT.test(clause) || /^\s*(?:者)?(?:优先|更佳|preferred|desirable|(?:is )?a (?:plus|bonus))/i.test(clauses[n + 1] ?? '');
  }
  return false;
}
const softFor = (said: string, re: RegExp): boolean => softAt(said, Math.max(0, said.search(re)));

type Degree = 'high_school' | 'associate' | 'bachelor' | 'master' | 'phd';
const RANK: Readonly<Record<string, number>> = { high_school: 0, associate: 1, bachelor: 2, master: 3, phd: 4 };
const DEGREE_WORDS: readonly [Degree, RegExp][] = [
  ['associate', /大专|专科(?!医)|associate(?:'s)? degree|\bdiploma\b/i],
  ['bachelor', /本科|学士|bachelor|undergraduate degree|\bB\.?(?:Sc|A|Eng)\b/i],
  ['master', /硕士|研究生|master(?:'|’)?s? (?:degree|or)|master(?:'|’)s|\bM\.?Sc\b/i],
  ['phd', /博士|\bph\.?\s?d\b|doctorate|doctoral/i],
];
const DEGREE_CONTEXT = /学历|学位|以上|优先|统招|全日制|专业|\bdiploma in\b|\bcertificate (?:i|or)|bachelor of|master of|毕业|应届|在读|degree|qualification|bachelor(?:'|’)s|master(?:'|’)s|ph\.?d/i;

function degreeAsked(text: string): { degree: Degree; said: string; soft: boolean } | null {
  const found = sentences(text).flatMap((said) => {
    if (!DEGREE_CONTEXT.test(said)) return [];
    // 本科及以上, "bachelor's or master's": the least of them is what is needed.
    const least = DEGREE_WORDS.find(([, re]) => re.test(said));
    return least ? [{ degree: least[0], said, soft: softFor(said, least[1]) }] : [];
  });
  return found.find((f) => !f.soft) ?? found[0] ?? null;
}

const yearMonth = (date: string | null | undefined): number | null => {
  const m = /^(\d{4})-(\d{2})/.exec(date ?? '');
  return m ? Number(m[1]) * 12 + Number(m[2]) - 1 : null;
};
const shown = (months: number): string => `${Math.floor(months / 12)}-${String((months % 12) + 1).padStart(2, '0')}`;

/** 2027届, 2026年9月至2027年8月毕业, "graduating between July 2026 and December 2027". */
function graduationAsked(text: string, today: string): { from: number; to: number; asked: string; said: string } | null {
  for (const said of sentences(text)) {
    const range = /(20\d{2})\s*[年./-]\s*(\d{1,2})\s*月?(?:\s*\d{1,2}\s*日)?\s*(?:至|到|[-–—~～])\s*(20\d{2})\s*[年./-]\s*(\d{1,2})\s*月?/.exec(said);
    if (range && /毕业|graduat/i.test(said)) {
      const from = Number(range[1]) * 12 + Number(range[2]) - 1;
      const to = Number(range[3]) * 12 + Number(range[4]) - 1;
      if (Number(range[2]) <= 12 && Number(range[4]) <= 12 && to >= from) return { from, to, asked: `${shown(from)} – ${shown(to)}`, said };
    }
    const cohorts = [...said.matchAll(/(?<![第\d])(20\d{2}|\d{2})\s*届/g)].map((m) => (m[1]!.length === 2 ? 2000 + Number(m[1]) : Number(m[1])));
    if (cohorts.length > 0) {
      const [first, last] = [Math.min(...cohorts), Math.max(...cohorts)];
      // A cohort runs from September to the next August.
      return { from: (first - 1) * 12 + 8, to: last * 12 + 7, asked: first === last ? `${first}届` : `${first}–${last}届`, said };
    }
    // "Completed your degree within the last 24 months", 毕业两年内.
    const recent = /(?:graduated|completed|finished)[^.]{0,40}?\b(?:within|in) the (?:last|past) (\d{1,2}|two|three) (months?|years?)/i.exec(said) ?? /毕业([一二两三]|\d)(年)(?:以)?内/.exec(said);
    if (recent) {
      const n = ({ two: 2, three: 3, 一: 1, 二: 2, 两: 2, 三: 3 } as Record<string, number>)[recent[1]!.toLowerCase()] ?? Number(recent[1]);
      const now = yearMonth(today) ?? 0;
      const from = now - n * (/month/i.test(recent[2]!) ? 1 : 12);
      // "Or will complete" lets in who is still studying.
      return { from, to: /\bwill\b|about to|due to|即将|应届/i.test(said) ? now + 12 : now, asked: `≥ ${shown(from)}`, said };
    }
    const words = /graduat\w*[^.]{0,40}?\b(20\d{2})\b(?:\s*(?:or|and|to|[-–/])\s*(20\d{2}))?/i.exec(said);
    if (words) {
      const last = Number(words[2] ?? words[1]);
      return { from: Number(words[1]) * 12, to: last * 12 + 11, asked: words[2] ? `${words[1]}–${last}` : words[1]!, said };
    }
  }
  return null;
}

const CN_DIGITS = '一二三四五六七八九十';
/** The fewest years asked for. */
function yearsAsked(text: string): { years: number; said: string; soft: boolean } | null {
  for (const said of sentences(text)) {
    const zh = /(\d{1,2}|[一二两三四五六七八九十])\s*(?:[-–~～至到]\s*\d{1,2}\s*)?年\s*(?:\(含\)|（含）)?\s*(?:及?以上)?[^，,。]{0,16}?(?:经验|经历|工作)/.exec(said);
    const en = /(\d{1,2})\s*(?:\+|[-–]\s*\d{1,2}|to\s+\d{1,2}|or more)?\s*(?:\+\s*)?years?(?:'|’)?\s+(?:of\s+)?(?:[\w-]+\s+){0,5}?experience/i.exec(said) ?? /(?<![\d-])(\d{1,2})\s*\+\s*years?\s+(?:of|with|using|in)\s+(?!(?:age|study|university|school|full-time study|tertiary)\b)/i.exec(said);
    const raw = zh?.[1] ?? en?.[1];
    if (!raw) continue;
    const years = raw === '两' ? 2 : CN_DIGITS.includes(raw) ? CN_DIGITS.indexOf(raw) + 1 : Number(raw);
    if (years > 0 && years <= 20) return { years, said, soft: softAt(said, (zh ?? en)!.index) };
  }
  return null;
}

/** Months in work, two jobs at once counted once; internships only when there is nothing else is a matter for the reader. */
export function monthsWorked(resume: Pick<Resume, 'work'>, today: string): { jobs: number; internships: number } {
  const now = yearMonth(today) ?? 0;
  const count = (kinds: readonly string[]): number => {
    const months = new Set<number>();
    for (const w of resume.work) {
      const from = yearMonth(w.startDate);
      const to = w.current ? now : yearMonth(w.endDate);
      if (!kinds.includes(w.kind) || from === null || to === null) continue;
      for (let m = from; m <= Math.min(to, now) && months.size < 720; m++) months.add(m);
    }
    return months.size;
  };
  return { jobs: count(['full_time', 'part_time']), internships: count(['internship']) };
}

interface TestRule {
  code: string;
  re: RegExp;
}
const TESTS: readonly TestRule[] = [
  { code: 'cet6', re: /(?:CET\s*-?\s*6|(?:大学)?英语六级|(?:四[、/]?)?六级)/i },
  { code: 'cet4', re: /(?:CET\s*-?\s*4|(?:大学)?英语四级|四级)/i },
  { code: 'tem8', re: /(?:TEM\s*-?\s*8|专业八级|专八)/i },
  { code: 'tem4', re: /(?:TEM\s*-?\s*4|专业四级|专四)/i },
  { code: 'ielts', re: /(?:IELTS|雅思)/i },
  { code: 'toefl', re: /(?:TOEFL|托福)/i },
  { code: 'toeic', re: /(?:TOEIC|托业)/i },
  { code: 'pte', re: /\bPTE\b/i },
  { code: 'jlpt_n1', re: /(?:JLPT\s*-?\s*)?\bN1\b|日语一级/i },
  { code: 'jlpt_n2', re: /(?:JLPT\s*-?\s*)?\bN2\b|日语二级/i },
];
/** A higher one stands in for a lower one. */
const COVERS: Readonly<Record<string, readonly string[]>> = { cet4: ['cet6', 'tem4', 'tem8'], cet6: ['tem8'], tem4: ['tem8'], jlpt_n2: ['jlpt_n1'] };

function testScores(resume: Pick<Resume, 'languages'>): Map<string, string> {
  const out = new Map<string, string>();
  for (const entry of resume.languages) {
    for (const x of entry.tests) if (isLanguageTestCode(x.test)) out.set(x.test, x.score.trim());
    const written = entry.certificate.normalize('NFKC');
    for (const rule of TESTS) if (rule.re.test(written) && !out.has(rule.code)) out.set(rule.code, entry.score.trim());
  }
  return out;
}

function testConditions(text: string, resume: Resume): Condition[] {
  const have = testScores(resume);
  const out: Condition[] = [];
  const found = new Set<string>();
  for (const said of sentences(text)) {
    const named = TESTS.filter((r) => r.re.test(said) && !found.has(r.code));
    // 四级或六级, "IELTS or PTE": any of them will do, so they are one condition.
    const either = named.length > 1 && /或|\bor\b|\/|、/i.test(said);
    for (const group of either ? [named] : named.map((r) => [r])) {
      const least = /四六级|四、六级/.test(said) && group.some((r) => r.code === 'cet6') ? 'cet4' : null;
      const codes = [...group.map((r) => r.code), ...(least ? [least] : [])];
      codes.forEach((c) => found.add(c));
      const own = codes.flatMap((c) => [c, ...(COVERS[c] ?? [])]).find((c) => have.has(c));
      const mark = group.length === 1 ? new RegExp(`(?:${group[0]!.re.source})[^\\d，,。;；]{0,12}(\\d{1,3}(?:\\.\\d)?)`, 'i').exec(said)?.[1] : undefined;
      const score = own ? Number(/\d+(?:\.\d+)?/.exec(have.get(own) ?? '')?.[0] ?? NaN) : NaN;
      const same = own !== undefined && codes.includes(own);
      out.push({
        kind: 'test',
        asked: [group.map((r) => LANGUAGE_TEST_LABELS[r.code as keyof typeof LANGUAGE_TEST_LABELS]).join(' / '), mark ?? ''].filter(Boolean).join(' '),
        has: own ? [LANGUAGE_TEST_LABELS[own as keyof typeof LANGUAGE_TEST_LABELS], have.get(own) ?? ''].filter(Boolean).join(' ') : '',
        state: !own ? 'short' : mark && same ? (Number.isFinite(score) ? (score >= Number(mark) ? 'met' : 'short') : 'unknown') : 'met',
        soft: softFor(said, group[0]!.re),
        said,
      });
    }
  }
  return out;
}

const CERTIFICATES: readonly [string, RegExp][] = [
  ['CPA', /\bCPA\b|注册会计师/i],
  ['CFA', /\bCFA\b/i],
  ['ACCA', /\bACCA\b/i],
  ['PMP', /\bPMP\b/i],
  ['教师资格证', /教师资格/],
  ['法律职业资格证', /法律职业资格|司法考试|法考/],
  ['证券从业资格', /证券从业/],
  ['基金从业资格', /基金从业/],
  ['会计初级', /初级会计/],
  ['驾驶证 / Driver licence', /驾(?:驶证|照)|driver(?:'|’)?s?\s+licen[cs]e|driving licen[cs]e/i],
  ['普通话 / Putonghua', /普通话[^，。]{0,4}(?:等级|[一二]级|[甲乙]等)/],
  ['Working with Children Check', /working with children/i],
  ['Police check', /police check|无犯罪记录证明/i],
  ['First aid', /first aid certificate/i],
  ['AWS', /AWS certif/i],
];

function certificateConditions(text: string, resume: Resume): Condition[] {
  const own = [...resume.certificates.map((c) => c.name), ...resume.training.map((x) => x.certificate), ...resume.skills.map((s) => s.name)].map((x) => x.normalize('NFKC'));
  const lines = sentences(text);
  return CERTIFICATES.flatMap(([name, re]) => {
    const said = lines.find((l) => re.test(l));
    if (!said) return [];
    const has = own.find((o) => re.test(o)) ?? '';
    // A licence is one of the questions a resume holds.
    const licence = name.startsWith('驾驶证') ? resume.questions.driversLicence : null;
    if (!has && licence !== null) return [{ kind: 'certificate' as const, asked: name, has: licence ? (resume.questions.licenceClass.trim() || 'yes') : 'no', state: licence ? ('met' as const) : ('short' as const), soft: softFor(said, re), said }];
    return [{ kind: 'certificate' as const, asked: name, has, state: has ? ('met' as const) : ('short' as const), soft: softFor(said, re), said }];
  });
}

const RESIDENT = /(?:australian|new zealand|nz|us|u\.s\.|uk|canadian|singapore)?\s*(?:citizens?(?:hip)?|permanent residen(?:ts?|cy))[^.]{0,80}/i;
const RIGHTS = /(?:full|valid|unrestricted|existing|current|legal)[^.]{0,20}(?:work(?:ing)? rights|right to work|work authori[sz]ation|work permit|work visa)|authori[sz]ed to work|right to work in|eligible to work/i;

function workRightsCondition(text: string, resume: Resume): Condition | null {
  for (const said of sentences(text)) {
    const resident = RESIDENT.test(said) && /must|require|only|need|eligib|open to|applicants?/i.test(said);
    if (!resident && !RIGHTS.test(said)) continue;
    const { status, hasFullWorkRights } = resume.workRights;
    const settled = status === 'citizen' || status === 'permanent_resident';
    // Rights in one country say nothing of another.
    const named = countriesNamed(said);
    const own = rightsCountry(resume);
    const elsewhere = named.length > 0 && own !== null && !named.includes(own);
    const state = elsewhere || (status === null && hasFullWorkRights === null) ? 'unknown' : resident ? (settled ? 'met' : status === null ? 'unknown' : 'short') : settled || hasFullWorkRights ? 'met' : hasFullWorkRights === false || status === 'no_rights' ? 'short' : 'unknown';
    return { kind: 'workRights', asked: resident ? 'resident' : 'rights', has: status ?? '', state, soft: SOFT.test(said), said };
  }
  return null;
}

/** The conditions found in a job's text, each beside the resume. `today` is a local day. */
export function conditionsOf(text: string, resume: Resume, today: string): Condition[] {
  const out: Condition[] = [];
  const degree = degreeAsked(text);
  if (degree) {
    const best = resume.education.map((e) => e.degree).filter((d): d is Degree => d !== null && d in RANK).sort((a, b) => RANK[b]! - RANK[a]!)[0];
    out.push({ kind: 'degree', asked: degree.degree, has: best ?? '', state: !best ? 'unknown' : RANK[best]! >= RANK[degree.degree]! ? 'met' : 'short', soft: degree.soft, said: degree.said });
  }
  const graduation = graduationAsked(text, today);
  if (graduation) {
    const ends = resume.education.map((e) => yearMonth(e.endDate)).filter((m): m is number => m !== null);
    const last = ends.length > 0 ? Math.max(...ends) : null;
    out.push({ kind: 'graduation', asked: graduation.asked, has: last === null ? '' : shown(last), state: last === null ? 'unknown' : last >= graduation.from && last <= graduation.to ? 'met' : 'short', soft: false, said: graduation.said });
  }
  const years = yearsAsked(text);
  if (years) {
    const worked = monthsWorked(resume, today);
    const enough = worked.jobs >= years.years * 12;
    // Internships may or may not count: that is the employer's to say.
    const withInternships = worked.jobs + worked.internships >= years.years * 12;
    out.push({ kind: 'years', asked: String(years.years), has: worked.jobs + worked.internships === 0 ? '' : `${worked.jobs}+${worked.internships}`, state: enough ? 'met' : withInternships || worked.jobs + worked.internships === 0 ? 'unknown' : 'short', soft: years.soft, said: years.said });
  }
  out.push(...testConditions(text, resume), ...certificateConditions(text, resume));
  const party = sentences(text).find((s) => /中共党员|党员(?:优先|身份)|预备党员/.test(s));
  if (party) {
    const status = resume.basics.politicalStatus;
    out.push({ kind: 'party', asked: 'party_member', has: status ?? '', state: status === null ? 'unknown' : status === 'party_member' || status === 'probationary_party_member' ? 'met' : 'short', soft: softFor(party, /党员/), said: party });
  }
  const rights = workRightsCondition(text, resume);
  if (rights) out.push(rights);
  const seen = new Set(out.map((c) => `${c.kind}:${c.asked}`));
  for (const said of sentences(text)) {
    for (const { at, ...asked } of moreAsked(said, resume, today)) {
      const key = `${asked.kind}:${asked.kind === 'major' || asked.kind === 'school' || asked.kind === 'clearance' ? '' : asked.asked}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ ...asked, soft: softAt(said, at), said });
    }
  }
  return out.map((c) => ({ ...c, said: c.said.replaceAll(UNDER_SOFT, '') }));
}

const PAPERS = [
  ['transcript', /成绩单|academic transcript|\btranscripts?\b/i, 'transcriptFileId'],
  ['portfolio', /作品集|\bportfolio\b(?! (?:company|companies|manage|of (?:products|clients|projects)))/i, 'portfolioFileId'],
  ['coverLetter', /求职信|自荐信|cover letter|covering letter/i, 'coverLetterFileId'],
  ['diploma', /毕业证|学位证|学历证(?:明|书)|(?:degree|graduation) certificate|testamur/i, 'diplomaFileId'],
  ['languageCert', /(?:四六级|英语|外语|雅思|托福|语言)[^，。]{0,6}(?:证书|成绩(?!优)|证明)|language (?:test )?certificate/i, 'languageCertFileId'],
  ['photo', /(?:证件照|免冠照|一寸照|近照|生活照)|passport[- ]size photo/i, 'photoFileId'],
  ['idCopy', /身份证(?:复印件|扫描件|正反面)|copy of (?:your )?(?:passport|id)\b/i, null],
  ['recommendation', /推荐信|推荐表|letters? of recommendation|reference letters?/i, null],
  ['enrolment', /在读证明|学生证|学籍(?:证明|验证)|proof of enrol?ment|学信网/i, null],
  ['criteria', /selection criteria|key selection/i, null],
] as const;
export type PaperId = (typeof PAPERS)[number][0];

/** Asked to be sent, not only mentioned: near a word for sending, or in a list of what to hand in. */
const SENDING = /提交|上传|附(?:上|件|带)?|投递|发送|提供|携带|准备|材料|submit|attach|upload|includ|provide|send|along with|accompan|required documents|address(?:ing)?\b/i;

export function papersOf(text: string, resume: Resume): Paper[] {
  const lines = sentences(text);
  return PAPERS.flatMap(([id, re, key]) => {
    const at = lines.findIndex((l) => re.test(l));
    const said = lines.find((l, i) => re.test(l) && SENDING.test(`${lines[i - 1] ?? ''} ${l}`));
    if (at < 0 || !said) return [];
    return [{ id, ready: key !== null && Boolean(resume.attachments[key]), said }];
  });
}
