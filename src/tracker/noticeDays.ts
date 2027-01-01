// From the day a new job starts back to the day notice has to be given, and forward from today to the first day free. Pure.
import { shiftDate } from './events';

export type NoticeUnit = 'day' | 'week' | 'month';
export interface Notice {
  n: number;
  unit: NoticeUnit;
}

const NUMBERS: Record<string, number> = { 一: 1, 两: 2, 二: 2, 三: 3, 四: 4, 六: 6, one: 1, two: 2, three: 3, four: 4, six: 6 };

/** "4 weeks", 30天, 一个月; null for what names no length, or two. */
export function readNotice(raw: string): Notice | null {
  const text = raw.normalize('NFKC').trim().toLowerCase();
  if (/^(?:0|无需|随时|none|immediate(?:ly)?|no notice)/.test(text)) return { n: 0, unit: 'day' };
  if (/^(?:立即|马上|即刻)/.test(text)) return { n: 0, unit: 'day' };
  if (/^(?:提前\s*)?半个?月(?:左右|内)?$/.test(text)) return { n: 15, unit: 'day' };
  const m = /^(?:提前\s*)?(\d{1,3}|[一两二三四六]|one|two|three|four|six)\s*(天|日|周|星期|个?月|days?|weeks?|months?)(?:['’]?\s*(?:written )?notice|\s*(?:左右|内))?$/.exec(text);
  if (!m) return null;
  const unit: NoticeUnit = /天|日|day/.test(m[2]!) ? 'day' : /周|星期|week/.test(m[2]!) ? 'week' : 'month';
  return { n: NUMBERS[m[1]!] ?? Number(m[1]), unit };
}

/** The same day some months on or back; the last day of a month that is too short for it. */
function shiftMonths(date: string, by: number): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const last = new Date(Date.UTC(y, m - 1 + by + 1, 0));
  return new Date(Date.UTC(last.getUTCFullYear(), last.getUTCMonth(), Math.min(d, last.getUTCDate()))).toISOString().slice(0, 10);
}

const shift = (date: string, { n, unit }: Notice, sign: 1 | -1): string => (unit === 'month' ? shiftMonths(date, sign * n) : shiftDate(date, sign * n * (unit === 'week' ? 7 : 1)));

export interface NoticeDays {
  /** The last day to hand notice in, when the last day at work is the day before the new job. */
  handIn: string;
  /** Notice handed in today: the last day at work, and the first day a new job can begin. */
  lastDay: string;
  free: string;
  /** Days from today to `handIn`; below zero it is too late for that start. */
  left: number;
}

/** `rest`: days wanted free between the two jobs. */
export function noticeDays(start: string, notice: Notice, today: string, rest = 0): NoticeDays | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) return null;
  const lastAtWork = shiftDate(start, -1 - rest);
  const handIn = shift(lastAtWork, notice, -1);
  const lastDay = shift(today, notice, 1);
  return { handIn, lastDay, free: shiftDate(lastDay, 1 + rest), left: Math.round((Date.parse(`${handIn}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000) };
}
