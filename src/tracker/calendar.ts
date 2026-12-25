// The applications' dates as a calendar file (.ics, RFC 5545), for any calendar app. Times are written without a zone,
// so 14:00 stays 14:00 wherever the file is opened. Ids stay the same from one export to the next: importing again
// moves an entry instead of adding a second one.
import type { ApplicationEvent, ApplicationRecord, EventKind } from './schema';

export type CalendarLanguage = 'zh' | 'en';

const WORDS: Record<CalendarLanguage, Record<'deadline' | EventKind | 'calendar' | 'position' | 'link' | 'place' | 'notes', string>> = {
  zh: { deadline: '投递截止', test: '笔试 / 测评', interview: '面试', offer: '回复 Offer', other: '安排', calendar: '求职安排', position: '岗位', link: '投递页面', place: '地点或链接', notes: '备注' },
  en: { deadline: 'Application due', test: 'Test', interview: 'Interview', offer: 'Reply to offer', other: 'To do', calendar: 'Job applications', position: 'Position', link: 'Application page', place: 'Place or link', notes: 'Notes' },
};

const encoder = new TextEncoder();

/** A line holds at most 75 bytes; the rest goes on, after a space. Never cuts a character in two. */
function fold(line: string): string {
  if (encoder.encode(line).length <= 75) return line;
  const out: string[] = [];
  let current = '';
  let bytes = 0;
  for (const ch of line) {
    const size = encoder.encode(ch).length;
    if (bytes + size > (out.length === 0 ? 75 : 74)) {
      out.push(current);
      current = '';
      bytes = 0;
    }
    current += ch;
    bytes += size;
  }
  out.push(current);
  return out.join('\r\n ');
}

const escapeText = (text: string): string =>
  text.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n|\r|\n/g, '\\n');

const compact = (date: string): string => date.replace(/-/g, '');
const stampUtc = (epoch: number): string => new Date(epoch).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const nextDay = (date: string): string => {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
};

interface Entry {
  uid: string;
  date: string;
  time?: string;
  minutes: number;
  summary: string;
  description: string;
  place: string;
  url: string;
  changed: number;
  /** Minutes before the start; for a whole day, before its midnight. */
  alarms: number[];
}

function entryLines(e: Entry, now: number): string[] {
  const lines = [
    'BEGIN:VEVENT',
    `UID:${e.uid}@resume-autofill`,
    `DTSTAMP:${stampUtc(now)}`,
    `LAST-MODIFIED:${stampUtc(e.changed)}`,
    `SEQUENCE:${Math.floor(e.changed / 1000) % 2_000_000_000}`,
  ];
  if (e.time) {
    lines.push(`DTSTART:${compact(e.date)}T${e.time.replace(':', '')}00`, `DURATION:PT${e.minutes}M`);
  } else {
    lines.push(`DTSTART;VALUE=DATE:${compact(e.date)}`, `DTEND;VALUE=DATE:${compact(nextDay(e.date))}`, 'TRANSP:TRANSPARENT');
  }
  lines.push(`SUMMARY:${escapeText(e.summary)}`);
  if (e.description) lines.push(`DESCRIPTION:${escapeText(e.description)}`);
  if (e.place) lines.push(`LOCATION:${escapeText(e.place)}`);
  if (e.url) lines.push(`URL:${e.url}`);
  for (const minutes of e.alarms) {
    lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escapeText(e.summary)}`, `TRIGGER:${minutes < 0 ? '' : '-'}PT${Math.abs(minutes)}M`, 'END:VALARM');
  }
  lines.push('END:VEVENT');
  return lines;
}

export interface CalendarOptions {
  language: CalendarLanguage;
  now?: number;
  /** Leave out what was over before this day (YYYY-MM-DD). */
  from?: string;
}

function entriesOf(r: ApplicationRecord, language: CalendarLanguage): Entry[] {
  const w = WORDS[language];
  const name = r.company || r.host;
  const titled = (what: string) => (r.position ? `${name} · ${r.position} · ${what}` : `${name} · ${what}`);
  const about = (e?: ApplicationEvent) =>
    [
      r.position ? `${w.position}: ${r.position}` : '',
      `${w.link}: ${r.url}`,
      e?.place ? `${w.place}: ${e.place}` : '',
      e?.notes ? `${w.notes}: ${e.notes}` : '',
    ].filter(Boolean).join('\n');
  const out: Entry[] = [];
  if (r.deadline && (r.status === 'wish' || r.status === 'filling')) {
    out.push({
      uid: `${r.id}-deadline`,
      date: r.deadline.date,
      ...(r.deadline.time ? { time: r.deadline.time } : {}),
      minutes: 15,
      summary: titled(w.deadline),
      description: about(),
      place: '',
      url: r.url,
      changed: r.updatedAt,
      // The evening before: 24 hours ahead of the hour, or 15:00 the day before a whole day.
      alarms: r.deadline.time ? [1440, 120] : [540],
    });
  }
  for (const e of r.events ?? []) {
    out.push({
      uid: `${r.id}-${e.id}`,
      date: e.date,
      ...(e.time ? { time: e.time } : {}),
      minutes: e.minutes ?? 60,
      summary: titled(e.title || w[e.kind]),
      description: about(e),
      place: e.place,
      url: /^https?:\/\/\S+$/i.test(e.place) ? e.place : r.url,
      changed: r.updatedAt,
      alarms: e.time ? [1440, 60] : [540],
    });
  }
  return out;
}

export function countCalendarEntries(records: readonly ApplicationRecord[], from?: string): number {
  return records.flatMap((r) => entriesOf(r, 'en')).filter((e) => !from || e.date >= from).length;
}

export function buildCalendar(records: readonly ApplicationRecord[], options: CalendarOptions): string {
  const entries = records
    .flatMap((r) => entriesOf(r, options.language))
    .filter((e) => !options.from || e.date >= options.from)
    .sort((a, b) => `${a.date}${a.time ?? ''}`.localeCompare(`${b.date}${b.time ?? ''}`));
  return fileOf(entries, options);
}

/** Whole days that belong to no application, such as the day a visa runs out: said two months, a month and a week ahead. */
export function buildDays(days: readonly { uid: string; date: string; summary: string; description: string }[], options: CalendarOptions): string {
  const now = options.now ?? Date.now();
  return fileOf(
    days.map((d) => ({ ...d, minutes: 0, place: '', url: '', changed: now, alarms: [60, 30, 7].map((n) => n * 1440 - 540) })),
    { ...options, now },
  );
}

function fileOf(entries: readonly Entry[], options: CalendarOptions): string {
  const now = options.now ?? Date.now();
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Resume Autofill//Applications//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeText(WORDS[options.language].calendar)}`,
    ...entries.flatMap((e) => entryLines(e, now)),
    'END:VCALENDAR',
    '',
  ].map(fold).join('\r\n');
}
