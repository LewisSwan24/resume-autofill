// Two lists about schooling that do not say things the way a resume does: 学习形式, which may ask where the schooling was
// as much as how, and a rank asked as a band (前5%, 前10%).
import { matchOption } from '../dictionary';
import { livesInCountry } from '../dictionary/places';
import type { OptionMatch, OptionMatcher } from '../drivers/types';
import type { Resume } from '../schema';
import type { OptionInfo } from './types';

const NONE: OptionMatch = { status: 'none' };
const taken = (index: number): OptionMatch => ({ status: 'matched', index, confidence: 1 });

// ---- 学习形式 --------------------------------------------------------------------------------------------------------

/** 海外留学生, 留学, 境外院校: schooling outside the mainland. */
const ABROAD = /留学|海外|境外|国外|overseas/i;
/** 统招, 全国普通高等院校: a place in the mainland's own system. */
const MAINLAND = /统招|普招|普通高等|普通高校/;
/** 全国普通高等院校全日制, whole: the mainland's ordinary schooling, by how it was studied. */
const ORDINARY = /^(?:全国)?普通高(?:等院校|等学校|等教育|校)(非)?全日制(?:教育)?$/;
/** Neither the mainland nor plainly 留学: forms count these either way. */
const EITHER_WAY = /香港|澳门|澳門|台湾|台灣|hong ?kong|maca[ou]|taiwan/i;

/** Where a school in `country` was. Null when the resume does not say, or forms would not agree. */
function whereStudied(country: string): 'mainland' | 'abroad' | null {
  if (!country.trim() || EITHER_WAY.test(country)) return null;
  return livesInCountry(country, 'China') ? 'mainland' : 'abroad';
}

/** The option for how a school in `country` was attended. A degree from abroad never goes under the mainland's system. */
export function studyModeMatcher(mode: string, country: string): OptionMatcher {
  const where = whereStudied(country);
  // A search narrows the list: that it asked where, before, still counts.
  let asksWhere = false;
  return (options) => {
    const labels = options.map((o) => o.label.replace(/\s+/g, ''));
    const among = (keep: (label: string) => boolean): OptionMatch => {
      const kept = labels.flatMap((label, i) => (keep(label) ? [i] : []));
      const m = matchOption('educationType', mode, kept.map((i) => options[i]!));
      if (m.status === 'matched') return { ...m, index: kept[m.index]! };
      return m.status === 'ambiguous' ? { ...m, candidates: m.candidates.map((i) => kept[i]!) } : m;
    };
    const abroad = labels.flatMap((label, i) => (ABROAD.test(label) ? [i] : []));
    if (abroad.length > 0) asksWhere = true;

    if (where === 'abroad') {
      if (abroad.length === 1) return taken(abroad[0]!);
      return abroad.length > 1 ? { status: 'ambiguous', candidates: abroad } : among((label) => !MAINLAND.test(label));
    }
    const plain = among((label) => !ABROAD.test(label));
    const ordinary = labels.findIndex((label) => {
      const m = ORDINARY.exec(label);
      return m !== null && (m[1] ? 'part_time' : 'full_time') === mode;
    });
    if (where === 'mainland') return plain.status === 'none' && ordinary >= 0 ? taken(ordinary) : plain;
    // Not known where: only an option that does not say either is safe.
    if (plain.status === 'matched') return asksWhere && MAINLAND.test(labels[plain.index]!) ? { status: 'ambiguous', candidates: [plain.index, ...abroad] } : plain;
    return plain.status === 'none' && ordinary >= 0 ? { status: 'ambiguous', candidates: [ordinary, ...abroad] } : plain;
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
