// Lists about schooling that do not say things the way a resume does. Many are written for the mainland's own system:
// 统招 or 国内 is a statement about the school, which only the resume's country can back. An option that says more than the
// resume does is never picked for it (../dictionary/sameAnswer.ts); here is what else the resume may say.
import { matchOption, resolveCode, sameWords, withoutShortForm } from '../dictionary';
import { livesInCountry, withoutCountry } from '../dictionary/places';
import type { OptionMatch, OptionMatcher } from '../drivers/types';
import type { Resume } from '../schema';
import type { OptionInfo } from './types';

const NONE: OptionMatch = { status: 'none' };
const taken = (index: number): OptionMatch => ({ status: 'matched', index, confidence: 1 });

/** What the resume says of the school an answer is about, beside the answer itself. */
export interface Schooling {
  country: string;
  /** full_time or part_time; empty when the resume does not say. */
  mode: string;
  /** The school under each of its names. */
  names: string[];
  /** What the grade is out of; null when the resume does not say. */
  scale?: number | null;
}

const UNSAID: Schooling = { country: '', mode: '', names: [] };

/** The school a resume path is about: education[1].educationType. */
export function schoolingAt(resume: Resume, source: string): Schooling {
  const e = resume.education[Number(/^education\[(\d+)\]/.exec(source)?.[1] ?? -1)];
  return e ? { country: e.country, mode: e.educationType ?? '', names: [e.school, e.schoolEn].filter((n) => n.trim()), scale: Number(e.gpaScale) || null } : UNSAID;
}

// ---- where and how it was studied ----------------------------------------------------------------------------------

/** 海外留学生, 留学, 境外院校: schooling outside the mainland. */
const ABROAD = /海外留学|留学|海外|境外|国外|国[（(]境[）)]外|overseas/gi;
/** In the mainland, and no more than that. */
const IN_CHINA = /国内|中国大陆|大陆|(?:全国)?普通高(?:等院校|等学校|等教育|校)/g;
/** Full-time in the mainland is what these name. 重点, 一本 and 985 rank the school, which no resume here says. */
const ORDINARY = /统招|统分|普招|普通(?!高中)/g;
const FULL_TIME = /(?<!非)全日制|full[- ]time/gi;
const PART_TIME = /非全日制|part[- ]time/gi;

/** Neither the mainland nor plainly 留学: forms count these either way. */
const EITHER_WAY = /香港|澳门|澳門|台湾|台灣|hong ?kong|maca[ou]|taiwan/i;

type Where = 'mainland' | 'abroad' | null;

/** Where a school in `country` was. Null when the resume does not say, or forms would not agree. */
export function whereStudied(country: string): Where {
  if (!country.trim() || EITHER_WAY.test(country)) return null;
  return livesInCountry(country, 'China') ? 'mainland' : 'abroad';
}

/** 海外学历 and 国内学历, two parts of one form: which schooling belongs in each. */
export function studiedWhereAsked(title: string): Where {
  const text = title.normalize('NFKC').trim();
  if (/^(?:海外|境外|国外|留学)(?:学历|教育|学习|院校|高校|就读|求学)|^(?:overseas|international) (?:education|study|qualifications?)\b/i.test(text)) return 'abroad';
  return /^(?:国内|境内)(?:学历|教育|学习|院校|高校|就读|求学)/.test(text) ? 'mainland' : null;
}

/** The entries of that schooling. One with no country counts as at home only where no entry speaks of another. */
export function studiedIn<T extends { entry: unknown }>(rows: readonly T[], where: Exclude<Where, null>): T[] {
  const of = (r: T) => r.entry as { country?: string; school?: string; schoolEn?: string };
  const place = (r: T): Where => whereStudied(of(r).country ?? '');
  const han = (r: T): boolean => /\p{Script=Han}/u.test(of(r).school ?? '');
  const latin = (r: T): boolean => !han(r) && !!(of(r).school ?? '').trim();
  const unsaid = (r: T): boolean => !(of(r).country ?? '').trim();
  if (where === 'abroad') return rows.filter((r) => place(r) === 'abroad' || (unsaid(r) && latin(r)));
  const anyAbroad = rows.some((r) => !unsaid(r) && place(r) !== 'mainland');
  return rows.filter((r) => place(r) === 'mainland' || (unsaid(r) && han(r) && !anyAbroad));
}

interface AddedWords {
  /** The resume says so too. */
  backed: RegExp[];
  /** Those, and the ones it does not speak against. */
  possible: RegExp[];
}

/** The words a list may add to an answer. How it was studied is one only where that is not the answer itself. */
function addedWords({ country, mode }: Schooling, asksMode = false): AddedWords {
  const where = whereStudied(country);
  const is = (yes: boolean, unsaid: boolean): 'backed' | 'possible' | null => (yes ? 'backed' : unsaid ? 'possible' : null);
  const home = is(where === 'mainland', where === null);
  const full = is(mode === 'full_time', !mode);
  const said: [RegExp, 'backed' | 'possible' | null][] = [
    [IN_CHINA, home],
    [ORDINARY, home && full && (home === 'backed' && full === 'backed' ? 'backed' : 'possible')],
    [ABROAD, is(where === 'abroad', where === null)],
    [FULL_TIME, asksMode ? null : full],
    [PART_TIME, asksMode ? null : is(mode === 'part_time', !mode)],
  ];
  const of = (...kinds: string[]) => said.filter(([, kind]) => kind && kinds.includes(kind)).map(([words]) => words);
  return { backed: of('backed'), possible: of('backed', 'possible') };
}

/**
 * The option for `code` as the list words it, or with only such words beside it as the resume backs: 统招本科 for a
 * full-time mainland degree. Where the resume leaves the matter open, the option is shown to the applicant and not taken.
 */
function withBacking(domain: string, code: string, { backed, possible }: AddedWords, alone = ''): OptionMatcher {
  const without = (options: OptionInfo[], words: RegExp[]): OptionInfo[] =>
    options.map((o) => {
      const left = words.reduce((label, w) => label.replace(w, ''), o.label.normalize('NFKC'));
      // 统招 by itself, on a list of study modes, is the mode.
      return { ...o, label: /[\p{L}\p{N}]/u.test(left) || left === o.label ? left : alone };
    });
  return (options) => {
    const said = matchOption(domain, code, options);
    if (said.status !== 'none') return said;
    const m = matchOption(domain, code, without(options, backed));
    if (m.status !== 'none') return m;
    const open = matchOption(domain, code, without(options, possible));
    return open.status === 'matched' ? { status: 'ambiguous', candidates: [open.index] } : open;
  };
}

const LEVELS: Readonly<Record<string, number>> = { high_school: 1, associate: 2, bachelor: 3, master: 4, phd: 5 };
const LEVEL_BOUND = /^(.+?)\s*(及以上|及以下|or above|or higher|and above|or below|or lower|and below)(?:学历|学位)?$/i;

/** 硕士及以上 for a master's, 本科及以下 for a diploma. Two that both hold it are shown and not taken. */
function levelBound(degree: string, options: OptionInfo[]): OptionMatch {
  const mine = LEVELS[degree];
  if (mine === undefined) return NONE;
  const hits = options.flatMap((o, i) => {
    const m = LEVEL_BOUND.exec(o.label.normalize('NFKC').trim());
    const level = m && LEVELS[resolveCode('degree', m[1]!) ?? ''];
    if (!m || level === undefined || level === null || o.disabled) return [];
    return (/以上|above|higher/i.test(m[2]!) ? mine >= level : mine <= level) ? [i] : [];
  });
  return hits.length === 1 ? taken(hits[0]!) : hits.length > 1 ? { status: 'ambiguous', candidates: hits } : NONE;
}

/** The option for a degree: 本科, or 统招本科 only where the resume backs it. */
export const degreeMatcher = (degree: string, about: Schooling = UNSAID): OptionMatcher => {
  const named = withBacking('degree', degree, addedWords(about));
  return (options) => {
    const m = named(options);
    return m.status === 'none' ? levelBound(degree, options) : m;
  };
};

/** The option for how a school was attended. */
export function studyModeMatcher(mode: string, about: Schooling = UNSAID): OptionMatcher {
  const match = withBacking('educationType', mode, addedWords({ ...about, mode }, true), mode === 'full_time' ? '全日制' : '');
  return (options) => {
    if (whereStudied(about.country) === 'abroad') {
      const abroad = options.flatMap((o, i) => (o.label.search(ABROAD) >= 0 ? [i] : []));
      if (abroad.length > 0) return abroad.length === 1 ? taken(abroad[0]!) : { status: 'ambiguous', candidates: abroad };
    }
    return match(options);
  };
}

// ---- the school ----------------------------------------------------------------------------------------------------

/**
 * The school by one of its names in the resume, or by both, and with its own country or short form beside it. Any other name, however
 * near, is another school.
 */
export function schoolMatcher(name: string, about: Schooling = UNSAID): OptionMatcher {
  const names = [name, ...about.names.filter((n) => n !== name)];
  const inBoth = names.flatMap((a) => names.flatMap((b) => (a === b ? [] : [`${a} ${b}`])));
  return (options) => {
    const plain = options.map((o) => {
      const label = withoutShortForm(o.label, names);
      return { ...o, label: about.country.trim() ? withoutCountry(label, about.country) : label };
    });
    for (const list of [options, plain]) {
      for (const n of names) {
        const m = matchOption(null, n, list);
        if (m.status !== 'none') return m;
      }
      const both = list.flatMap((o, i) => (!o.disabled && inBoth.some((n) => sameWords(n, o.label)) ? [i] : []));
      if (both.length > 0) return both.length === 1 ? taken(both[0]!) : { status: 'ambiguous', candidates: both };
    }
    return NONE;
  };
}

// ---- a rank as a band -----------------------------------------------------------------------------------------------

/** 5/120, 第5名/共120人: a place out of a total. */
const PLACE = /^第?(\d+)名?[/／](?:共)?(\d+)[人名]?$/;
/** 前8%, Top 8%, 8%: already a share, and only its upper end. */
const SHARE = /^(?:前|top)?(\d+(?:\.\d+)?)[%％]$/i;
const TOP_BAND = /^(?:(?:专业|年级|班级)?(?:排名)?前|top)(\d+(?:\.\d+)?)[%％](?:以内)?$|^(\d+(?:\.\d+)?)[%％]以内$/i;
const BETWEEN_BAND = /^(?:前)?(\d+(?:\.\d+)?)[%％]?[-–—~～至到](\d+(?:\.\d+)?)[%％]$/;

/** From here up a match is the words themselves, not a likeness. */
const SAID_OUTRIGHT = 0.95;

/** The narrowest band that holds the rank. A rank with no total says nothing of its share. */
export function rankMatcher(ranking: string): OptionMatcher {
  const raw = ranking.replace(/\s+/g, '');
  const place = PLACE.exec(raw);
  const [nth, of] = place ? [Number(place[1]), Number(place[2])] : [0, 0];
  const exact = nth >= 1 && nth <= of;
  const share = exact ? (nth / of) * 100 : place ? NaN : Number(SHARE.exec(raw)?.[1] ?? NaN);
  return (options: OptionInfo[]) => {
    const said = matchOption(null, ranking, options);
    if (Number.isNaN(share)) return said;
    let best: { index: number; to: number } | null = null;
    for (const [index, o] of options.entries()) {
      const label = o.label.replace(/\s+/g, '');
      const top = TOP_BAND.exec(label);
      // A share such as 前8% may be a place in any band below it.
      const between = exact && !top ? BETWEEN_BAND.exec(label) : null;
      if (!top && !between) continue;
      const from = between ? Number(between[1]) : 0;
      const to = Number(between ? between[2] : (top![1] ?? top![2]));
      if (share <= to && share > from && (!best || to < best.to)) best = { index, to };
    }
    if (best) return taken(best.index);
    // A share is a number: a label that merely looks like it (前15% for 5%) is another one.
    return said.status === 'matched' && said.confidence < SAID_OUTRIGHT ? NONE : said;
  };
}
