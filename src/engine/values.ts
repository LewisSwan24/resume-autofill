// Values: resume data for a field key (resolveValue) and its translation into a driver intent (toIntent).
import { formatByPattern, readDateHint } from './dateFormat';
import { OPTION_SYNONYMS, hasCjk, isInOtherCountry, isOnlyOf, isPlaceholderOption, matchNumber, matchOption, matchSection, namesOtherState, namesPlace, placeOptions, placeSpellings, resolveCode, toSimplified } from '../dictionary';
import { ENGLISH_LADDER, asksBesidesEnglish, asksPartScore, bestEnglish, isEnglishTest, languageNamed, languageOf, testOf, testsNamed } from './languageAsked';
import type { FileData, FillIntent, OptionMatch, OptionMatcher } from '../drivers/types';
import type { GenderAnswer, LanguageEntry, Locale, Region, Resume } from '../schema';
import { LANGUAGE_TEST_LABELS, isLanguageTestCode } from '../schema/languageTests';
import { getFieldKeyDef, type FieldKeyDef } from '../schema/fieldKeys';
import { endLike } from '../schema/optionalDay';
import { isSensitiveFieldKey, type SensitiveFieldMode } from '../schema/sensitive';
import { renderResumeText } from '../templates/renderText';
import { certificateAnswer, certificateAsked } from './certificateAsked';
import { degreeClassMatcher, degreeClassOf } from './degreeClass';
import { awardsText, englishText, familyText, otherLanguages, putonghuaLevel, timelineText } from './summaries';
import { formatWithPreset, type InterpolationContext, type MappingPresetId } from '../templates/presets';
import { studiedIn, studiedWhereAsked, degreeMatcher, rankMatcher, schoolMatcher, studyModeMatcher, type Schooling } from './schoolingOptions';
import { relativeAsked, whoseSection, type Relative } from './relativeAsked';
import { decodeStudyYear, encodeStudyYear, studiedAt, studyYearMatcher, studyYearOf, studyYearText, type StudyRow } from './studyYear';
import { weekText } from '../editor/week';
import { asksRightsWithoutSponsor, rightsWithoutSponsor, unsponsoredVisa } from './rightsAndSponsorship';
import { askedOfOtherCountry } from './rightsCountry';
import { matchJob } from './jobOption';
import { datePartOf, partOption, pieceOf } from './datePart';
import { MAIN_OF_CODE, countriesNamed, countryAt, countryName } from '../dictionary/countries';
import { inOrder, orderAsked } from './entryOrder';
import { GRADE_AND_SCALE, choiceAsked, levelAsked, sectionLevel, studyModeAsked, type LevelAsked, isStreetNumber } from './whichOne';
import { lengthAsked, noticeAsked, placeOf, rankAsked } from './amounts';
import type { Control, FieldKey, OptionInfo, SectionKey } from './types';


/** What resolveValue hands to toIntent: scalars, string lists, regions, or a file id (attachments). */
export type RawValue = string | number | boolean | string[] | Region;

export interface ResolvedValue {
  raw: RawValue;
  /** Resume path, e.g. "education[1].school" (index into the stored array). */
  source: string;
}

export interface ResolveOptions {
  /** The page has an internship section, so the work section takes only non-internship entries. */
  hasInternshipSection?: boolean;
  /** Clock for derived values (basics.age). */
  now?: Date;
  /** Whether the schooling card this box is on is about the highest schooling; false on one of several cards. */
  highestCard?: boolean;
  /** This part of the form is about schooling before the highest, which another part asks for. */
  priorCard?: boolean;
  /** The level a box above this one names, where this one names none. */
  levelAbove?: LevelAsked;
  /** The form has room for one job here, and wants the last one. */
  oneJob?: boolean;
  /** This part is about the jobs before the last one. */
  priorJob?: boolean | 'ended';
  /** The form asks for the number of the house in a box of its own. */
  streetNumberApart?: boolean;
  /** The box is in one of several cards or rows. */
  oneOfMany?: boolean;
  /** Which referee this card is about, by the place in the resume, on a page that says what kind it wants; null for none. */
  referee?: number | null;
  /** The relative printed at the start of the line a box is in. */
  relativeOfLine?: Relative | 'unsure' | null;
  /** The question as the page words it: one about English, or about one test, picks its language entry. */
  askedAs?: string;
  /** A box to write in about languages at large, on a page that never asks which. */
  wholeAnswer?: boolean;
  /** The question beside this one that says which country the right to work is asked for. */
  rightsNear?: string;
  /** Advice under the section's title, which can narrow it: 除英语外的其他外语能力. */
  sectionNote?: string;
  /** The heading over the box: 本科教育 says which schooling is meant. */
  sectionTitle?: string;
  /** The applicant's choice for sensitive fields: only 'fill' gives their values. */
  sensitiveFields?: SensitiveFieldMode;
  /** The graduating class the page recruits (2026届), for 应届/往届. Absent: the class recruited now. */
  classYear?: number;
}

const STUDYING_NOW = /\bcurrent(?:ly)?\b[^?]*\b(?:stud(?:y|ying)|enrolled|undertaking|pursuing|attend(?:ing)?)\b|(?:目前|当前|现在?)(?:正)?在读/i;
const STUDYING_PART = /^\W*(?:(?:your )?current (?:study|studies|enrol?ment|course|degree)|stud(?:y|ies) in progress)\b|^\s*(?:目前|当前|现)?在读/i;
const localDay = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** The class a page names: 2026届校园招聘 → 2026. */
export function classYearOf(text: string): number | null {
  const m = /(20\d{2})\s*届/.exec(text);
  return m ? Number(m[1]) : null;
}

/** The class recruited at `now`: from August on, next year's graduates. */
const classRecruitedAt = (now: Date): number => (now.getMonth() >= 7 ? now.getFullYear() + 1 : now.getFullYear());

/** Enum domains for text-typed keys that nevertheless have a dictionary (used when the control offers options). */
const DOMAIN_OVERRIDES: Record<FieldKey, string> = {
  'languages.certificate': 'languageCert',
  'basics.pronouns': 'pronouns',
  'jobIntention.howDidYouHear': 'jobSource',
};

export function domainFor(def: FieldKeyDef): string | null {
  return def.enumDomain ?? DOMAIN_OVERRIDES[def.key] ?? null;
}

// ---- helpers --------------------------------------------------------------------------------------------

/** 手机号码, "Mobile / cell phone": a mobile and nothing more. 工作手机 or 家人手机 is another number. */
const isMobileOnly = (label: string): boolean =>
  /mobile|cell|手机|移动/i.test(label) && label.replace(/mobile|cell(?:ular)?|(?:tele)?phone|number|personal|手机|移动|电话|号码|个人|本人|[号\s/()（）.·-]/gi, '') === '';

/** "Suburb, state and postcode" in one box. */
export const CITY_WITH_POSTCODE = /\b(?:suburb|city|town)\b.*\bpost ?code\b/i;

const ADDRESS_FIELDS: Record<string, keyof Resume['contact']['address']> = {
  addressCountry: 'country',
  addressProvince: 'province',
  addressCity: 'city',
  addressDistrict: 'district',
  addressStreet: 'street',
  postcode: 'postcode',
};

const ATTACHMENT_FIELDS: Record<string, keyof Resume['attachments']> = {
  resume: 'resumeFileId',
  photo: 'photoFileId',
  transcript: 'transcriptFileId',
  portfolio: 'portfolioFileId',
  coverLetter: 'coverLetterFileId',
  diploma: 'diplomaFileId',
  languageCert: 'languageCertFileId',
  certificates: 'certificatesFileId',
};

type ArrayModule =
  | 'education' | 'work' | 'projects' | 'works' | 'papers' | 'training' | 'campus' | 'awards' | 'languages' | 'certificates' | 'skills' | 'family'
  | 'referees';
const ARRAY_MODULES: ReadonlySet<string> = new Set<ArrayModule>([
  'education', 'work', 'projects', 'works', 'papers', 'training', 'campus', 'awards', 'languages', 'certificates', 'skills', 'family', 'referees',
]);

function clean(v: unknown): RawValue | null {
  if (v === null || v === undefined) return null;
  if (typeof v === 'string') return v.trim() === '' ? null : v.trim();
  if (typeof v === 'number' || typeof v === 'boolean') return v;
  if (Array.isArray(v)) {
    const items = v.filter((x): x is string => typeof x === 'string' && x.trim() !== '').map((x) => x.trim());
    return items.length > 0 ? items : null;
  }
  if (typeof v === 'object') {
    const region = v as Region;
    return [region.country, region.province, region.city, region.district].some((x) => x && x.trim()) ? region : null;
  }
  return null;
}

const isCjkResume = (resume: Resume) => resume.locale === 'zh-CN';

export interface EntryRef<T> {
  entry: T;
  /** Index in the stored array. */
  index: number;
}

/**
 * Resume entries that feed a page section (plan 0.7): internship section → work entries of kind
 * 'internship'; work section → the others (all of them when the page has no internship section).
 */
const MOTHER_TONGUE = /^(?:中文|汉语|漢語|普通话|普通話|国语|國語|中文普通话|中文\s*[(（]普通话[)）]|Chinese|Mandarin|Mandarin Chinese|Chinese\s*\(Mandarin\))$/i;

export function sectionEntries(
  resume: Resume,
  module: ArrayModule,
  section: SectionKey | null,
  hasInternshipSection = false,
): EntryRef<unknown>[] {
  const all = (resume[module] as unknown[]).map((entry, index) => ({ entry, index }));
  // No Chinese form asks about Chinese on its list of languages, and a card opened for it would stay empty.
  if (module === 'languages' && resume.locale === 'zh-CN') return all.filter((r) => !MOTHER_TONGUE.test((r.entry as { language?: string }).language?.trim() ?? ''));
  if (module !== 'work') return all;
  const kindOf = (e: unknown) => (e as Resume['work'][number]).kind;
  if (section === 'internship') return all.filter((r) => kindOf(r.entry) === 'internship');
  if (section === 'work' && hasInternshipSection) return all.filter((r) => kindOf(r.entry) !== 'internship');
  return all;
}

const DATED_MODULES: ReadonlySet<string> = new Set(['education', 'work', 'campus', 'projects', 'training']);

/** Number of resume entries a repeated section would need cards for (0 for non-array sections). */
export function entryCount(resume: Resume, section: SectionKey, hasInternshipSection = false): number {
  const module = section === 'internship' ? 'work' : section;
  if (!ARRAY_MODULES.has(module)) return 0;
  return sectionEntries(resume, module as ArrayModule, section, hasInternshipSection).length;
}

/** A field of an array entry as a page would show it: an enum by its label. Empty when it holds no text. */
export function entryFieldText(module: string, field: string, entry: unknown, locale: Locale): string {
  const raw = (entry as Record<string, unknown>)[field];
  if (typeof raw !== 'string' || raw.trim() === '') return '';
  const def = getFieldKeyDef(`${module}.${field}` as FieldKey);
  return def?.type === 'enum' ? optionLabel(domainFor(def), raw, locale) : raw;
}

const SCHOOLING_RANK: Record<string, number> = { high_school: 1, associate: 2, bachelor: 3, master: 4, phd: 5 };

const STILL_RUNNING = '9999';
const endOfSchooling = (r: { entry: unknown }): string => {
  const e = r.entry as { endDate?: string | null; current?: boolean };
  return e.endDate || (e.current ? STILL_RUNNING : '');
};

function highestSchooling<T extends { entry: unknown }>(rows: T[]): T | undefined {
  const rank = (r: T) => SCHOOLING_RANK[(r.entry as { degree?: string }).degree ?? ''] ?? 0;
  const best = rows.reduce<T | undefined>(
    (top, r) => (!top || rank(r) > rank(top) || (rank(r) === rank(top) && endOfSchooling(r) > endOfSchooling(top)) ? r : top),
    undefined,
  );
  // A later row with no level written down may be the higher one, and nothing here can say.
  return best && rows.some((r) => rank(r) === 0 && endOfSchooling(r) > endOfSchooling(best)) ? undefined : best;
}

/** The relative a box names. Two of one kind: it does not say which. */
function onlyRelative<T extends { entry: unknown }>(rows: T[], who: string): T | undefined {
  const same = rows.filter((r) => (r.entry as { relationship?: string | null }).relationship === who);
  return same.length === 1 ? same[0] : undefined;
}

/** The one entry of that level; 第一学历 is the first one finished after school. Two of one level: the label does not say which. */
function schoolingOfLevel<T extends { entry: unknown }>(rows: T[], level: LevelAsked): T | undefined {
  if (level === 'highest') return highestSchooling(rows);
  const degree = (r: T) => (r.entry as { degree?: string }).degree ?? '';
  if (level === 'first' || level === 'second') {
    // An entry with no level or no end may be the earlier one.
    if (rows.some((r) => !degree(r) || !endOfSchooling(r))) return undefined;
    const after = rows.filter((r) => degree(r) !== 'high_school').sort((a, b) => endOfSchooling(a).localeCompare(endOfSchooling(b)));
    return after[level === 'first' ? 0 : 1];
  }
  const same = rows.filter((r) => degree(r) === level);
  return same.length === 1 ? same[0] : undefined;
}

// ---- Language entries -----------------------------------------------------------------------------------

/**
 * The language entry a question means. One that names tests takes the best of those sat (bestEnglish); one about
 * English takes the best English entry, so a level and its score come from the same entry; one that names another
 * language takes that language, by any of its names. When the resume has none of these, nothing: the field stays
 * empty rather than taking another language's answer. A question about the languages besides English takes those in
 * order, and any other question takes the cards in order.
 */
function languageRow<T extends { entry: unknown }>(rows: T[], entryIndex: number, askedAs = '', sectionNote = ''): T | undefined {
  if (asksBesidesEnglish(askedAs) || asksBesidesEnglish(sectionNote)) return rows.filter((r) => languageOf(r.entry) !== 'en')[entryIndex];
  const tests = testsNamed(askedAs);
  if (tests.length > 0) return bestEnglish(rows.filter((r) => tests.includes(testOf(r.entry) ?? '')));
  const language = languageNamed(askedAs);
  if (language === 'en') return bestEnglish(rows.filter((r) => languageOf(r.entry) === 'en'));
  if (language) return rows.find((r) => languageOf(r.entry) === language);
  return rows[entryIndex];
}

/** A language row; one standing for a test in an entry's list has the path of that test. */
type LanguageRow = EntryRef<unknown> & { path?: string };

/**
 * The rows a question about a test or a language reads: each test in an entry's list stands as a row of its own (the
 * test as its certificate, with its score), so the list is read first. The entry itself stays a row only when its
 * certificate names a test the list does not have, or names none (then it steps aside for the tests in bestEnglish).
 */
function withTestRows(rows: EntryRef<unknown>[]): LanguageRow[] {
  return rows.flatMap((r): LanguageRow[] => {
    const entry = r.entry as Partial<LanguageEntry>;
    const listed = (entry.tests ?? []).flatMap((t, j): LanguageRow[] =>
      isLanguageTestCode(t.test)
        ? [{
            entry: { language: entry.language ?? '', proficiency: entry.proficiency ?? null, certificate: LANGUAGE_TEST_LABELS[t.test], score: t.score },
            index: r.index,
            path: `languages[${r.index}].tests[${j}]`,
          }]
        : [],
    );
    if (listed.length === 0) return [r];
    const own = testOf(entry);
    return own !== undefined && listed.some((l) => testOf(l.entry) === own) ? listed : [...listed, r];
  });
}

/** "Current or most recent" takes the last one, whether or not it has ended. */
const HELD_NOW = /^(?:您|你)?(?:的)?(?:现|目前|当前|现在)(?!居|住)|^(?:your |present |what is your )?current\b(?!.*\b(?:recent|last|previous)\b)/i;
/** 上一家公司, "Previous employer": the last job that has ended, and never the one still held. */
const HELD_BEFORE = /^(?:您|你)?的?(?:上一?[家份个]|前一?[家份个]|前(?=公司|单位|雇主)|原(?=公司|单位|工作单位|任职单位|就职单位|雇主|职务|职位|岗位)|曾(?=经?(?:任职?|就职|供职|工作)?的?(?:单位|公司|职位|职务|岗位|雇主)))|^(?:your |most recent )?(?:previous|former|prior)\b(?!.*\bcurrent\b)/i;
function stillHeld(entry: Record<string, unknown>, now: Date): boolean {
  const day = now.toISOString().slice(0, 10);
  return entry.current === true || (typeof entry.endDate === 'string' && entry.endDate !== '' && entry.endDate >= day.slice(0, entry.endDate.length));
}

/** 证书 and 分数 beside 语言, with no name in them: the test on that language's own list. */
const BARE_TEST_LABEL = /^(?:(?:语言|外语)?(?:证书|证书名称|考试|考试名称|等级考试|成绩|分数|考试成绩|证书成绩)|(?:language )?(?:certificate|certification|test|test name|test score|score))\s*[*＊:：]*$/i;

/** A certificate or score question that names a test or a language: the one a test list answers. */
const asksAboutTests = (field: string, opts: ResolveOptions): boolean =>
  (field === 'certificate' || field === 'score') &&
  !asksBesidesEnglish(opts.askedAs ?? '') &&
  !asksBesidesEnglish(opts.sectionNote ?? '') &&
  (testsNamed(opts.askedAs ?? '').length > 0 || languageNamed(opts.askedAs ?? '') !== undefined || BARE_TEST_LABEL.test((opts.askedAs ?? '').trim()));

/**
 * For an English level on a list that takes several answers: every English test the resume holds, from the test lists
 * and from older entries' certificates, each once, in resume order. A question naming tests takes only those. Null when
 * the question is not about English, or no English test is held.
 */
export function everyEnglishTest(resume: Resume, askedAs: string, sectionNote = ''): { intent: FillIntent; source: string } | null {
  if (asksBesidesEnglish(askedAs) || asksBesidesEnglish(sectionNote)) return null;
  const named = testsNamed(askedAs);
  if (named.length > 0 ? !named.every((t) => isEnglishTest(t)) : languageNamed(askedAs) !== 'en') return null;
  const held = new Map<string, { label: string; source: string }>();
  for (const row of withTestRows(sectionEntries(resume, 'languages', 'languages'))) {
    const test = testOf(row.entry);
    if (!test || !isEnglishTest(test) || held.has(test) || (named.length > 0 && !named.includes(test))) continue;
    const label = (row.entry as { certificate: string }).certificate.trim();
    held.set(test, { label, source: row.path ? `${row.path}.test` : `languages[${row.index}].certificate` });
  }
  if (held.size === 0) return null;
  const tests = [...held.values()];
  return {
    intent: {
      kind: 'multi',
      display: tests.map((t) => t.label).join('、'),
      items: tests.map((t) => ({ query: t.label, match: (options) => matchOption('languageCert', t.label, options) })),
    },
    source: tests.map((t) => t.source).join('+'),
  };
}

const SUPERVISED = /导师|指导(?:老师|教师)|supervisor|advis[oe]r/i;
const schoolName = (s: unknown): string => (typeof s === 'string' ? s.normalize('NFKC').replace(/\s+/g, '').toLowerCase() : '');

/**
 * 在校导师 on a school's card: a referee whose relationship says supervisor and who works at that school. Anyone
 * else, or one at another school, is not this card's answer.
 */
function supervisorAt(school: Record<string, unknown>, resume: Resume): ResolvedValue | null {
  const names = [school.school, school.schoolEn].map(schoolName).filter(Boolean);
  if (names.length === 0) return null;
  const hits = resume.referees.flatMap((r, index) =>
    SUPERVISED.test(r.relationship ?? '') && names.includes(schoolName(r.company)) && r.name.trim() ? [{ name: r.name.trim(), index }] : [],
  );
  return hits.length === 1 ? { raw: hits[0]!.name, source: `referees[${hits[0]!.index}].name` } : null;
}

/** 证明人 of a job that names none: the one referee who works at that company. */
function refereeAt(job: Record<string, unknown>, field: 'name' | 'phone', resume: Resume): ResolvedValue | null {
  const company = schoolName(job.company);
  const hits = company ? resume.referees.flatMap((r, index) => (schoolName(r.company) === company && r[field].trim() ? [{ raw: r[field].trim(), source: `referees[${index}].${field}` }] : [])) : [];
  return hits.length === 1 ? hits[0]! : null;
}

const lastSchooling = <T extends { entry: unknown }>(rows: T[]): T | undefined =>
  rows.reduce<T | undefined>((last, r) => (!last || endOfSchooling(r) > endOfSchooling(last) ? r : last), undefined);

const NEW_ZEALAND = /new\s*zealand|\bnz\b|kiwi|新西兰|新西蘭|纽西兰|紐西蘭/i;

function ageOf(birthDate: string, now: Date): number | null {
  const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(birthDate);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3] ?? 1)];
  let age = now.getFullYear() - y;
  if (now.getMonth() + 1 < mo || (now.getMonth() + 1 === mo && now.getDate() < d)) age -= 1;
  return age >= 0 ? age : null;
}

const STILL_GOING = 'now';

/** A span as "start/end". The end is the word for a current entry, and empty when the file does not say. */
function periodOf(entry: Record<string, unknown>, source: string): ResolvedValue | null {
  const start = clean(entry.startDate);
  if (typeof start !== 'string') return null;
  const end = clean(entry.endDate);
  return { raw: `${start}/${typeof end === 'string' ? end : entry.current === true ? STILL_GOING : ''}`, source };
}

function periodText(start: string, end: string, locale: Locale): string | null {
  if (!end) return null;
  const last = endLike(start, end);
  if (locale === 'zh-CN') return `${start.replaceAll('-', '.')}-${end === STILL_GOING ? '至今' : last.replaceAll('-', '.')}`;
  return `${start} - ${end === STILL_GOING ? 'Present' : last}`;
}

const ASKS_PER_HOUR = /时薪|時給|每小时|[/／]\s*小时|hourly|per hour|an hour|[/／]\s*h(?:ou)?r\b|p\.\s?h\./i;
const ASKS_PER_DAY = /日薪|日給|每天|每日|[/／]\s*[天日]|daily|per day|day rate|[/／]\s*day\b/i;
const ASKS_PER_YEAR = /年薪|年收入?|年収|年俸|[/／]\s*年|[/／]\s*(?:year|annum)\b|[（(]\s*年\s*[)）]|每年|annual|per annum|p\.\s?a\.|yearly|per year|a year/i;
const ASKS_PER_MONTH = /月薪|月收入?|月収|月給|[/／]\s*月|[/／]\s*month\b|[（(]\s*月\s*[)）]|每月|monthly|per month|a month/i;

/** The period a salary box says it wants (期望年薪, per month), or null when it does not say. */
export function salaryPeriodAsked(askedAs: string): 'year' | 'month' | 'hour' | 'day' | null {
  if (ASKS_PER_HOUR.test(askedAs)) return 'hour';
  if (ASKS_PER_DAY.test(askedAs)) return 'day';
  if (ASKS_PER_YEAR.test(askedAs)) return 'year';
  if (ASKS_PER_MONTH.test(askedAs)) return 'month';
  return null;
}

/**
 * A salary figure in the period its box asks for: a monthly figure times twelve for 期望年薪, a yearly one over twelve
 * for 期望月薪. Null when nothing needs converting: no figure, or a box or a resume that does not say its period.
 */
function salaryIn(fieldKey: string, resume: Resume, askedAs: string): ResolvedValue | null {
  // The current salary is kept in the same period and currency as the one sought; its label in the editor says so.
  const kept = fieldKey === 'questions.currentSalary' ? resume.questions.currentSalary : resume.jobIntention[fieldKey === 'jobIntention.salaryMin' ? 'salaryMin' : 'salaryMax'];
  const from = resume.jobIntention.salaryPeriod;
  const to = salaryPeriodAsked(askedAs);
  if (typeof kept !== 'number') return null;
  const amount = from === 'month' && to === 'year' ? kept * 12 : from === 'year' && to === 'month' ? Math.round(kept / 12) : kept;
  // 期望月薪（K）, 年薪（万元）: the box counts in thousands or in ten thousands.
  const raw = IN_THOUSANDS.test(askedAs) && amount >= 1000 ? round2(amount / 1000) : IN_TEN_THOUSANDS.test(askedAs) && amount >= 1000 ? round2(amount / 10_000) : amount;
  return raw === kept ? null : { raw, source: fieldKey };
}

// An example in the brackets (如 20万) says how to write it, not what to count in.
const IN_THOUSANDS = /[（(](?![^()（）]*(?:如|例|e\.?g))[^()（）]*(?:千元?|(?<![a-z])k)(?![a-z])[^()（）]*[)）]|单位\s*[:：]?\s*(?:千|k(?![a-z]))|in thousands/i;
const IN_TEN_THOUSANDS = /[（(](?![^()（）]*(?:如|例|e\.?g))[^()（）]*万[^()（）]*[)）]|单位\s*[:：]?\s*万/;
const round2 = (n: number): number => Math.round(n * 100) / 100;

/** Whether the figure in the resume counts super in is not written there. */
const WITH_SUPER = /(?:incl(?:\.|uding|usive(?: of)?|udes)?|with|\+|plus)\s*(?:\d+(?:\.\d+)?%\s*)?super(?:annuation)?\b|total (?:package|remuneration)|package incl/i;
const AFTER_TAX = /税后|到手|after[- ]tax|take[- ]home|(?<![a-z])net (?:salary|pay|income)/i;

const ASKED_CURRENCY: Readonly<Record<string, RegExp>> = {
  CNY: /人民币|(?<![a-z])(?:rmb|cny)(?![a-z])/i,
  AUD: /澳元|澳币|(?<![a-z])aud(?![a-z])|A\$/i,
  USD: /美元|美金|(?<![a-z])usd(?![a-z])|US\$/i,
};

/**
 * A box for an hourly or a daily rate, or for another currency, has no answer in a resume that names a salary by the
 * month: how many hours that was, and at what rate, is not written anywhere.
 */
function salaryMisfits(resume: Resume, askedAs: string): boolean {
  const { salaryPeriod: from, salaryCurrency: currency } = resume.jobIntention;
  // A salary is spoken of before tax. What is left after it is another figure.
  if (AFTER_TAX.test(askedAs) || WITH_SUPER.test(askedAs)) return true;
  const to = salaryPeriodAsked(askedAs);
  const byTime = (p: string | null): boolean => p === 'hour' || p === 'day';
  if (to && to !== from && (byTime(to) || byTime(from))) return true;
  const named = Object.keys(ASKED_CURRENCY).filter((c) => ASKED_CURRENCY[c]!.test(askedAs));
  return !!currency && named.length > 0 && !named.includes(currency);
}

const ZH_PERIOD: Record<string, string> = { year: '年', month: '月', hour: '小时', day: '天' };
const ZH_CURRENCY: Record<string, string> = { CNY: '元', AUD: '澳元', USD: '美元' };

/** Kept in centimetres and kilograms. A box may count in metres, in 斤 or in pounds. Null when it is as kept. */
const FEET_OR_STONE = /(?<![a-z])(?:ft|feet|foot|inch(?:es)?|st|stones?)(?![a-z])|英尺|英寸|英石/i;

function measureIn(fieldKey: 'basics.height' | 'basics.weight', resume: Resume, askedAs: string): ResolvedValue | null {
  const asked = askedAs.normalize('NFKC').toLowerCase();
  const { height, weight } = resume.basics;
  if (fieldKey === 'basics.height') {
    if (typeof height !== 'number' || height < 100 || /cm|厘米|公分|centi/.test(asked) || !/米|\(\s*m\s*\)|\/\s*m\b|met(?:re|er)s?/.test(asked)) return null;
    return { raw: height / 100, source: fieldKey };
  }
  if (typeof weight !== 'number' || /kg|公斤|千克|kilo/.test(asked)) return null;
  if (/斤/.test(asked)) return { raw: Math.round(weight * 2), source: fieldKey };
  return /(?<![a-z])(?:lbs?|pounds?)(?![a-z])/.test(asked) ? { raw: Math.round(weight * 2.20462), source: fieldKey } : null;
}

const SYLLABLE = '(?:(?:[bpmfdtnlgkhjqxryw]|[zcs]h?)?(?:iang|iong|uang|ang|eng|ing|ong|iao|ian|uai|uan|ai|ei|ao|ou|an|en|er|in|un|ia|ie|iu|ua|uo|ui|ue|a|o|e|i|u)|[ln]v|[ln]ue?)';
/** Two or three words that all read as pinyin. */
const PINYIN_NAME = new RegExp(`^${SYLLABLE}{1,2}(?:[ ,-]+${SYLLABLE}{1,3}){1,2}$`, 'i');

const SCALE_WORDS: Readonly<Record<string, number>> = { 四: 4, 五: 5, 七: 7, 十: 10, 百: 100 };

/** What a grade is counted out of, where a text says so: 4分制, 满分5.0, out of 7, 百分制, 3.6/4.0. */
export function gradeScaleIn(text: string): number | null {
  const t = text.normalize('NFKC');
  const word = /([四五七十百])分制/.exec(t);
  if (word) return SCALE_WORDS[word[1]!]!;
  const said = /(?:满分|out of|scale of|\/)\s*(?:为|是|:)?\s*(\d{1,3}(?:\.\d+)?)/i.exec(t) ?? /(\d{1,3}(?:\.\d+)?)\s*(?:分制|分满分|[- ]?point|\s*scale)/i.exec(t);
  const n = said ? Number(said[1]) : NaN;
  return n >= 4 && n <= 100 ? n : null;
}

/** 3.6 of 4 is no answer to "GPA (out of 7)", and there is no one rule for turning one into the other. */
function gradeMisfits(entry: Record<string, unknown>, askedAs: string): boolean {
  const asked = gradeScaleIn(askedAs);
  if (asked === null) return false;
  const scale = String(entry.gpaScale ?? '').trim();
  const own = gradeScaleIn(String(entry.gpa ?? '')) ?? gradeScaleIn(scale) ?? (/^\d{1,3}(?:\.\d+)?$/.test(scale) ? Number(scale) : null);
  // A grade whose scale is not written down could be on either.
  return own !== asked;
}

/**
 * A grade point and an average mark are two answers. "成绩" or "Marks" takes whichever the resume has; a box that names
 * one of them, or a scale, gets nothing of the other kind.
 */
function gradeOf(entry: Record<string, unknown>, field: 'gpa' | 'averageMark', askedAs: string, at: string): ResolvedValue | null {
  const valueAt = (raw: unknown, name: string): ResolvedValue | null => {
    const value = clean(raw);
    return value === null ? null : { raw: value, source: `${at}.${name}` };
  };
  const average = valueAt(entry.averageMark, 'averageMark');
  const point = valueAt(entry.gpa, 'gpa');
  if (field === 'averageMark') {
    if (average) return average;
    // An average written into the grade box before there was one of its own.
    const n = Number(String(entry.gpa ?? '').replace(/[%分]\s*$/, '').trim());
    return n > 10 && n <= 100 && /^(?:100(?:\.0+)?|百分制)?$/.test(String(entry.gpaScale ?? '').trim()) ? point : null;
  }
  // GPA/满分, 绩点/总分: the two in one box.
  if (GRADE_AND_SCALE.test(askedAs)) {
    const scale = clean(entry.gpaScale);
    return point && scale !== null ? { raw: `${String(point.raw)}/${String(scale)}`, source: point.source } : null;
  }
  if (gradeScaleIn(askedAs) === 100 && average) return average;
  if (point) return gradeMisfits(entry, askedAs) ? null : point;
  return average && gradeScaleIn(askedAs) === null && !/绩点|gpa|grade point/i.test(askedAs) ? average : null;
}

/** The resume's salary as one answer: AUD 90,000-110,000 per year, 15000-20000 元/月. Null with no figure. */
function salaryRangeText(resume: Resume): string | null {
  const { salaryMin: min, salaryMax: max, salaryCurrency: currency, salaryPeriod: period } = resume.jobIntention;
  const zh = resume.locale === 'zh-CN';
  const figure = (n: number) => (zh ? String(n) : n.toLocaleString('en-US'));
  const low = typeof min === 'number' ? min : null;
  const high = typeof max === 'number' ? max : null;
  if (low === null && high === null) return null;
  const span = low !== null && high !== null && high !== low ? `${figure(low)}-${figure(high)}` : figure((low ?? high)!);
  const upTo = low === null;
  if (zh) {
    const unit = `${currency ? ` ${ZH_CURRENCY[currency]}` : ''}${period ? `/${ZH_PERIOD[period]}` : ''}`;
    return `${upTo ? '最高 ' : ''}${span}${unit}`;
  }
  const amount = `${currency ? `${currency} ` : ''}${span}${period ? ` per ${period}` : ''}`;
  return upTo ? `Up to ${amount}` : amount;
}

function derived(fieldKey: FieldKey, resume: Resume, opts: ResolveOptions): ResolvedValue | null {
  const { basics, contact } = resume;
  switch (fieldKey) {
    case 'jobIntention.salaryMin':
    case 'jobIntention.salaryMax':
    case 'questions.currentSalary':
      return salaryIn(fieldKey, resume, opts.askedAs ?? '');
    case 'basics.height':
    case 'basics.weight':
      return measureIn(fieldKey, resume, opts.askedAs ?? '');
    case 'jobIntention.salaryRange': {
      if (salaryMisfits(resume, opts.askedAs ?? '')) return null;
      // 元/月 stands beside the box already: the figures alone, in what it counts.
      if (salaryPeriodAsked(opts.askedAs ?? '') && /[（(][^()（）]*[)）]$/.test(opts.askedAs ?? '')) {
        const figure = (key: 'jobIntention.salaryMin' | 'jobIntention.salaryMax') => salaryIn(key, resume, opts.askedAs ?? '')?.raw ?? resume.jobIntention[key === 'jobIntention.salaryMin' ? 'salaryMin' : 'salaryMax'];
        const [low, high] = [figure('jobIntention.salaryMin'), figure('jobIntention.salaryMax')].filter((n): n is number => typeof n === 'number');
        return low === undefined ? null : { raw: high === undefined || high === low ? String(low) : `${low}-${high}`, source: 'jobIntention.salaryMin' };
      }
      const text = salaryRangeText(resume);
      return text === null ? null : { raw: text, source: 'jobIntention.salaryMin' };
    }
    case 'basics.fullName': {
      const family = basics.familyName.trim();
      const given = basics.givenName.trim();
      // A middle name sits between the given and family names; a Chinese name has none.
      const middle = basics.middleName.trim();
      const raw = isCjkResume(resume) ? `${family}${given}` : [given, middle, family].filter(Boolean).join(' ');
      return raw ? { raw, source: 'basics.familyName+givenName' } : null;
    }
    case 'basics.familyNamePinyin':
    case 'basics.givenNamePinyin': {
      // An English resume has the name in these letters already.
      const part = fieldKey === 'basics.familyNamePinyin' ? 'familyName' : 'givenName';
      if (clean(basics[`${part}Pinyin`]) !== null || hasCjk(basics[part]) || !basics[part].trim()) return null;
      return { raw: basics[part].trim(), source: `basics.${part}` };
    }
    case 'basics.namePinyin':
    case 'basics.englishName': {
      if (fieldKey === 'basics.englishName' && (clean(basics.englishName) !== null || /first|given|last|surname/i.test(opts.askedAs ?? ''))) return null;
      const latin = (own: string, name: string) => own.trim() || (hasCjk(name) ? '' : name.trim());
      const family = latin(basics.familyNamePinyin, basics.familyName);
      const given = latin(basics.givenNamePinyin, basics.givenName);
      if (family && given) return { raw: isCjkResume(resume) ? `${family} ${given}` : `${given} ${family}`, source: 'basics.familyNamePinyin+givenNamePinyin' };
      // "Zhang San" kept as the English name is the pinyin; "Kevin" is not.
      return fieldKey === 'basics.namePinyin' && PINYIN_NAME.test(basics.englishName.trim()) ? { raw: basics.englishName.trim(), source: 'basics.englishName' } : null;
    }
    case 'basics.currentLocation': {
      // Asked as "where are you based": the home address answers it, but only down to the city.
      if (clean(basics.currentLocation) !== null) return null;
      const { country, province, city } = contact.address;
      return province.trim() || city.trim() ? { raw: { country, province, city }, source: 'contact.address' } : null;
    }
    case 'education.fullTimeStudent': {
      // The latest schooling: still going (no end yet, or an end this month or later) and full-time.
      const latest = [...resume.education].sort((a, b) => (b.startDate ?? '').localeCompare(a.startDate ?? ''))[0];
      if (!latest) return null;
      const now = opts.now ?? new Date();
      const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
      const end = (latest.endDate ?? '').slice(0, 7);
      if (!latest.current && end !== '' && end < thisMonth) return { raw: false, source: 'education.endDate' };
      if (!latest.current && end === '') return null;
      if (latest.educationType === 'part_time') return { raw: false, source: 'education.educationType' };
      return latest.educationType === 'full_time' ? { raw: true, source: 'education.educationType' } : null;
    }
    case 'basics.chineseName': {
      const name = `${basics.familyName.trim()}${basics.givenName.trim()}`;
      return /^\p{Script=Han}{2,8}$/u.test(name) ? { raw: name, source: 'basics.familyName' } : null;
    }
    case 'questions.wonScholarship':
      // A scholarship among the prizes answers it. None there says nothing: people leave some out.
      return resume.questions.wonScholarship === null && resume.awards.some((a) => /奖学金|奖助金|scholarship/i.test(a.name)) ? { raw: true, source: 'awards[0].name' } : null;
    case 'questions.employedHereNow':
      // Someone who worked there before may or may not still be there; only a plain No follows.
      return resume.questions.workedHereBefore === false ? { raw: false, source: 'questions.workedHereBefore' } : null;
    case 'questions.isFreshGraduate': {
      const own = resume.questions.graduateStatus;
      const status = own ? { raw: own, source: 'questions.graduateStatus' } : derived('questions.graduateStatus', resume, opts);
      return status ? { raw: status.raw === 'fresh_graduate', source: status.source } : null;
    }
    case 'questions.graduateStatus': {
      // The applicant's own answer comes first; only an empty one is worked out from the latest schooling.
      if (resume.questions.graduateStatus) return null;
      const latest = [...resume.education].sort((a, b) => (b.startDate ?? '').localeCompare(a.startDate ?? ''))[0];
      if (!latest) return null;
      const now = opts.now ?? new Date();
      const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
      const end = (latest.endDate ?? '').slice(0, 7);
      if (latest.current || (end !== '' && end >= thisMonth)) return { raw: 'fresh_graduate', source: 'education.endDate' };
      if (end === '') return null;
      const graduated = Number(end.slice(0, 4));
      const recruited = opts.classYear ?? classRecruitedAt(now);
      return { raw: graduated >= recruited ? 'fresh_graduate' : 'past_graduate', source: 'education.endDate' };
    }
    case 'basics.isAdult': {
      // A month-only birth date in the eighteenth birthday's month could go either way: say nothing.
      const birth = basics.birthDate.trim();
      const now = opts.now ?? new Date();
      const oldest = ageOf(birth, now);
      const youngest = /^\d{4}-\d{2}$/.test(birth) ? ageOf(`${birth}-31`, now) : oldest;
      if (oldest === null || youngest === null || oldest >= 18 !== youngest >= 18) return null;
      return { raw: oldest >= 18, source: 'basics.birthDate' };
    }
    case 'workRights.citizen': {
      // A citizen of the country the work rights are for: anyone on any other footing, a permanent resident too, is not.
      const status = resume.workRights.status;
      return status ? { raw: status === 'citizen', source: 'workRights.status' } : null;
    }
    case 'workRights.studentType': {
      const { status } = resume.workRights;
      if (status === 'citizen' || status === 'permanent_resident') return { raw: 'domestic', source: 'workRights.status' };
      return status === 'student_visa' ? { raw: 'international', source: 'workRights.status' } : null;
    }
    case 'workRights.citizenOrResident': {
      const status = resume.workRights.status;
      if (status === 'citizen' || status === 'permanent_resident') return { raw: true, source: 'workRights.status' };
      if (status === 'graduate_visa' || status === 'student_visa' || status === 'working_holiday' || status === 'no_rights') {
        return { raw: false, source: 'workRights.status' };
      }
      // Another temporary visa: a New Zealander's, whom the question often counts in, unless the nationality says not.
      const nationality = basics.nationality.trim();
      if (status === 'other_temporary' && nationality && !NEW_ZEALAND.test(nationality)) return { raw: false, source: 'workRights.status' };
      return null;
    }
    case 'basics.age': {
      const age = ageOf(basics.birthDate, opts.now ?? new Date());
      return age === null ? null : { raw: age, source: 'basics.birthDate' };
    }
    case 'basics.birthAndAge': {
      const age = ageOf(basics.birthDate, opts.now ?? new Date());
      if (age === null) return null;
      const month = basics.birthDate.slice(0, 7);
      return { raw: isCjkResume(resume) ? `${month.replace('-', '.')}（${age}岁）` : `${month.slice(5)}/${month.slice(0, 4)} (${age})`, source: 'basics.birthDate' };
    }
    case 'emergencyContact.nameAndPhone': {
      const { name, phone, relationship } = resume.emergencyContact;
      if (!name.trim() || !phone.trim()) return null;
      const kin = /关系|relationship/i.test(opts.askedAs ?? '') && relationship ? optionLabel('relationship', relationship, resume.locale) : '';
      const who = kin ? `${name.trim()} (${kin})` : name.trim();
      return { raw: `${who} ${phone.trim()}`, source: 'emergencyContact.name' };
    }
    case 'contact.phoneType': {
      // Only a number that can be nothing else.
      const phone = contact.phone.replace(/\D/g, '');
      const code = contact.phoneCountryCode.replace(/\D/g, '');
      const mobile = code === '86' || (!code && isCjkResume(resume)) ? /^1[3-9]\d{9}$/.test(phone) : code === '61' || !code ? /^0?4\d{8}$/.test(phone) : false;
      return mobile ? { raw: 'mobile', source: 'contact.phone' } : null;
    }
    case 'contact.portfolio': {
      // "Personal website or portfolio": either answers it.
      const site = contact.website.trim();
      return !contact.portfolio.trim() && site && /website|personal site|个人网站|主页/i.test(opts.askedAs ?? '') ? { raw: site, source: 'contact.website' } : null;
    }
    case 'contact.phoneFull': {
      const phone = contact.phone.trim();
      if (!phone) return null;
      const cc = contact.phoneCountryCode.trim();
      // National numbers drop their trunk 0 behind a country code (+61 0412… → +61 412…).
      return { raw: withDialCode(cc, phone), source: 'contact.phoneCountryCode+phone' };
    }
    case 'contact.addressFull': {
      const a = contact.address;
      const parts = isCjkResume(resume)
        ? [a.province, a.city, a.district, a.street]
        : [a.street, a.city, [a.province, a.postcode].filter(Boolean).join(' '), a.country];
      const raw = parts.filter((p) => p && p.trim()).join(isCjkResume(resume) ? '' : ', ');
      return raw ? { raw, source: 'contact.address' } : null;
    }
    default:
      return null;
  }
}


/**
 * Value of a field key for card `entryIndex` of a page section. Handles derived keys, the work/internship
 * split, and treats empty strings / null as missing. A current entry has no end date.
 */
/** "Law degree", "Nursing qualification": the subject a part of the form is about. */
function subjectOfPart(title: string | undefined): string | null {
  if (/^\s{0,5}(?:trade|apprenticeship|trade certificate)s?\s{0,5}$/i.test(title ?? '')) return 'trade';
  return /^\s{0,5}(?:your )?(law|legal|nursing|teaching|medical|medicine|engineering|accounting|pharmacy|psychology|social work|early childhood)\s(?:degree|studies|qualifications?|education|training)\b/i.exec(title ?? '')?.[1]?.replace(/legal/i, 'law').replace(/medical|medicine/i, 'medic').replace(/ing$/i, '') ?? null;
}

const PHONE_OF: readonly (readonly [string, RegExp])[] = [
  ['61', /\baustralian?\b|\bAU\b|澳洲|澳大利亚|澳大利亞/i],
  ['64', /\bNZ\b|\bnew zealand\b|新西兰/i],
  ['44', /\bUK\b|\bbritish\b|\bunited kingdom\b|英国/i],
  ['1', /\bUSA?\b|\bU\.S\.|\bcanadian?\b|美国|加拿大/],
  ['852', /\bhong kong\b|香港/i],
  ['86', /\bchin(?:a|ese)\b|中国大陆|中国手机|国内(?:手机|电话|联系)|内地|大陆/i],
];
/** The box names one country, and the number is known to be in another. */
function numberElsewhere(dialCode: string, asked: string): boolean {
  const code = dialCode.replace(/\D/g, '');
  // "Country code (e.g. +61 for Australia)" gives an example.
  const named = PHONE_OF.filter(([, re]) => re.test(asked.replace(/[(（][^()（）]{0,80}[)）]/g, ' ')));
  return code !== '' && named.length === 1 && named[0]![0] !== code;
}

export function resolveValue(
  fieldKey: FieldKey,
  resume: Resume,
  entryIndex: number,
  section: SectionKey | null,
  opts: ResolveOptions = {},
): ResolvedValue | null {
  const dot = fieldKey.indexOf('.');
  if (dot < 0) return null;
  // An identity number is given only when the applicant chose to fill such fields, wherever it is asked for.
  if (isSensitiveFieldKey(fieldKey) && opts.sensitiveFields !== 'fill') return null;
  const module = fieldKey.slice(0, dot);
  const field = fieldKey.slice(dot + 1);

  // "Date of birth (if under 18)", "If under 18, list age": nothing from a grown-up.
  if ((fieldKey === 'basics.birthDate' || fieldKey === 'basics.age') && /\b(?:if|only if)\b[^()]{0,20}\bunder (?:18|21)\b|未满\s*18|未成年/i.test(opts.askedAs ?? '')) {
    const age = Number(resolveValue('basics.age', resume, entryIndex, section, { ...opts, askedAs: '' })?.raw);
    if (Number.isFinite(age) && age >= 18) return null;
  }

  // QQ邮箱, "Gmail address": an address there, or none.
  if (fieldKey === 'contact.email') {
    const at = /\b(qq|gmail|outlook|hotmail)\b/i.exec((opts.askedAs ?? '').replace(/(?=[\p{Script=Han}])/gu, ' '))?.[1]?.toLowerCase();
    const many = /[/／、或]|\bor\b|如|例|e\.g\./i.test(opts.askedAs ?? '');
    if (at && !many && !resume.contact.email.toLowerCase().includes(`@${at}.`)) return null;
  }

  // "Law degree": one in law, or none.
  if (module === 'education') {
    const subject = subjectOfPart(opts.sectionTitle);
    if (subject && !resume.education.some((e) => new RegExp(`\\b${subject}`, 'i').test(e.major))) return null;
  }

  // "NZ phone" is a number in New Zealand, and one known to be elsewhere is not it.
  if ((fieldKey === 'contact.phone' || fieldKey === 'contact.phoneFull') && numberElsewhere(resume.contact.phoneCountryCode, opts.askedAs ?? '')) return null;

  // 澳洲住址 is one in Australia.
  if (fieldKey.startsWith('contact.address') && fieldKey !== 'contact.addressCountry') {
    const [named, ...more] = countriesNamed((opts.askedAs ?? '').replace(/[(（][^()（）]{0,80}[)）]/g, ' '));
    const home = countryName(resume.contact.address.country) ?? (isCjkResume(resume) ? 'China' : null);
    if (named && more.length === 0 && home && home !== named) return null;
  }

  // Feet and inches, or stone and pounds, are two figures, written in ways that differ from form to form.
  if ((fieldKey === 'basics.height' || fieldKey === 'basics.weight') && FEET_OR_STONE.test(opts.askedAs ?? '')) return null;
  if ((fieldKey === 'jobIntention.salaryMin' || fieldKey === 'jobIntention.salaryMax' || fieldKey === 'questions.currentSalary') && salaryMisfits(resume, opts.askedAs ?? '')) return null;

  if (fieldKey === 'jobIntention.cities' || fieldKey === 'jobIntention.positions') {
    // 第二志愿 is the second one written down, and nothing when there is no second.
    const nth = choiceAsked(opts.askedAs ?? '');
    if (nth > 0) {
      const list = fieldKey === 'jobIntention.cities' ? resume.jobIntention.cities : resume.jobIntention.positions;
      const one = list[nth - 1]?.trim();
      return one ? { raw: [one], source: `${fieldKey}[${nth - 1}]` } : null;
    }
  }

  const elsewhere = askedOfOtherCountry(fieldKey, opts.askedAs ?? '', resume, opts.rightsNear);
  if (elsewhere) return elsewhere === 'leave' ? null : { raw: elsewhere.answer, source: 'basics.nationality' };
  if (fieldKey === 'workRights.hasFullWorkRights' && asksRightsWithoutSponsor(opts.askedAs ?? '')) {
    const both = rightsWithoutSponsor(resume.workRights);
    return both === null ? null : { raw: both, source: fieldKey };
  }

  // 通讯地址及邮编: only whole. The postcode of an address in China is said apart.
  if (fieldKey === 'contact.addressFull' && /邮编|邮政编码/.test(opts.askedAs ?? '')) {
    const { postcode } = resume.contact.address;
    const whole = resolveValue('contact.addressFull', resume, entryIndex, section)?.raw;
    return typeof whole === 'string' && whole && postcode ? { raw: whole.includes(postcode) ? whole : `${whole} ${postcode}`, source: 'contact.address' } : null;
  }
  // "Given Name(s) - Local Script": 小川, and nothing for a name that has no other script.
  if ((fieldKey === 'basics.givenName' || fieldKey === 'basics.familyName') && /local script/i.test(opts.askedAs ?? '') && !hasCjk(resume.basics[field as 'givenName' | 'familyName'])) return null;

  const viaDerived = derived(fieldKey, resume, opts);
  if (viaDerived) return viaDerived;

  const wrap = (raw: unknown, source: string): ResolvedValue | null => {
    const value = clean(raw);
    return value === null ? null : { raw: value, source };
  };

  if (fieldKey === 'misc.resumeText') {
    const text = renderResumeText(resume);
    // A name alone is no resume.
    return text.includes('\n\n') ? wrap(text, 'work') : null;
  }
  // "Suburb and postcode", "Suburb/State/Postcode": only whole, a box half filled looks done.
  if (fieldKey === 'contact.addressCity' && CITY_WITH_POSTCODE.test(opts.askedAs ?? '')) {
    const { city, province, postcode } = resume.contact.address;
    return city && postcode ? wrap([city, province, postcode].filter(Boolean).join(' '), 'contact.address.city') : null;
  }
  if (fieldKey === 'jobIntention.week') return wrap(weekText(resume.jobIntention.week, resume.locale === 'zh-CN' ? 'zh' : 'en'), 'jobIntention.week');
  if (fieldKey === 'misc.timeline') {
    const lines = timelineText(resume, `${opts.sectionTitle ?? ''} ${opts.askedAs ?? ''}`);
    // 工作经历一, 工作经历二: one of them in each.
    return wrap(opts.oneOfMany ? (lines?.split('\n')[entryIndex] ?? '') : lines, 'education[0].startDate');
  }
  if (fieldKey === 'misc.awardsText') return wrap(awardsText(resume, opts.askedAs ?? ''), 'awards[0].name');
  if (fieldKey === 'misc.familyText') return wrap(familyText(resume, opts.askedAs ?? ''), 'family[0].name');
  if (fieldKey === 'languages.putonghua') return putonghuaLevel(resume);
  if (fieldKey === 'languages.others') return otherLanguages(resume);
  // 语言能力 as a box to write in, with no box for which language: 流利 alone says nothing.
  if (fieldKey === 'languages.proficiency' && opts.wholeAnswer) return otherLanguages(resume, true);
  // "WAM or GPA": whichever the resume has, the one named first if it has both.
  if (fieldKey === 'education.gpa' && /\bWAM\b/i.test(opts.askedAs ?? '') && /\bGPA\b/i.test(opts.askedAs ?? '')) {
    const e = resume.education[entryIndex];
    const pair: [string, string][] = [['gpa', e?.gpa ?? ''], ['averageMark', e?.averageMark ?? '']];
    const [key, value] = (/WAM.*GPA/i.test(opts.askedAs ?? '') ? pair.reverse() : pair).find(([, v]) => v.trim()) ?? ['', ''];
    return value ? { raw: value.trim(), source: `education[${entryIndex}].${key}` } : null;
  }
  if (fieldKey === 'languages.english') return englishText(resume, opts.askedAs ?? '');
  if (fieldKey === 'certificates.named') {
    const asked = certificateAsked(opts.askedAs ?? '');
    return asked && certificateAnswer(asked, resume);
  }
  if (module === 'misc') {
    const raw = (resume as unknown as Record<string, unknown>)[field];
    return wrap(raw, field);
  }
  if (module === 'attachments') {
    const prop = ATTACHMENT_FIELDS[field];
    return prop ? wrap(resume.attachments[prop], `attachments.${prop}`) : null;
  }
  if (module === 'contact' && field in ADDRESS_FIELDS) {
    const prop = ADDRESS_FIELDS[field]!;
    if (field === 'addressStreet' && (opts.streetNumberApart || isStreetNumber(opts.askedAs))) {
      const parts = /^\s*(\d+[a-z]?(?:\s?[-–]\s?\d+[a-z]?)?)\s+(\D.*)$/i.exec(resume.contact.address.street);
      if (isStreetNumber(opts.askedAs)) return parts ? wrap(parts[1]!, 'contact.address.street') : null;
      if (parts) return wrap(parts[2]!, 'contact.address.street');
    }
    return wrap(resume.contact.address[prop], `contact.address.${prop}`);
  }
  // The resume holds one score per test; a box for one skill's part of it (听力成绩) has no answer there.
  if (fieldKey === 'languages.score' && asksPartScore(opts.askedAs ?? '')) return null;
  // 亲属姓名 beside 是否与本单位职工有亲属关系 asks for a relative who works there, and the resume cannot say which that is.
  if (module === 'family' && /亲属|亲戚|relative/i.test(opts.askedAs ?? '') && matchSection(opts.sectionTitle ?? '')?.section !== 'family') return null;
  // 参加工作时间: the first job that was no internship.
  if (fieldKey === 'work.firstStart') {
    const jobs = resume.work.map((w, index) => ({ index, kind: w.kind, from: w.startDate ?? '' })).filter((w) => w.kind !== 'internship');
    if (jobs.length === 0 || jobs.some((w) => !w.kind || !w.from)) return null;
    const first = jobs.reduce((a, b) => (b.from < a.from ? b : a));
    return { raw: first.from, source: `work[${first.index}].startDate` };
  }
  // 专业英文名称: a subject kept in Chinese is no English name.
  if (fieldKey === 'education.major' && /英文|\(en(?:glish)?\)|in english/i.test(opts.askedAs ?? '')) {
    const own = resume.education[entryIndex]?.major ?? '';
    if (hasCjk(own)) return null;
  }
  // A supervisor at school belongs to one school's card. Away from it, a mentor is someone else's.
  if (fieldKey === 'education.supervisor' && section !== 'education') return null;
  if (ARRAY_MODULES.has(module)) {
    const every = sectionEntries(resume, module as ArrayModule, section, opts.hasInternshipSection);
    const place = module === 'education' ? (studiedWhereAsked(opts.askedAs ?? '') ?? studiedWhereAsked(opts.sectionTitle ?? '')) : null;
    const top = module === 'education' && opts.priorCard ? highestSchooling(every) : undefined;
    if (module === 'education' && opts.priorCard && !top) return null;
    const asked = top ? every.filter((r) => r !== top) : every;
    const inPlace = place ? studiedIn(asked, place) : asked;
    const said = DATED_MODULES.has(module) ? orderAsked(`${opts.sectionTitle ?? ''} ${opts.sectionNote ?? ''}`) : null;
    const order = said ?? (module === 'work' && (opts.oneJob || opts.priorJob) ? 'recent' : null);
    const inTime = order ? inOrder(inPlace, order) : inPlace;
    // 竞赛名称 asks for a contest, and a scholarship is none.
    const contest = module === 'awards' && !/奖|獎|荣誉|award|prize|honou?r/i.test(opts.sectionTitle ?? '') && /竞赛|比赛|赛事|competition|contest/i.test(`${opts.sectionTitle ?? ''} ${opts.askedAs ?? ''}`);
    const rows = contest ? inTime.filter((r) => /竞赛|比赛|大赛|联赛|挑战赛|锦标赛|奥赛|奥林匹克|建模|杯|competition|contest|olympiad|hackathon|championship|challenge|\bcup\b/i.test(String((r.entry as { name?: string }).name ?? ''))) : module === 'work' && opts.priorJob === 'ended' ? inTime.filter((r) => !stillHeld(r.entry as Record<string, unknown>, opts.now ?? new Date())) : module === 'work' && opts.priorJob ? inTime.filter((r) => r !== inOrder(inPlace, 'recent')[0]) : inTime;
    // A resume with no works still answers a works card with the portfolio's link and file.
    if (module === 'works' && rows.length === 0) {
      if (entryIndex !== 0) return null;
      if (field === 'link') return wrap(resume.contact.portfolio, 'contact.portfolio');
      if (field === 'fileId') return wrap(resume.attachments.portfolioFileId, 'attachments.portfolioFileId');
      return null;
    }
    // 本科院校 beside 硕士院校: each is that schooling or nothing.
    const named = module === 'education' ? levelAsked(opts.askedAs ?? '') ?? opts.levelAbove ?? sectionLevel(opts.sectionTitle) : null;
    // The second row under "Secondary education" is a subject or a second school of that level, and never the university.
    if (module === 'education' && entryIndex > 0) {
      const part = sectionLevel(opts.sectionTitle);
      if (part && part !== 'highest' && part !== 'first' && part !== 'second') return null;
    }
    // 最高学历 on each of several cards is that card's own; on the only one, the school beside it is the highest one's too.
    // "Current study" as a heading: a degree still going, or none.
    const studyingPart = module === 'education' && !named && STUDYING_PART.test(opts.sectionTitle ?? '');
    const level = module !== 'education' || studyingPart ? null : named === 'highest' && (opts.highestCard === false || opts.priorCard) ? null : (named ?? (opts.highestCard && !studyModeAsked(opts.askedAs ?? '') ? 'highest' : null));
    const mode = module === 'education' && !level ? studyModeAsked(opts.askedAs ?? '') : null;
    const relative = module === 'family' ? (relativeAsked(opts.askedAs ?? '', opts.sectionTitle)?.who ?? whoseSection(opts.sectionTitle) ?? undefined) : undefined;
    // Away from the cards, as on 最高学历 next to the name, a question about schooling means the highest.
    // 现工作单位, "Current employer": the job still held, and nobody's once the last one has ended.
    const nowOnly = module === 'work' && entryIndex === 0 && field !== 'current' && (HELD_NOW.test(opts.askedAs ?? '') || (field === 'companyAndPosition' && section !== 'work' && section !== 'internship'));
    const today = localDay(opts.now ?? new Date());
    // "What is your current level of study?" is about a degree still going, and has no answer after the last one.
    const studying = module === 'education' && entryIndex === 0 && !level && !mode && field !== 'current' && (STUDYING_NOW.test(opts.askedAs ?? '') || studyingPart);
    const beforeOnly = module === 'work' && !opts.priorJob && entryIndex === 0 && HELD_BEFORE.test(opts.askedAs ?? '');
    const isHeld = (r: { entry: unknown }) => stillHeld(r.entry as Record<string, unknown>, opts.now ?? new Date());
    const row = beforeOnly && rows[0] && isHeld(rows[0])
      // On a card of its own the other boxes tell of the job still held, so the name of another one is left out.
      ? (section === 'work' || section === 'internship' ? undefined : rows.find((r) => !isHeld(r)))
      : studying
      ? rows.find((r) => studiedAt(r.entry as unknown as StudyRow, today))
      : nowOnly
      ? rows.find(isHeld)
      : module === 'education' && entryIndex === 0 && level
        ? schoolingOfLevel(rows, level)
        : mode && entryIndex === 0
        ? highestSchooling(rows.filter((r) => ((r.entry as { educationType?: string | null }).educationType === 'part_time') === (mode === 'part_time')))
        : module === 'education' && section && section !== 'education' && entryIndex === 0
        ? highestSchooling(rows)
        : module === 'languages'
          ? languageRow<LanguageRow>(asksAboutTests(field, opts) ? withTestRows(rows) : rows, entryIndex, opts.askedAs, opts.sectionNote)
          // 母亲 printed at the start of the line: hers, whichever comes first in the resume.
          : module === 'family' && opts.relativeOfLine
            ? (opts.relativeOfLine === 'unsure' ? undefined : onlyRelative(rows, opts.relativeOfLine))
          : relative
            ? onlyRelative(rows, relative)
          : module === 'referees' && opts.referee !== undefined
            ? rows.find((r) => r.index === opts.referee)
            : rows[entryIndex];
    if (!row) return null;
    const entry = row.entry as Record<string, unknown>;
    const path = (row as LanguageRow).path;
    // A test from an entry's list is found at its own place there: its name is `test`.
    const source = path ? `${path}.${field === 'certificate' ? 'test' : field}` : `${module}[${row.index}].${field}`;
    if (module === 'education' && (field === 'gpa' || field === 'averageMark')) return gradeOf(entry, field, opts.askedAs ?? '', `${module}[${row.index}]`);
    if (field === 'rankTotal') {
      const place = placeOf(String(entry.ranking ?? ''));
      return place ? { raw: place.of, source: `${module}[${row.index}].ranking` } : null;
    }
    if (field === 'degreeClass') {
      const said = degreeClassOf(entry);
      return said && { raw: said.raw, source: `${module}[${row.index}].${said.field}` };
    }
    if (field === 'studyYears') {
      const [from, to] = [String(entry.startDate ?? ''), String(entry.endDate ?? '')];
      if (from.length < 7 || to.length < 7) return null;
      const months = (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(to.slice(5, 7)) - Number(from.slice(5, 7)) + 2;
      // September to June is a year, and so is February to November.
      const years = Math.round(months / 6) / 2;
      return years >= 1 && years <= 8 ? { raw: String(years), source: `${module}[${row.index}].endDate` } : null;
    }
    if (field === 'yearOfStudy') {
      const found = studyYearOf(rows.map((r) => ({ ...(r.entry as unknown as StudyRow), index: r.index })), today);
      return found ? { raw: encodeStudyYear(found.at), source: `${module}[${found.row.index}].startDate` } : null;
    }
    // 毕业院校系及专业, 工作单位及职务: two facts in one box, or none of them.
    const pair = field === 'schoolAndMajor' ? ['school', 'major'] : field === 'companyAndPosition' ? ['company', 'position'] : field === 'employerAndPosition' ? ['employer', 'position'] : null;
    if (field === 'companyAndPosition' && /部门/.test(opts.askedAs ?? '') && !/职|岗/.test(opts.askedAs ?? '')) {
      const [firm, team] = [String(entry.company ?? '').trim(), String(entry.department ?? '').trim()];
      return firm ? { raw: [firm, team].filter(Boolean).join(' '), source: `${module}[${row.index}].company` } : null;
    }
    if (pair) {
      const [a, b] = pair.map((name) => String(entry[name] ?? '').trim());
      const between = field === 'schoolAndMajor' && /系|学院|department|faculty/i.test(opts.askedAs ?? '') ? String(entry.department ?? '').trim() : '';
      // 院系及专业 asks for no school.
      if (field === 'schoolAndMajor' && /院系|系|department|faculty/i.test(opts.askedAs ?? '') && !/校|大学|毕业院|就读院|院校|university|school|college|institution/i.test(opts.askedAs ?? '')) return between && b ? { raw: `${between} ${b}`, source: `${module}[${row.index}].department` } : null;
      // "Current role and company" names the role first.
      if (a && b && field === 'companyAndPosition' && /\b(?:role|title|position)\b.*\b(?:company|employer)\b/i.test(opts.askedAs ?? '')) return { raw: `${b}, ${a}`, source: `${module}[${row.index}].position` };
      return a && b ? { raw: [a, between, b].filter(Boolean).join(' '), source: `${module}[${row.index}].${pair[0]}` } : null;
    }
    if (field === 'classYear') {
      // Which class someone belongs to, wherever it is asked: the schooling they are finishing, not this card's.
      const latest = lastSchooling(rows) ?? row;
      const year = /^(\d{4})/.exec(String((latest.entry as { endDate?: string | null }).endDate ?? ''))?.[1];
      return year ? { raw: year, source: `${module}[${latest.index}].endDate` } : null;
    }
    // 是否在读: a degree with its end still to come is being studied for, whether or not 至今 was ticked. Only for a question
    // that asks it: beside an end date, 至今 would shut the box the date goes in.
    if (module === 'education' && field === 'current' && entry.current !== true && /在读|在校|就读|enrol|stud(?:y|ent)/i.test(opts.askedAs ?? '')) {
      const day = (opts.now ?? new Date()).toISOString().slice(0, 10);
      const [from, to] = [String(entry.startDate ?? ''), String(entry.endDate ?? '')];
      if (from && to && from <= day && to > day) return { raw: true, source: `${module}[${row.index}].endDate` };
    }
    if (field === 'endDate' && entry.current === true && !entry.endDate) return null;
    if (field === 'period') return periodOf(entry, source);
    if (field === 'age') {
      const age = typeof entry.birthDate === 'string' ? ageOf(entry.birthDate, opts.now ?? new Date()) : null;
      return age === null ? null : { raw: age, source: `${module}[${row.index}].birthDate` };
    }
    if (field === 'supervisor') return supervisorAt(entry, resume);
    if (field === 'isHighest') {
      // Whether this card is the highest schooling: unsaid when which one is highest cannot be told.
      const top = highestSchooling(rows);
      return top ? { raw: top.index === row.index, source: `${module}[${top.index}].degree` } : null;
    }
    if (module === 'work' && (field === 'referenceName' || field === 'referencePhone') && clean(entry[field]) === null) {
      return refereeAt(entry, field === 'referenceName' ? 'name' : 'phone', resume);
    }
    // A work with no file of its own goes in with the portfolio file.
    if (module === 'works' && field === 'fileId') {
      return wrap(entry.fileId, `${module}[${row.index}].fileId`) ?? wrap(resume.attachments.portfolioFileId, 'attachments.portfolioFileId');
    }
    // A level asked apart that the applicant left empty is answered by the overall level.
    if ((field === 'listeningSpeaking' || field === 'readingWriting') && clean(entry[field]) === null) {
      return wrap(entry.proficiency, `${module}[${row.index}].proficiency`);
    }
    return wrap(entry[field], source);
  }
  const single = (resume as unknown as Record<string, Record<string, unknown> | undefined>)[module];
  if (!single || typeof single !== 'object') return null;
  return wrap(single[field], `${module}.${field}`);
}

// ---- labels ---------------------------------------------------------------------------------------------

/**
 * Display label of an enum code in the resume's language: the first dictionary synonym written in that
 * language ("father" → 父亲 / Father). Unknown codes come back unchanged.
 */
export function optionLabel(domain: string | null, code: string, locale: Locale): string {
  const syns = domain ? OPTION_SYNONYMS[domain]?.[code] : undefined;
  if (!syns || syns.length === 0) return code;
  const wantCjk = locale === 'zh-CN';
  return syns.find((s) => hasCjk(s) === wantCjk) ?? syns[0]!;
}

// ---- intents --------------------------------------------------------------------------------------------

function withDialCode(rawCode: string, phone: string): string {
  // Already written in full: the number knows its country better than the code beside it.
  if (phone.startsWith('+')) return phone;
  const cc = rawCode && !rawCode.startsWith('+') ? `+${rawCode}` : rawCode;
  const national = cc && cc !== '+86' ? phone.replace(/^0/, '') : phone;
  return cc ? `${cc} ${national}` : national;
}

/** The code a phone widget has selected by itself, by its country picker. Null when it shows none. */
function dialCodeShown(el: Element): string | null {
  const widget = el.closest('.iti');
  if (!widget) return null;
  const separate = widget.querySelector('.iti__selected-dial-code')?.textContent ?? '';
  const picker = widget.querySelector('.iti__selected-country, .iti__selected-flag');
  const said = `${separate} ${picker?.getAttribute('title') ?? ''} ${picker?.getAttribute('aria-label') ?? ''}`;
  return /\+\s*(\d{1,4})/.exec(said)?.[1] ?? null;
}

export interface IntentOptions {
  /** The words on the field, where the same fact has two names. */
  askedAs?: string;
  /** The applicant's own dial code, for a phone widget that has picked another country. */
  dialCode?: string;
  /** Attachment files by id (the run payload's `files`). */
  files?: Record<string, FileData>;
  /** The home address, to tell which of several places of one name is meant. */
  home?: Region;
  /** The most asked for, beside the least: which of two bands that meet at the least is meant. */
  salaryTop?: number;
  /** What the resume says of the school the value is about, for a list that says more than the value. */
  schooling?: Schooling;
  /** The right to work the resume states, for a list that names it in its yes: "Yes - Australian citizen". */
  rights?: string | null;
  /** On a visa with full rights that needs no sponsor, as the resume says. */
  unsponsored?: boolean;
  /** How well the resume says English is spoken, for a list of levels. */
  english?: string | null;
  /** How to answer a gender question that offers a way to decline. Without it: from the resume. */
  genderAnswer?: GenderAnswer;
  /** Optional autofill text formatting / interpolation preset. */
  presetId?: MappingPresetId;
  /** Context used to expand {{company}}, {{role}}, etc. placeholders. */
  presetCtx?: InterpolationContext;
}

const isTextLike = (c: Control) => c.kind === 'text' || c.kind === 'textarea' || c.kind === 'richtext';
const hasPickList = (c: Control) =>
  c.kind === 'select' || c.kind === 'radio' || (c.kind === 'checkbox' && !!c.options);

function parseDate(raw: string): { year: number; month: number; day?: number } | null {
  const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(raw);
  if (!m) return null;
  const out: { year: number; month: number; day?: number } = { year: Number(m[1]), month: Number(m[2]) };
  if (m[3]) out.day = Number(m[3]);
  return out;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Certificates carry the day of these, so one the resume does not hold is never made up. */
const DAY_MATTERS: ReadonlySet<FieldKey> = new Set<FieldKey>(['education.endDate']);

/** `exactDay`: a day the resume does not hold is left out, for the driver to say so, instead of the first of the month. */
function dateIntent(raw: string, control: Control, exactDay = false): FillIntent | null {
  const d = parseDate(raw);
  if (!d) return null;
  if (exactDay && d.day === undefined && control.dateGranularity !== 'year') {
    return { kind: 'date', display: `${d.year}-${pad(d.month)}`, year: d.year, month: d.month };
  }
  const granularity = control.dateGranularity ?? (control.inputType === 'month' ? 'month' : 'day');
  if (granularity === 'day') {
    // Month-only data on a day picker (native input[type=date]): first of the month.
    const day = d.day ?? 1;
    return { kind: 'date', display: `${d.year}-${pad(d.month)}-${pad(day)}`, year: d.year, month: d.month, day };
  }
  const display = granularity === 'month' ? `${d.year}-${pad(d.month)}` : String(d.year);
  return { kind: 'date', display, year: d.year, month: d.month };
}

function choice(domain: string | null, value: string | boolean, label: string): FillIntent {
  return { kind: 'choice', display: label, query: label, match: (options) => matchOption(domain, value, options) };
}

/** The status by its name, or a visa on the list by its needing no sponsor. */
const visaMatcherFor = (status: string, unsponsored: boolean): OptionMatcher => (options) => {
  const m = matchOption('workRightsStatus', status, options);
  const at = m.status === 'none' && unsponsored ? unsponsoredVisa(options) : null;
  return at === null ? m : { status: 'matched', index: at, confidence: 0.9 };
};

const JOB_BOARDS: ReadonlySet<string> = new Set(['seek', 'indeed', 'gradconnection', 'prosple', 'glassdoor', 'zhaopin', 'job51', 'boss', 'liepin', 'nowcoder', 'shixiseng', 'yingjiesheng']);
/** SEEK is a job board, for a list that names kinds of places and not the places. */
function widerSource(text: string): string[] {
  const code = resolveCode('jobSource', text);
  if (!code) return [];
  if (JOB_BOARDS.has(code)) return ['Job board'];
  return code === 'wechat' || code === 'xiaohongshu' ? ['Social media'] : [];
}

/** 江苏-苏州, 江苏省/苏州市: a list that writes the province before the city. */
function matchCity(city: string, options: OptionInfo[]): OptionMatch {
  const m = matchOption(null, city, options);
  if (m.status !== 'none' || !hasCjk(city)) return m;
  const hits = options.flatMap((o, i) => {
    const parts = o.label.split(/\s*[-–—/／>·]\s*/).filter(Boolean);
    return !o.disabled && parts.length > 1 && isSamePlace(city, parts[parts.length - 1]!, 'city') ? [i] : [];
  });
  return hits.length === 1 ? { status: 'matched', index: hits[0]!, confidence: 0.9 } : hits.length > 1 ? { status: 'ambiguous', candidates: hits } : m;
}

function multiOrChoice(domain: string | null, values: string[], control: Control): FillIntent {
  if (control.multiple) {
    return {
      kind: 'multi',
      display: values.join('、'),
      items: values.map((v) => ({ query: v, match: (options) => matchOption(domain, v, options) })),
    };
  }
  // One answer only: the rest of the list, in the order written, for when the page does not offer the first.
  const [first, ...rest] = values;
  const one = choice(domain, first!, first!);
  if (rest.length === 0 || one.kind !== 'choice') return one;
  return { ...one, fallbacks: rest.map((v) => ({ query: v, match: (options: OptionInfo[]) => matchOption(domain, v, options) })) };
}

/** Region parts in the order a person writes them: zh 浙江省杭州市西湖区, en "Brisbane, QLD". */
function regionPath(region: Region): string[] {
  const parts = [region.province, region.city, region.district].map((p) => p?.trim() ?? '').filter(Boolean);
  if (parts.length === 0 && region.country?.trim()) return [region.country.trim()];
  return parts;
}

type PlaceLevel = 'province' | 'city' | 'district';

const PLACE_WORD = /(?:壮族|回族|维吾尔)?自治区$|特别行政区$|[省市区县]$/;
/** What a place of each level may be called when the resume leaves the word off. */
const WORD_OF_LEVEL: Record<PlaceLevel, RegExp> = {
  province: /(?:自治区|特别行政区|省)$|^(?:北京|上海|天津|重庆)市$/,
  city: /市$/,
  district: /[区县市]$/,
};

/**
 * 吉林省 and 吉林市 on a resume can both be written 吉林, and 武侯 can be 武侯区. But 吉林省 is not 吉林市, 朝阳区 is not
 * 朝阳市, and a bare 河北 on a list is the province, not 天津's 河北区.
 */
function isSamePlace(name: string, label: string, level: PlaceLevel): boolean {
  const n = name.trim().replace(/^中国/, '');
  const l = label.trim().replace(/^中国/, '');
  if (n === l) return n !== '';
  const bare = n.replace(PLACE_WORD, '');
  if (!bare || bare !== l.replace(PLACE_WORD, '')) return false;
  if (l === bare) return level !== 'district';
  return n === bare && WORD_OF_LEVEL[level].test(l);
}

/** The entry for a place the list does not name. */
const OTHER_PLACE =
  /^(?:other|others|other\s+(?:city|cities|location|area|region|place)|somewhere\s+else|其他|其它)(?:城市|地区|地區|地点|地點)?\s*(?:\(.*\)|（.*）)?$/i;

/** 其他城市, Other: a list's word for a place it does not name. */
export const isOtherPlace = (label: string): boolean => OTHER_PLACE.test(label.trim());

/** The one "Other" on a list of places. Two of them, or none, and there is nothing to pick. */
function otherPlace(options: OptionInfo[]): OptionMatch {
  const hits = options.flatMap((o, i) => (!o.disabled && !isPlaceholderOption(o) && OTHER_PLACE.test(o.label.trim()) ? [i] : []));
  return hits.length === 1 ? { status: 'matched', index: hits[0]!, confidence: 0.8 } : { status: 'none' };
}

/** 江苏省南京市 and 江苏/南京 without the wider places of the same address. Another province in front stays: it is another place. */
function withoutWider(label: string, level: PlaceLevel, region: Region): string {
  const wider = [region.country, region.province, level === 'district' ? region.city : ''].flatMap((p) => (p?.trim() ? [p.trim()] : []));
  let left = label.trim();
  for (const place of wider) {
    const bare = place.replace(PLACE_WORD, '');
    if (!bare || !left.startsWith(bare)) continue;
    left = left.slice(bare.length).replace(/^(?:特别行政区|(?:壮族|回族|维吾尔)?自治区|省|市)?[/,，\s·-]*/, '');
  }
  return left;
}

/** On a list, the place itself comes first. A longer label has to end in it: 成都市第一中学 is a school. */
function matchPlaceName(name: string, level: PlaceLevel, region: Region, options: OptionInfo[]): OptionMatch {
  const usable = options.flatMap((o, i) => (o.disabled || isPlaceholderOption(o) ? [] : [i]));
  const only = (hits: number[], confidence: number): OptionMatch | null =>
    hits.length === 1 ? { status: 'matched', index: hits[0]!, confidence } : null;
  const found =
    only(usable.filter((i) => options[i]!.label.trim() === name.trim()), 0.95) ??
    only(usable.filter((i) => isSamePlace(name, options[i]!.label, level)), 0.92) ??
    (hasCjk(name) ? only(usable.filter((i) => isSamePlace(name, withoutWider(options[i]!.label, level, region), level)), 0.85) : null);
  if (found) return found;
  const m = matchPlace(name, region, options);
  if (m.status !== 'matched' || !hasCjk(name)) return m;
  return options[m.index]!.label.trim().endsWith(name.trim()) ? m : { status: 'none' };
}

/**
 * A place from a search box. It must be named by the rest of the address: a search that finds only
 * "Brisbane CA, USA" has not found this Brisbane. Several left: narrow by country, then by state.
 */
function matchPlace(name: string, region: Region, options: OptionInfo[]): OptionMatch {
  const found = placeOptions(name, options);
  if (found.length === 0) {
    const m = matchOption(null, name, options);
    // A plain list says the name and nothing else. "Melbourne Beach, FL" only starts like it.
    if (m.status !== 'matched' || hasCjk(name)) return m;
    return options[m.index]!.label.trim().toLowerCase() === name.trim().toLowerCase() ? m : { status: 'none' };
  }
  const country = region.country?.trim() ?? '';
  const province = region.province?.trim() ?? '';
  const hits = found.filter((i) => {
    const label = options[i]!.label;
    if (country && isInOtherCountry(label, country)) return false;
    return !province || !namesOtherState(label.slice(name.length), province, country);
  });
  const parts = [country, province].filter(Boolean);
  const names = (i: number, part: string): boolean =>
    placeSpellings(part, country).some((spelling) => namesPlace(options[i]!.label, spelling));
  // Nothing to check a result against: it could be any place of that name.
  if (parts.length === 0) return hits.length > 0 ? { status: 'ambiguous', candidates: hits } : { status: 'none' };
  let left = hits.filter((i) => parts.some((part) => names(i, part)));
  if (left.length === 0) return { status: 'none' };
  for (const part of parts) {
    const narrowed = left.filter((i) => names(i, part));
    if (narrowed.length > 0) left = narrowed;
  }
  return left.length === 1 ? { status: 'matched', index: left[0]!, confidence: 0.8 } : { status: 'ambiguous', candidates: left };
}

function regionText(region: Region, locale: Locale): string {
  const path = regionPath(region);
  return locale === 'zh-CN' ? path.join('') : [...path].reverse().join(', ');
}

/** The format a question gives in brackets after it: 目前所在地（填写格式：XX省XX市）. */
const FORMAT_HINT = /[（(]\s*(?:填写|书写)?格式(?:为)?\s*[:：]([^)）]*)[)）]/;

/**
 * A place as a text box asks for it. A format in brackets that stops at a level (XX省XX市, xx省) says how far down
 * to write; without one, the whole place goes in.
 */
function regionTextAsked(region: Region, locale: Locale, askedAs: string | undefined): string {
  const format = FORMAT_HINT.exec(askedAs ?? '')?.[1];
  // 生源省份, 高考省份: the province, and no town in it.
  if (locale === 'zh-CN' && region.province && /(?:省份|所在省|省\s*[/、]\s*直辖市)\s*[*＊:：]?\s*$/.test(askedAs ?? '')) return region.province;
  if (locale !== 'zh-CN' || !format || /[区县]/.test(format)) return regionText(region, locale);
  const levels = /市/.test(format) ? [region.province, region.city] : /省/.test(format) ? [region.province] : null;
  const parts = levels?.map((p) => p?.trim() ?? '').filter(Boolean) ?? [];
  return parts.length > 0 ? parts.join('') : regionText(region, locale);
}

const MAY_DECLINE =
  /不愿|不想|不便|不方便|不公开|不透露|不告知|不回答|不作答|不说|拒绝|保密|隐私|prefer not|rather|decline|disclos|not to (?:say|answer|share)|wish|(?:don't|do not) want|no answer|private|confidential/;
/** Read whole: `normalizeLabel` drops brackets that say what to do, and 其他（如有不便可选此项） declines in one. */
const mayDecline = (label: string): boolean => MAY_DECLINE.test(toSimplified(label.normalize('NFKC')).toLowerCase().replace(/’/g, "'"));
const NAMES_A_LEVEL = /专科|大专|本科|学士|硕士|博士|研究生|bachelor|master|ph\.?d|doctor|postgraduate/i;
const DEGREE_AWARD_ZH: Record<string, string> = { bachelor: '学士', master: '硕士', phd: '博士' };

/**
 * Translate a resolved value into what a driver should do with `control`; null when the control cannot
 * take this kind of value (e.g. a file for a text box).
 */
export function toIntent(
  def: FieldKeyDef,
  raw: RawValue,
  control: Control,
  locale: Locale,
  opts: IntentOptions = {},
): FillIntent | null {
  const domain = domainFor(def);
  const kind = control.kind;

  if (def.type === 'file') {
    if (kind !== 'file' || typeof raw !== 'string') return null;
    const file = opts.files?.[raw];
    return file ? { kind: 'file', file } : null;
  }
  if (kind === 'file') return null;

  if (kind === 'checkbox' && !control.options) {
    return def.type === 'bool' && typeof raw === 'boolean' ? { kind: 'check', checked: raw } : null;
  }
  if (def.type === 'period') {
    if (typeof raw !== 'string') return null;
    const [start = '', end = ''] = raw.split('/');
    if (kind === 'date') {
      const [from, to] = control.dateRange ? [dateIntent(start, control), dateIntent(end, control)] : [null, null];
      const saysStillGoing = control.lib === 'feishu' || control.lib === 'native' || (control.lib === 'moka' && control.el.querySelector('input[type=checkbox]') !== null);
      if (from?.kind === 'date' && end === STILL_GOING && saysStillGoing) {
        return { kind: 'dateFrom', display: `${from.display} ~ ${locale === 'zh-CN' ? '至今' : 'Present'}`, start: from };
      }
      if (from?.kind !== 'date' || to?.kind !== 'date') return null;
      return { kind: 'dateRange', display: `${from.display} ~ ${to.display}`, start: from, end: to };
    }
    const text = isTextLike(control) ? periodText(start, end, locale) : null;
    return text === null ? null : { kind: 'text', text };
  }
  if (kind === 'date') {
    // Moka's and Feishu's boxes to the day are for certificates and the like too: none is given a day the resume does not hold.
    const exact = DAY_MATTERS.has(def.key) || control.lib === 'moka' || control.lib === 'feishu';
    return def.type === 'date' && !control.dateRange && typeof raw === 'string' ? dateIntent(raw, control, exact) : null;
  }

  // 往届毕业生 beside 在职人员: someone who graduated before and has a job is the second, and the resume cannot rule that out.
  if (def.key === 'questions.graduateStatus' && raw === 'past_graduate' && (control.options ?? []).some((o) => /在职|employed/i.test(o.label))) return null;

  // A written-out range fits only a box for words: a number box or a list of bands is left to the applicant.
  if (def.key === 'jobIntention.salaryRange' && (!isTextLike(control) || control.el.getAttribute('type') === 'number')) return null;

  switch (def.type) {
    case 'bool': {
      if (typeof raw !== 'boolean') return null;
      const label = optionLabel('yesNo', raw ? 'yes' : 'no', locale);
      if (def.key === 'questions.isFreshGraduate' && hasPickList(control) && !control.multiple) {
        // 是否应届生 on a list of 应届生 and 往届生.
        const match: OptionMatcher = (options) => {
          const m = matchOption('yesNo', raw, options);
          return m.status === 'none' ? matchOption('graduateStatus', raw ? 'fresh_graduate' : 'past_graduate', options) : m;
        };
        return { kind: 'choice', display: label, query: label, match };
      }
      if (def.key === 'workRights.hasFullWorkRights' && raw && opts.rights && hasPickList(control) && !control.multiple) {
        const status = opts.rights;
        const visaMatcher = visaMatcherFor(status, opts.unsponsored === true);
        const match: OptionMatcher = (options) => {
          const m = matchOption('yesNo', raw, options);
          if (m.status !== 'none') return m;
          // "What are your current work rights?" over a list of visas.
          if (/^[\s*]*what\b/i.test(opts.askedAs ?? '')) return visaMatcher(options);
          const yes = options.map((o) => ({ ...o, label: /^\s*(?:yes|是|有)\s*[-–—,，:：(（]\s*(.+?)\s*[)）]?\s*$/i.exec(o.label)?.[1] ?? '' }));
          return matchOption('workRightsStatus', status, yes.map((o) => (o.label ? o : { ...o, disabled: true })));
        };
        return { kind: 'choice', display: label, query: label, match };
      }
      if (hasPickList(control)) return choice('yesNo', raw, label);
      return isTextLike(control) ? { kind: 'text', text: label } : null;
    }
    case 'enum': {
      if (typeof raw !== 'string') return null;
      const label = optionLabel(domain, raw, locale);
      if (def.key === 'basics.gender' && opts.genderAnswer === 'prefer_not_to_say' && hasPickList(control)) {
        // Only the question itself can say that declining is allowed, and a list may not be open yet.
        const match: OptionMatcher = (options) => {
          const decline = matchOption(domain, 'undisclosed', options);
          if (decline.status !== 'none') return decline;
          // A way of declining that is not known here is still one: the answer kept back is not given in its place.
          const unread = options.flatMap((o, i) => (!o.disabled && !isPlaceholderOption(o) && mayDecline(o.label) ? [i] : []));
          return unread.length > 0 ? { status: 'ambiguous', candidates: unread } : matchOption(domain, raw, options);
        };
        const known = control.options ? match(control.options) : null;
        const display = known?.status === 'matched' ? control.options![known.index]!.label : label;
        // A list that loads as you type must not be handed the answer being kept back.
        const query = optionLabel(domain, 'undisclosed', locale);
        return control.multiple
          ? { kind: 'multi', display, items: [{ query, match }] }
          : { kind: 'choice', display, query, match };
      }
      // 学位 is 学士, not 本科. Below that there is none to name.
      const asksAward = def.key === 'education.degree' && locale === 'zh-CN' && /学位/.test(opts.askedAs ?? '') && !/学历/.test((opts.askedAs ?? '').replace(/^[\s*＊]*(?:第一|最高)学历(?=的?学位)/, ''));
      const award = asksAward ? DEGREE_AWARD_ZH[raw] : undefined;
      if (hasPickList(control)) {
        const named = award ?? label;
        const match: OptionMatcher =
          def.key === 'education.educationType'
            ? (o) => {
                const m = studyModeMatcher(raw, opts.schooling)(o);
                // 是否全日制, with 是 and 否 to pick from.
                return m.status === 'none' && /^\s*是否(?:为|是)?\s*全日制/.test(opts.askedAs ?? '') && (raw === 'full_time' || raw === 'part_time') ? matchOption('yesNo', raw === 'full_time', o) : m;
              }
          : def.key === 'education.degree' ? degreeMatcher(raw, opts.schooling)
          : def.key === 'workRights.status' ? visaMatcherFor(raw, opts.unsponsored === true)
          : (o) => matchOption(domain, raw, o);
        return control.multiple
          ? { kind: 'multi', display: named, items: [{ query: named, match }] }
          : { kind: 'choice', display: named, query: named, match };
      }
      // Typed out, a degree there is no name for is not made up.
      if (asksAward && isTextLike(control)) return award ? { kind: 'text', text: award } : null;
      return isTextLike(control) ? { kind: 'text', text: label } : null;
    }
    case 'list': {
      const items = Array.isArray(raw) ? raw : typeof raw === 'string' ? [raw] : null;
      if (!items || items.length === 0) return null;
      if (def.key === 'jobIntention.cities' && hasPickList(control) && !control.multiple) {
        const [one, ...rest] = items.map((city) => ({ query: city, match: (options: OptionInfo[]) => matchCity(city, options) }));
        return { kind: 'choice', display: items[0]!, ...one!, ...(rest.length > 0 ? { fallbacks: rest } : {}) };
      }
      if (def.key === 'jobIntention.positions' && hasPickList(control) && !control.multiple) {
        const [one, ...rest] = items.map((job) => ({ query: job, match: (options: OptionInfo[]) => matchJob(job, options) }));
        return { kind: 'choice', display: items[0]!, ...one!, ...(rest.length > 0 ? { fallbacks: rest } : {}) };
      }
      if (hasPickList(control)) return multiOrChoice(domain, items, control);
      if (kind === 'cascader') return { kind: 'cascade', display: items[0]!, path: [items[0]!] };
      // Days to work are asked for all at once; of the cities and the jobs wanted, the first is the answer.
      if (domain === 'weekday') return { kind: 'text', text: items.join(locale === 'zh-CN' ? '、' : ', ') };
      return { kind: 'text', text: items[0]! };
    }
    case 'region': {
      if (typeof raw !== 'object' || Array.isArray(raw)) return null;
      const region = raw as Region;
      const path = regionPath(region);
      if (path.length === 0) return null;
      if (kind === 'cascader') return { kind: 'cascade', display: regionText(region, locale), path };
      if (hasPickList(control)) {
        const named: [string | undefined, PlaceLevel][] = [
          [region.district, 'district'],
          [region.city, 'city'],
          [region.province, 'province'],
        ];
        const levels = named.flatMap(([name, level]) => (name?.trim() ? [{ query: name.trim(), level }] : []));
        const [first, ...up] = levels.length > 0 ? levels : [{ query: path[0]!, level: 'province' as const }];
        const asked = ({ query, level }: { query: string; level: PlaceLevel }) => ({
          query,
          match: (options: OptionInfo[]) => matchPlaceName(query, level, region, options),
        });
        const own = asked(first!);
        const wider = up.map(asked);
        // A list of a few big cities, and this place is not one of them nor in a state it lists: it is "Other".
        // Only when nothing on the list could be this place, so a driver walking up the levels still gets them.
        const match: OptionMatcher = (options) => {
          const m = own.match(options);
          if (m.status !== 'none' || wider.some((w) => w.match(options).status !== 'none')) return m;
          return otherPlace(options);
        };
        return { kind: 'choice', display: first!.query, query: own.query, match, ...(wider.length > 0 ? { wider } : {}) };
      }
      return { kind: 'text', text: regionTextAsked(region, locale, opts.askedAs) };
    }
    case 'date': {
      const part = typeof raw === 'string' ? datePartOf(control, opts.askedAs ?? '') : null;
      const whole = part ? parseDate(String(raw)) : null;
      if (part && whole) {
        const piece = pieceOf(part, whole);
        if (piece === null) return null;
        const figure = String(piece);
        return hasPickList(control) ? { kind: 'choice', display: figure, query: figure, match: partOption(part, piece) } : { kind: 'text', text: figure };
      }
      if (typeof raw !== 'string' || !isTextLike(control)) return null;
      // "Date of birth (DD/MM/YYYY)" says it in the label as often as in the box.
      const hint = readDateHint(control.el.getAttribute('placeholder')) ?? readDateHint(/[(（\[]([^)）\]]{5,20})[)）\]]\s*[*＊:：]?\s*$/.exec(opts.askedAs ?? '')?.[1]);
      const date = hint ? parseDate(raw) : null;
      // A box that shows a day in its format is a date box in all but name.
      if (date && date.day === undefined && DAY_MATTERS.has(def.key) && hint!.asksDay) return dateIntent(raw, control, true);
      return { kind: 'text', text: date ? formatByPattern(hint!.pattern, date) : raw };
    }
    default: {
      // text, longtext, number
      if (typeof raw === 'object') return null;
      const text = formatWithPreset(def.key, String(raw), locale, opts.presetId ?? 'default', opts.presetCtx);
      if (def.key === 'education.classYear') {
        const year = new RegExp(`(?<!\\d)${text}(?!\\d)`);
        if (!hasPickList(control)) return isTextLike(control) ? { kind: 'text', text: locale === 'zh-CN' ? `${text}届` : text } : null;
        const match: OptionMatcher = (options) => {
          const hits = options.flatMap((o, index) => (year.test(o.label) ? [index] : []));
          // 2024届硕士 says a level as well, which may not be the applicant's.
          if (hits.length === 1 && !NAMES_A_LEVEL.test(options[hits[0]!]!.label)) return { status: 'matched', index: hits[0]!, confidence: 1 };
          return hits.length > 0 ? { status: 'ambiguous', candidates: hits } : { status: 'none' };
        };
        return { kind: 'choice', display: `${text}届`, query: text, match };
      }
      if ((def.key === 'education.school' || def.key === 'education.schoolEn') && hasPickList(control) && !control.multiple) {
        return { kind: 'choice', display: text, query: text, match: schoolMatcher(text, opts.schooling) };
      }
      if (def.key === 'education.ranking' && hasPickList(control) && !control.multiple) {
        return { kind: 'choice', display: text, query: text, match: rankMatcher(text) };
      }
      if (isTextLike(control)) {
        const asked = opts.askedAs ?? '';
        const numbersOnly = control.inputType === 'number';
        const written =
          def.key === 'education.ranking'
            ? rankAsked(text, asked, numbersOnly)
            : def.key === 'jobIntention.noticePeriod'
              ? noticeAsked(text, asked, numbersOnly)
              : def.key === 'questions.internshipMonths' && typeof raw === 'number'
                ? lengthAsked(raw, 'month', asked, numbersOnly, locale === 'zh-CN')
                : (def.key === 'questions.yearsExperience' || def.key === 'questions.yearsLeading') && typeof raw === 'number'
                  ? lengthAsked(raw, 'year', asked, numbersOnly, locale === 'zh-CN')
                  : undefined;
        if (written !== undefined) return written === null ? null : { kind: 'text', text: written };
      }
      if (def.key === 'contact.phone' && opts.dialCode && isTextLike(control)) {
        const shown = dialCodeShown(control.el);
        // A bare number would be read as a number of the country the widget shows.
        if (shown && shown !== opts.dialCode.replace(/\D/g, '')) return { kind: 'text', text: withDialCode(opts.dialCode, text) };
      }
      if (def.key === 'contact.addressCity' && opts.home && hasPickList(control) && !control.multiple) {
        const home = opts.home;
        return { kind: 'choice', display: text, query: text, match: (options) => matchPlace(text, home, options) };
      }
      if (def.key === 'contact.phoneCountryCode' && hasPickList(control) && !control.multiple) {
        const country = opts.home?.country ?? '';
        const match: OptionMatcher = (options) => {
          const m = matchOption(null, text, options);
          if (m.status !== 'ambiguous') return m;
          // +61 is also two islands, and +1 is two countries: the applicant's own country settles it.
          const where = country || MAIN_OF_CODE[text.replace(/\D/g, '')];
          if (!where) return m;
          const at = countryAt(where, m.candidates.map((i) => options[i]!.label.replace(/[(（]?\s*\+\d[\d\s-]*[)）]?/g, ' ').trim()), false);
          if (at >= 0) return { status: 'matched', index: m.candidates[at]!, confidence: 0.9 };
          if (!country) return m;
          const own = matchOption(null, country, m.candidates.map((i) => options[i]!));
          return own.status === 'matched' ? { ...own, index: m.candidates[own.index]! } : m;
        };
        return { kind: 'choice', display: text, query: text, match };
      }
      if ((def.key === 'contact.addressCountry' || def.key === 'education.country' || def.key === 'basics.nationality') && hasPickList(control) && !control.multiple) {
        const match: OptionMatcher = (options) => {
          const m = matchOption(null, text, options);
          if (m.status !== 'none') return m;
          const at = countryAt(text, options.map((o) => (o.disabled ? '' : o.label)), def.key === 'basics.nationality');
          return at >= 0 ? { status: 'matched', index: at, confidence: 0.95 } : m;
        };
        return { kind: 'choice', display: text, query: text, match };
      }
      if (def.key === 'contact.addressProvince' && hasPickList(control) && !control.multiple) {
        const spellings = placeSpellings(text, opts.home?.country ?? '');
        const match: OptionMatcher = (options) => {
          const both = options.flatMap((o, i) => (!o.disabled && isOnlyOf(o.label, spellings) ? [i] : []));
          if (both.length === 1) return { status: 'matched', index: both[0]!, confidence: 1 };
          for (const spelling of spellings) {
            const m = matchOption(null, spelling, options);
            if (m.status !== 'none') return m;
          }
          return { status: 'none' };
        };
        return { kind: 'choice', display: text, query: text, match };
      }
      // A count on a list of counts or ranges: "1-2份" holds 2, "5年以上" holds 7.
      if (def.type === 'number' && typeof raw === 'number' && hasPickList(control) && !control.multiple) {
        const top = def.key === 'jobIntention.salaryMin' ? opts.salaryTop : undefined;
        const match: OptionMatcher = (options) => {
          const m = matchNumber(raw, options);
          if (m.status !== 'ambiguous' || top === undefined) return m;
          // 12000 ends one band and begins the next; the most asked for says which.
          const other = matchNumber(top, options);
          const upper = other.status === 'matched' ? [other.index] : other.status === 'ambiguous' ? other.candidates : [];
          const both = m.candidates.filter((i) => upper.includes(i));
          return both.length === 1 ? { status: 'matched', index: both[0]!, confidence: 0.9 } : m;
        };
        return { kind: 'choice', display: text, query: text, match };
      }
      if (def.key === 'contact.phoneType') {
        const display = locale === 'zh-CN' ? '手机' : 'Mobile';
        const match: OptionMatcher = (options) => {
          const hits = options.flatMap((o, i) => (!o.disabled && isMobileOnly(o.label) ? [i] : []));
          return hits.length === 1 ? { status: 'matched', index: hits[0]!, confidence: 1 } : hits.length > 1 ? { status: 'ambiguous', candidates: hits } : { status: 'none' };
        };
        return hasPickList(control) && !control.multiple ? { kind: 'choice', display, query: display, match } : isTextLike(control) ? { kind: 'text', text: display } : null;
      }
      if (def.key === 'education.degreeClass' && hasPickList(control) && !control.multiple) return { kind: 'choice', display: text, query: text, match: degreeClassMatcher(text) };
      if (def.key === 'languages.english' && hasPickList(control) && !control.multiple) {
        // The list is of tests, or of levels: the highest test held, or the level the resume gives.
        const held = [...testsNamed(text)].sort((a, b) => ENGLISH_LADDER.indexOf(b) - ENGLISH_LADDER.indexOf(a));
        const match: OptionMatcher = (options) => {
          for (const test of held) {
            const m = matchOption('languageCert', test, options);
            if (m.status !== 'none') return m;
          }
          return opts.english ? matchOption('proficiency', opts.english, options) : { status: 'none' };
        };
        return { kind: 'choice', display: text, query: text, match };
      }
      if (def.key === 'education.studyYears') {
        const years = Number(text);
        const display = /[(（](?:年|years?|yrs?)[)）]/i.test(opts.askedAs ?? '') || control.inputType === 'number' ? text : locale === 'zh-CN' ? `${text}年` : `${text} years`;
        if (!hasPickList(control) || control.multiple) return isTextLike(control) ? { kind: 'text', text: display } : null;
        const HAN: Record<string, number> = { 一: 1, 两: 2, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8 };
        const lengthOf = (label: string): number | null => {
          // 4年以上 and 约4年 say something else.
          const m = /^(?:学制|本科|专科|大专|硕士|博士)?\s*(\d(?:\.\d)?|[一两二三四五六七八])\s*(?:年|-?\s*years?)?(半)?(?:学?制)?(?:\s*(?:program(?:me)?|course|degree))?$/i.exec(label.trim());
          return m ? (HAN[m[1]!] ?? Number(m[1])) + (m[2] ? 0.5 : 0) : null;
        };
        const match: OptionMatcher = (options) => {
          const hits = options.flatMap((o, i) => (!o.disabled && lengthOf(o.label) === years ? [i] : []));
          return hits.length === 1 ? { status: 'matched', index: hits[0]!, confidence: 0.95 } : { status: 'none' };
        };
        return { kind: 'choice', display, query: display, match };
      }
      if (def.key === 'education.yearOfStudy') {
        const at = decodeStudyYear(text);
        if (!at) return null;
        const display = studyYearText(at, locale === 'zh-CN');
        return hasPickList(control) && !control.multiple ? { kind: 'choice', display, query: display, match: studyYearMatcher(at) } : isTextLike(control) ? { kind: 'text', text: display } : null;
      }
      // "6-6.9" for 6.3 out of 7, on a list that ends at the resume's own scale. On any other the number means something else.
      const scale = def.key === 'education.averageMark' ? 100 : def.key === 'education.gpa' ? (opts.schooling?.scale ?? null) : null;
      if (scale !== null && hasPickList(control) && !control.multiple && /^\d+(?:\.\d+)?$/.test(text)) {
        const match: OptionMatcher = (options) => {
          const m = matchOption(domain, text, options);
          if (m.status !== 'none') return m;
          const top = Math.max(0, ...options.flatMap((o) => (o.label.match(/\d+(?:\.\d+)?/g) ?? []).map(Number)));
          return top === scale ? matchNumber(Number(text), options) : m;
        };
        return { kind: 'choice', display: text, query: text, match };
      }
      if (def.key === 'jobIntention.howDidYouHear' && hasPickList(control) && !control.multiple) return multiOrChoice(domain, [text, ...widerSource(text)], control);
      if (hasPickList(control)) return multiOrChoice(domain, [text], control);
      if (kind === 'cascader') return { kind: 'cascade', display: text, path: [text] };
      return { kind: 'text', text };
    }
  }
}
