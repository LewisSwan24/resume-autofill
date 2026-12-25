// A rank and a length of time in the way a box counts them. What cannot be said that way is not said at all. Pure.

/** 5/120, 第5名/共120人. */
const PLACE = /^第?(\d+)名?[/／](?:共)?(\d+)[人名]?$/;
const SHARE = /^(?:前|top)?(\d+(?:\.\d+)?)[%％]$/i;

export function placeOf(ranking: string): { nth: number; of: number } | null {
  const m = PLACE.exec(ranking.replace(/\s+/g, ''));
  const [nth, of] = m ? [Number(m[1]), Number(m[2])] : [0, 0];
  return nth >= 1 && nth <= of ? { nth, of } : null;
}

/** The rank for a text box: a share where the label asks for one, the place alone in a box for numbers. */
export function rankAsked(ranking: string, askedAs: string, numbersOnly: boolean): string | null {
  const raw = ranking.trim();
  const asked = askedAs.normalize('NFKC');
  const place = placeOf(raw);
  // The 95th percentile is the top 5%: which way round the applicant wrote it is not known.
  if (/percentile/i.test(asked)) return /percentile|\dth\b/i.test(raw) ? raw : null;
  if (/%|百分比|百分位|比例|percent|前\s*\(?\s*百分/i.test(asked)) {
    const share = place ? Math.ceil((place.nth / place.of) * 1000) / 10 : Number(SHARE.exec(raw.replace(/\s+/g, ''))?.[1] ?? NaN);
    if (Number.isNaN(share)) return null;
    return numbersOnly || /\(\s*%\s*\)|前\s*[_\s]*%/.test(asked) ? String(share) : `${share}%`;
  }
  if (/名次|第几/.test(asked) && place && !/总|\//.test(asked)) return String(place.nth);
  if (!numbersOnly) return raw;
  return place ? String(place.nth) : /^\d+$/.test(raw) ? raw : null;
}

type Unit = 'day' | 'week' | 'month' | 'year';
const UNIT_WORDS: readonly [Unit, string][] = [
  ['day', '天|日|工作日|days?|business days?|working days?'],
  ['week', '周|星期|weeks?'],
  ['month', '个?月|months?'],
  ['year', '年|years?'],
];
const unitNamed = (text: string): Unit | null => UNIT_WORDS.find(([, words]) => new RegExp(`^(?:${words})$`, 'i').test(text.trim()))?.[0] ?? null;

/** The unit a label counts in: 通知期（天）, Notice period (weeks), 多少个月. */
export function unitAsked(askedAs: string): Unit | null {
  const asked = askedAs.normalize('NFKC');
  for (const m of asked.matchAll(/\(([^()]{1,16})\)/g)) {
    const unit = unitNamed(m[1]!);
    if (unit) return unit;
  }
  const said = /(?:多少|几)\s*(天|周|个?月|年)|(天数|周数|月数|年数)|how many (days|weeks|months|years)|(?:in|number of) (days|weeks|months|years)/i.exec(asked);
  return said ? unitNamed((said[1] ?? said[2]?.slice(0, 1) ?? said[3] ?? said[4])!) : null;
}

/** "1 month", 30天, 两周 as a number of what is asked; the text itself where nothing is; null where the two do not meet. */
export function noticeAsked(notice: string, askedAs: string, numbersOnly: boolean): string | null {
  const raw = notice.trim();
  const unit = unitAsked(askedAs);
  if (!unit) return numbersOnly && !/^\d+(?:\.\d+)?$/.test(raw) ? null : raw;
  const m = /^(\d+(?:\.\d+)?|[一两二三四六])\s*(\S.*)$/.exec(raw.normalize('NFKC'));
  if (!m) return /^0$|无需|随时|none|immediate|no notice/i.test(raw) ? '0' : null;
  const n = Number(({ 一: 1, 两: 2, 二: 2, 三: 3, 四: 4, 六: 6 } as Record<string, number>)[m[1]!] ?? m[1]);
  const own = unitNamed(m[2]!.replace(/(?:'|’)?\s*notice$/i, ''));
  if (own === unit) return String(n);
  // How many days a month has is not agreed on; a week has seven.
  return own === 'week' && unit === 'day' ? String(n * 7) : null;
}

/** A number of months or years, in the unit asked. With no unit in sight, a text box gets it written out. */
export function lengthAsked(n: number, own: 'month' | 'year', askedAs: string, numbersOnly: boolean, zh: boolean): string | null {
  const unit = unitAsked(askedAs);
  if (unit === own) return String(n);
  if (unit === 'month' && own === 'year') return String(Math.round(n * 12));
  if (unit === 'year' && own === 'month') return n % 12 === 0 ? String(n / 12) : null;
  if (unit) return null;
  if (numbersOnly || own === 'year' || /月|month/i.test(askedAs)) return String(n);
  return zh ? `${n}个月` : `${n} month${n === 1 ? '' : 's'}`;
}
