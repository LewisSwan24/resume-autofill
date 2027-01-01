// A date asked for in pieces: "Start date year" beside "Start date month", 毕业年份 on a list of years. Each box takes its own
// piece of the one date the resume holds. Pure.
import { isPlaceholderOption } from '../dictionary';
import type { OptionMatcher } from '../drivers/types';
import type { Control, OptionInfo } from './types';

export type DatePart = 'year' | 'month' | 'day';

const A_YEAR = /^(?:19|20)\d{2}\s*(?:年|届)?$/;
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const ZH_MONTHS = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];

/** Which month an option is, from 1; 0 when it is none: 6, 06, 6月, June, Jun, "06 - June", 六月. */
function monthOf(label: string): number {
  const t = label.normalize('NFKC').trim().toLowerCase();
  const zh = /^(十[一二]?|[一二三四五六七八九])月$/.exec(t);
  if (zh) return ZH_MONTHS.indexOf(zh[1]!) + 1;
  const m = /^(?:(\d{1,2})\s*月?)?\s*[-–—.(/]?\s*([a-z]{3,9})?\.?\)?$/.exec(t);
  if (!m || (!m[1] && !m[2])) return 0;
  const byNumber = m[1] ? Number(m[1]) : 0;
  const byName = m[2] ? MONTHS.findIndex((name) => name === m[2] || name.slice(0, 3) === m[2] || (m[2] === 'sept' && name === 'september')) + 1 : 0;
  if ((m[2] && !byName) || (byNumber && byName && byNumber !== byName)) return 0;
  const month = byNumber || byName;
  return month >= 1 && month <= 12 ? month : 0;
}

const A_DAY = /^(\d{1,2})(?:日|号|st|nd|rd|th)?$/i;
const dayOf = (label: string): number => Number(A_DAY.exec(label.normalize('NFKC').trim())?.[1] ?? 0);

const real = (options: readonly OptionInfo[]): OptionInfo[] => options.filter((o) => !isPlaceholderOption(o));

function partListed(options: readonly OptionInfo[]): DatePart | null {
  const list = real(options);
  if (list.length >= 2 && list.filter((o) => A_YEAR.test(o.label.normalize('NFKC').trim())).length >= list.length - 1) return 'year';
  if (list.length >= 28 && list.length <= 31 && new Set(list.map((o) => dayOf(o.label))).size === list.length && list.every((o) => dayOf(o.label) >= 1 && dayOf(o.label) <= 31)) return 'day';
  return list.length === 12 && new Set(list.map((o) => monthOf(o.label))).size === 12 && list.every((o) => monthOf(o.label) > 0) ? 'month' : null;
}

/** What the words ask for, when they name one piece and not the other. */
function partNamed(label: string): DatePart | null {
  const t = label.normalize('NFKC').toLowerCase();
  // 工作年限, "years of experience" and 学年 count something else.
  if (/年限|学年|年级|年龄|年薪|周年|years/.test(t)) return null;
  const year = /(?<![a-z])(?:year|yyyy)(?![a-z])|年份|哪一?年|年\s*[*:：]*$/.test(t);
  const month = /(?<![a-z])(?:month|mm)(?![a-z])|月/.test(t);
  // 日期 is a whole date, and "days" are counted.
  const day = /(?<![a-z])(?:day|dd)(?![a-z])|日\s*[*:：]*$/.test(t) && !/生日/.test(t);
  const named = [year && 'year', month && 'month', day && 'day'].filter((p): p is DatePart => !!p);
  return named.length === 1 ? named[0]! : null;
}

/** The piece of a date this control takes; null for a whole one. */
export function datePartOf(control: Control, label: string): DatePart | null {
  if (control.kind === 'select' || control.kind === 'radio') return control.options && real(control.options).length > 0 ? partListed(control.options) : partNamed(label);
  if (control.kind !== 'text') return null;
  const part = partNamed(label);
  // "Start date month" has its year in a box of its own; "Graduation month" alone may want both.
  if (part === 'month' && /\bdate month\b|^(?:(?:start|end|finish|from|to)(?:ing)? )?month\s*[*:：]*$|^(?:月|(?:开始|结束|起始|截止)?月份)\s*[*:：]*$/i.test(label.trim())) return part;
  // A month in words or in figures: only a box for figures says which.
  return part === 'month' && control.inputType !== 'number' && control.el.getAttribute('maxlength') !== '2' ? null : part;
}

/** The figure for that piece; null when the resume does not hold it. */
export const pieceOf = (part: DatePart, date: { year: number; month: number; day?: number | undefined }): number | null => date[part] ?? null;

export function partOption(part: DatePart, figure: number): OptionMatcher {
  return (options) => {
    const hits = options.flatMap((o, i) => {
      if (o.disabled || isPlaceholderOption(o)) return [];
      const label = o.label.normalize('NFKC').trim();
      return (part === 'year' ? A_YEAR.test(label) && Number(label.slice(0, 4)) === figure : (part === 'month' ? monthOf(label) : dayOf(label)) === figure) ? [i] : [];
    });
    return hits.length === 1 ? { status: 'matched', index: hits[0]!, confidence: 1 } : hits.length > 1 ? { status: 'ambiguous', candidates: hits } : { status: 'none' };
  };
}
