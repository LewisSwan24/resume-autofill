// When someone can work in an ordinary week, kept as "mon 09:00-17:00": casual jobs and internships ask for it as days,
// as hours, as one box for each day, or as a line of text. Pure.
import { WEEKDAYS } from '../schema/questions';

export type Weekday = (typeof WEEKDAYS)[number];
export interface Span {
  day: Weekday;
  /** HH:MM; the last one of a day is 24:00. */
  from: string;
  to: string;
}

export const SPANS_A_DAY = 4;
const SPAN = /^(mon|tue|wed|thu|fri|sat|sun) (\d{2}:\d{2})-(\d{2}:\d{2})$/;
export const minutesOf = (time: string): number => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

export function spansOf(week: readonly string[] | undefined): Span[] {
  return (week ?? [])
    .flatMap((line): Span[] => {
      const m = SPAN.exec(line);
      return m && minutesOf(m[2]!) < minutesOf(m[3]!) && minutesOf(m[3]!) <= 1440 ? [{ day: m[1] as Weekday, from: m[2]!, to: m[3]! }] : [];
    })
    .sort((a, b) => WEEKDAYS.indexOf(a.day) - WEEKDAYS.indexOf(b.day) || a.from.localeCompare(b.from));
}

/** One day's times put in place of what it had; times that touch or cross are joined, and one that ends before it starts is left out. */
export function withDay(week: readonly string[] | undefined, day: Weekday, times: readonly { from: string; to: string }[]): string[] {
  const own: { from: string; to: string }[] = [];
  for (const t of [...times].map((x) => ({ from: x.from, to: x.to === '00:00' ? '24:00' : x.to })).filter((x) => /^\d{2}:\d{2}$/.test(x.from) && /^\d{2}:\d{2}$/.test(x.to) && x.from < x.to).sort((a, b) => a.from.localeCompare(b.from))) {
    const last = own[own.length - 1];
    if (last && t.from <= last.to) last.to = t.to > last.to ? t.to : last.to;
    else own.push(t);
  }
  const rest = spansOf(week).filter((s) => s.day !== day);
  return spansOf([...rest, ...own.slice(0, SPANS_A_DAY).map((t) => ({ day, ...t }))].map(line)).map(line);
}
const line = (s: Span): string => `${s.day} ${s.from}-${s.to}`;

export const daysIn = (week: readonly string[] | undefined): Weekday[] => WEEKDAYS.filter((d) => spansOf(week).some((s) => s.day === d));
export const hoursIn = (week: readonly string[] | undefined): number => Math.round((spansOf(week).reduce((sum, s) => sum + minutesOf(s.to) - minutesOf(s.from), 0) / 60) * 10) / 10;

const NAMES = {
  zh: ['周一', '周二', '周三', '周四', '周五', '周六', '周日'],
  en: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
} as const;
export const dayName = (day: Weekday, language: 'zh' | 'en'): string => NAMES[language][WEEKDAYS.indexOf(day)]!;

const clock = (time: string, language: 'zh' | 'en'): string => {
  if (language === 'zh') return time;
  const [h, m] = [Number(time.slice(0, 2)), time.slice(3)];
  if (h === 24) return 'midnight';
  return `${h % 12 === 0 ? 12 : h % 12}${m === '00' ? '' : `:${m}`} ${h < 12 ? 'am' : 'pm'}`;
};
const whole = (s: Span): boolean => s.from === '00:00' && (s.to === '24:00' || s.to === '23:59');
const said = (s: Span, language: 'zh' | 'en'): string => (whole(s) ? (language === 'zh' ? '全天' : 'any time') : `${clock(s.from, language)}${language === 'zh' ? '–' : ' to '}${clock(s.to, language)}`);

/** 09:00–17:00, or 全天; empty where the week says nothing about that day. */
export const dayText = (week: readonly string[] | undefined, day: Weekday, language: 'zh' | 'en'): string =>
  spansOf(week)
    .filter((s) => s.day === day)
    .map((s) => said(s, language))
    .join(language === 'zh' ? '、' : ', ');

/** "Monday to Friday: 9 am to 5 pm; Saturday: any time": days in a row with the same times are said once. */
export function weekText(week: readonly string[] | undefined, language: 'zh' | 'en'): string {
  const runs: { from: Weekday; to: Weekday; text: string }[] = [];
  for (const day of daysIn(week)) {
    const text = dayText(week, day, language);
    const open = runs[runs.length - 1];
    if (open && open.text === text && WEEKDAYS.indexOf(open.to) === WEEKDAYS.indexOf(day) - 1) open.to = day;
    else runs.push({ from: day, to: day, text });
  }
  return runs
    .map((r) => {
      const days = r.from === r.to ? dayName(r.from, language) : `${dayName(r.from, language)}${language === 'zh' ? '至' : ' to '}${dayName(r.to, language)}`;
      return language === 'zh' ? `${days} ${r.text}` : `${days}: ${r.text}`;
    })
    .join(language === 'zh' ? '；' : '; ');
}

const EN = '(mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?|sun)(?:day)?s?';
const ZH = '(?:周|星期|礼拜)([一二三四五六日天])';
const dayOf = (word: string): Weekday => (/^[一二三四五六日天]$/.test(word) ? WEEKDAYS['一二三四五六日'.indexOf(word === '天' ? '日' : word)]! : (word.toLowerCase().slice(0, 3) as Weekday));

const FREE = new RegExp(`^(?:are you (?:available|able|free)(?: to work)?|can you work)(?: on)? ${EN}\\s*\\?*$|^(?:您|你)?${ZH}(?:是否|能否|可否)(?:可以?|能)?(?:上班|工作|到岗|排班)\\s*[?？]*$|^(?:您|你)?(?:是否|能否|可否)(?:可以?|能)?(?:在)?${ZH}(?:上班|工作|到岗|排班)\\s*[?？]*$`, 'i');
const TIMES = new RegExp(`^${EN}(?: availability| available(?: hours| times?)?| hours| times?)\\s*:?$|^(?:availability|available hours|hours available)(?: on|:| -)? ${EN}$|^${ZH}(?:可?(?:上班|工作|排班|到岗)的?时间段?|可用时间段?|空闲时间段?|时间段)$`, 'i');
const EDGE = new RegExp(`^${EN}(?: available)?(?: -|:)? (?:(from|start(?:s|ing)?(?: time)?)|(to|until|till|finish(?:es)?(?: time)?|end(?:s|ing)?(?: time)?))$|^${ZH}(?:可?(?:上班|工作))?(?:(开始时间|从)|(结束时间|至|到))$`, 'i');

/** "Monday availability", "Tuesday from", 周三结束时间, "Are you available on Saturdays?": which day, and what about it. */
export function dayAsked(label: string): { day: Weekday; part: 'free' | 'times' | 'from' | 'to' } | null {
  const text = label.trim();
  const free = FREE.exec(text);
  if (free) return { day: dayOf((free[1] ?? free[2] ?? free[3])!), part: 'free' };
  const times = TIMES.exec(text);
  if (times) return { day: dayOf((times[1] ?? times[2] ?? times[3])!), part: 'times' };
  const edge = EDGE.exec(text);
  if (edge) return { day: dayOf((edge[1] ?? edge[4])!), part: edge[2] || edge[5] ? 'from' : 'to' };
  return null;
}

const ONE_DAY = new RegExp(`\\b${EN}\\b|${ZH}`, 'gi');
/** The days a sentence names, with the ones between "Thursday to Sunday" and 周四至周日. */
export function daysNamed(text: string): Weekday[] {
  const found = [...text.matchAll(ONE_DAY)].map((m) => ({ day: dayOf((m[1] ?? m[2])!), at: m.index, end: m.index + m[0].length }));
  const out = new Set<Weekday>(found.map((f) => f.day));
  found.forEach((f, i) => {
    const next = found[i + 1];
    if (!next || !/^\s*(?:to|through|until|[-–—~～至到])\s*$/i.test(text.slice(f.end, next.at))) return;
    for (let k = WEEKDAYS.indexOf(f.day); WEEKDAYS[k % 7] !== next.day; k++) out.add(WEEKDAYS[k % 7]!);
  });
  return WEEKDAYS.filter((d) => out.has(d));
}

/** What the week says to that; null where the week is empty, or one time cannot say it. */
export function answerDay(week: readonly string[] | undefined, asked: { day: Weekday; part: 'free' | 'times' | 'from' | 'to' }, language: 'zh' | 'en'): string | boolean | null {
  const all = spansOf(week);
  if (all.length === 0) return null;
  const own = all.filter((s) => s.day === asked.day);
  if (asked.part === 'free') return own.length > 0;
  if (own.length === 0) return asked.part === 'times' ? (language === 'zh' ? '不可以' : 'Not available') : null;
  if (asked.part === 'times') return dayText(week, asked.day, language);
  // Two spells in one day do not fit one start and one end.
  if (own.length > 1) return null;
  return asked.part === 'from' ? own[0]!.from : own[0]!.to === '24:00' ? '23:59' : own[0]!.to;
}
