// Times the applicant can offer for an interview: working hours of the next days without what the application list
// already holds, said on the interviewer's clock when that is another one. Pure.
import { clashesWith, shiftDate } from './events';
import type { ApplicationRecord } from './schema';
import { zoneName } from './zones';

export interface FreeRange {
  /** This device's clock. */
  date: string;
  from: string;
  to: string;
}

export interface FreeOptions {
  /** 'YYYY-MM-DDTHH:MM' now. */
  wall: string;
  /** How many days to look at, from tomorrow. */
  days: number;
  dayStart: string;
  dayEnd: string;
  /** The shortest stretch worth offering. */
  minutes: number;
  weekends: boolean;
}

const pad = (n: number) => String(n).padStart(2, '0');
const minutesOf = (time: string): number => {
  const [h, m] = time.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};
const timeOf = (minutes: number): string => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
const weekday = (date: string): number => new Date(`${date}T12:00:00Z`).getUTCDay();
/** Half an hour on either side of another interview, to come down from one and get ready for the next. */
const REST = 30;
const STEP = 30;

export function freeRanges(records: readonly ApplicationRecord[], o: FreeOptions): FreeRange[] {
  const start = minutesOf(o.dayStart);
  const end = minutesOf(o.dayEnd);
  if (!(end - start >= o.minutes)) return [];
  const out: FreeRange[] = [];
  const today = o.wall.slice(0, 10);
  for (let i = 1; i <= o.days; i += 1) {
    const date = shiftDate(today, i);
    if (!o.weekends && (weekday(date) === 0 || weekday(date) === 6)) continue;
    let from: number | null = null;
    const close = (at: number) => {
      if (from !== null && at - from >= o.minutes) out.push({ date, from: timeOf(from), to: timeOf(at) });
      from = null;
    };
    for (let at = start; at + STEP <= end; at += STEP) {
      const before = Math.max(0, at - REST);
      const busy = clashesWith(records, { id: '', date, time: timeOf(before), minutes: Math.min(1439, at + STEP + REST) - before }).length > 0;
      if (busy) close(at);
      else from ??= at;
    }
    close(start + Math.floor((end - start) / STEP) * STEP);
  }
  return out;
}

/** That day holds something with no hour yet, which the free stretches cannot leave out. */
export const hasUntimed = (records: readonly ApplicationRecord[], date: string): boolean =>
  records.some((r) => r.status !== 'closed' && (r.events ?? []).some((e) => e.date === date && !e.done && !e.time));

const DAYS_ZH = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
const dayText = (date: string, language: 'zh' | 'en'): string => {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  if (language === 'zh') return `${m}月${d}日（${DAYS_ZH[weekday(date)]}）`;
  return new Intl.DateTimeFormat('en-AU', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(Date.UTC(y, m - 1, d));
};

/** The same moment on the clock of `zone`. */
function inZone(date: string, time: string, zone: string): { date: string; time: string } | null {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const [h, mi] = time.split(':').map(Number) as [number, number];
  const at = new Date(y, m - 1, d, h, mi);
  try {
    const part = Object.fromEntries(
      new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(at).map((p) => [p.type, p.value]),
    );
    return { date: `${part.year}-${part.month}-${part.day}`, time: `${part.hour}:${part.minute}` };
  } catch {
    return null;
  }
}

/** One stretch as it stands in a letter. With a zone, on that place's clock and with its name. */
export function rangeText(r: FreeRange, language: 'zh' | 'en', zone = ''): string {
  const there = zone ? { from: inZone(r.date, r.from, zone), to: inZone(r.date, r.to, zone) } : null;
  if (!there?.from || !there.to) return `${dayText(r.date, language)} ${r.from}–${r.to}`;
  const { from, to } = there;
  const name = zoneName(zone, language) || zone;
  const until = from.date === to.date ? to.time : `${dayText(to.date, language)} ${to.time}`;
  return `${dayText(from.date, language)} ${from.time}–${until}${language === 'zh' ? `（${name}时间）` : ` (${name} time)`}`;
}

const BLANKS = /【时间一】、【时间二】、【时间三】|\[time one\], \[time two\], \[time three\]/;

/** Into the letter's blanks; a letter without them gets the times as a paragraph before its last line. */
export function withTimes(body: string, times: readonly string[], language: 'zh' | 'en'): string {
  if (times.length === 0) return body;
  const list = `\n${times.map((x) => `- ${x}`).join('\n')}\n`;
  if (BLANKS.test(body)) {
    // The sentence goes on after the list: 如果方便 …, "Would one of them suit you?"
    return body.replace(BLANKS, list).replace(/\n[。.]\s*/, '\n');
  }
  const parts = body.split('\n\n');
  const lead = language === 'zh' ? '以下时间我都可以：' : 'I am free at any of these times:';
  parts.splice(Math.max(1, parts.length - 1), 0, `${lead}${list}`.trimEnd());
  return parts.join('\n\n');
}
