// Lists about schooling that do not say things the way a resume does. Many are written for the mainland's own system:
// 统招 or 国内 is a statement about the school, which only the resume's country can back. An option that says more than the
// resume does is never picked for it.
import { matchOption } from '../dictionary';
import { livesInCountry, withoutCountry } from '../dictionary/places';
import type { OptionMatch, OptionMatcher } from '../drivers/types';
import type { Resume } from '../schema';
import type { OptionInfo } from './types';

const NONE: OptionMatch = { status: 'none' };
const taken = (index: number): OptionMatch => ({ status: 'matched', index, confidence: 1 });

// ---- where the school was -------------------------------------------------------------------------------------------

/** 海外留学生, 留学, 境外院校: schooling outside the mainland. */
const ABROAD = /留学|海外|境外|国外|国[（(]境[）)]外|overseas/i;
/** 统招, 全国普通高等院校, 国内, 重点: a place in the mainland's own system. */
const MAINLAND = /统招|统分|普招|普通|国内|大陆|重点|双一流|985|211|[一二三]本/;
/** 自考, 函授, 在职, 双学位: ways of studying that a level or 非全日制 alone does not say. */
const SAYS_MORE = /自考|自学考试|成人|成教|成考|函授|夜大|电大|网络|网教|远程|党校|专升本|双学/;
/** 全国普通高等院校全日制, whole: the mainland's ordinary schooling, by how it was studied. */
const ORDINARY = /^(?:全国)?普通高(?:等院校|等学校|等教育|校)(非)?全日制(?:教育)?$/;
/** Neither the mainland nor plainly 留学: forms count these either way. */
const EITHER_WAY = /香港|澳门|澳門|台湾|台灣|hong ?kong|maca[ou]|taiwan/i;

type Where = 'mainland' | 'abroad' | null;

/** Where a school in `country` was. Null when the resume does not say, or forms would not agree. */
function whereStudied(country: string): Where {
  if (!country.trim() || EITHER_WAY.test(country)) return null;
  return livesInCountry(country, 'China') ? 'mainland' : 'abroad';
}

/** The match, unless its option says where the school was and the resume says otherwise, or does not say. */
function backed(m: OptionMatch, options: OptionInfo[], where: Where): OptionMatch {
  if (m.status !== 'matched') return m;
  const label = options[m.index]!.label;
  const says: Where = ABROAD.test(label) ? 'abroad' : MAINLAND.test(label) ? 'mainland' : null;
  if (says === null || says === where) return m;
  return where === null ? { status: 'ambiguous', candidates: [m.index] } : NONE;
}

// ---- 学历 and 学位 ----------------------------------------------------------------------------------------------------

/** The option for a degree from a school in `country`: 本科, or 统招本科 only where the resume backs it. */
export function degreeMatcher(degree: string, country: string): OptionMatcher {
  const where = whereStudied(country);
  return (options) => {
    const m = matchOption('degree', degree, options);
    if (m.status === 'matched' && (SAYS_MORE.test(options[m.index]!.label) || /在职/.test(options[m.index]!.label))) return NONE;
    return backed(m, options, where);
  };
}

// ---- 学习形式 --------------------------------------------------------------------------------------------------------

/** The option for how a school in `country` was attended. */
export function studyModeMatcher(mode: string, country: string): OptionMatcher {
  const where = whereStudied(country);
  return (options) => {
    const labels = options.map((o) => o.label.replace(/\s+/g, ''));
    const abroad = labels.flatMap((label, i) => (ABROAD.test(label) ? [i] : []));
    if (where === 'abroad' && abroad.length > 0) return abroad.length === 1 ? taken(abroad[0]!) : { status: 'ambiguous', candidates: abroad };

    const kept = labels.flatMap((label, i) => (ABROAD.test(label) || SAYS_MORE.test(label) ? [] : [i]));
    const m = matchOption('educationType', mode, kept.map((i) => options[i]!));
    if (m.status === 'matched') return backed({ ...m, index: kept[m.index]! }, options, where);
    if (m.status === 'ambiguous') return { ...m, candidates: m.candidates.map((i) => kept[i]!) };
    const ordinary = labels.findIndex((label) => {
      const said = ORDINARY.exec(label);
      return said !== null && (said[1] ? 'part_time' : 'full_time') === mode;
    });
    return ordinary >= 0 ? backed(taken(ordinary), options, where) : NONE;
  };
}

// ---- the school ----------------------------------------------------------------------------------------------------

/** The school by its name, also where the list puts the school's own country beside it. */
export function schoolMatcher(name: string, country: string): OptionMatcher {
  return (options) => {
    const said = matchOption(null, name, options);
    return said.status !== 'none' || !country.trim() ? said : matchOption(null, name, options.map((o) => ({ ...o, label: withoutCountry(o.label, country) })));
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

/** The country of the school a resume path is about: education[1].educationType. */
export const schoolCountryAt = (resume: Resume, source: string): string =>
  resume.education[Number(/^education\[(\d+)\]/.exec(source)?.[1] ?? -1)]?.country ?? '';
