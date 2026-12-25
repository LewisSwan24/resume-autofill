// A date a resume holds as YYYY-MM, or as YYYY-MM-DD when the day is known.

const monthOf = (value: string): string => value.slice(0, 7);
const dayOf = (value: string): string => value.slice(8, 10);

/** The days of a month, "01" to its last. None without a month. */
export function daysOf(value: string): string[] {
  const m = /^(\d{4})-(\d{2})/.exec(value);
  if (!m) return [];
  const last = new Date(Date.UTC(Number(m[1]), Number(m[2]), 0)).getUTCDate();
  return Array.from({ length: last }, (_, i) => String(i + 1).padStart(2, '0'));
}

/** `value` in another month. Its day goes along, unless that month has no such day. */
export function withMonth(value: string, month: string): string {
  const day = dayOf(value);
  return month && day && daysOf(month).includes(day) ? `${month}-${day}` : month;
}

/** `value` with another day, or with none. */
export const withDay = (value: string, day: string): string => (monthOf(value) && day ? `${monthOf(value)}-${day}` : monthOf(value));

/** `month` says no more than `value` does: 2026-12 beside 2026-12-09. */
export const isMonthOf = (month: unknown, value: unknown): boolean =>
  typeof month === 'string' && typeof value === 'string' && month.length === 7 && value.length === 10 && monthOf(value) === month;

/** The end of a span as it is written out: to the month when the start is, so 2024.09-2026.12 carries no lone day. */
export const endLike = (start: string, end: string): string => (/^\d{4}-\d{2}$/.test(start) && /^\d{4}-\d{2}-\d{2}$/.test(end) ? monthOf(end) : end);
