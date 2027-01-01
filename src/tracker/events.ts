// What is coming up across the applications: deadlines, tests, interviews and offers to answer. Shared by the extension
// and the phone app. Dates are local wall-clock strings, so nothing here needs a time zone: '2026-11-20T18:00' sorts as text.
import {
  EVENTS_MAX,
  type ApplicationEvent,
  type ApplicationRecord,
  type ApplicationStatus,
  type EventKind,
} from './schema';

export type AgendaKind = 'deadline' | 'task' | EventKind;

export interface AgendaItem {
  key: string;
  recordId: string;
  /** Absent for a deadline. */
  eventId?: string;
  kind: AgendaKind;
  date: string;
  time?: string;
  title: string;
  place: string;
  /** Company, or the site when there is none. */
  name: string;
  position: string;
  /** Calendar days from today; negative once past. */
  days: number;
  /** Over, and nobody has said how it went. */
  past: boolean;
}

/** How long a finished test or interview keeps asking how it went. */
export const ASK_AFTER_DAYS = 14;

const DAY_MS = 86_400_000;
const pad = (n: number) => String(n).padStart(2, '0');

/** This computer's wall clock as 'YYYY-MM-DDTHH:MM'. */
export function wallClock(now: number = Date.now()): string {
  const d = new Date(now);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const dayNumber = (date: string): number => {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, d) / DAY_MS;
};
export const daysApart = (from: string, to: string): number => Math.round(dayNumber(to) - dayNumber(from));

export function shiftDate(date: string, days: number): string {
  const d = new Date((dayNumber(date) + days) * DAY_MS);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

const stillOpen = (status: ApplicationStatus): boolean => status === 'wish' || status === 'filling';

/** What to say of one application in a line: what comes next, and only then what is over and unanswered. */
export const nextOf = (record: ApplicationRecord, wall?: string): AgendaItem | undefined => {
  const items = agendaOf([record], wall);
  return items.find((i) => !i.past) ?? items[0];
};

/** When an event is over: an hour after it starts unless it says how long, or the end of its day. */
function endOf(e: Pick<ApplicationEvent, 'date' | 'time' | 'minutes'>): string {
  if (!e.time) return `${e.date}T23:59`;
  const [h, m] = e.time.split(':').map(Number) as [number, number];
  const total = h * 60 + m + (e.minutes ?? 60);
  const day = total >= 1440 ? shiftDate(e.date, Math.floor(total / 1440)) : e.date;
  return `${day}T${pad(Math.floor((total % 1440) / 60))}:${pad(total % 60)}`;
}

/** Everything ahead, soonest first, after what is over but still unanswered. */
export function agendaOf(records: readonly ApplicationRecord[], wall: string = wallClock(), horizonDays = 60): AgendaItem[] {
  const today = wall.slice(0, 10);
  const items: AgendaItem[] = [];
  for (const r of records) {
    const who = { recordId: r.id, name: r.company || r.host, position: r.position };
    if (r.deadline && stillOpen(r.status)) {
      const days = daysApart(today, r.deadline.date);
      const over = `${r.deadline.date}T${r.deadline.time ?? '23:59'}` < wall;
      // A deadline gone by is only worth a line for a few days: the form is closed.
      if (days <= horizonDays && (!over || days >= -3)) {
        items.push({ ...who, key: `${r.id}:deadline`, kind: 'deadline', date: r.deadline.date, ...(r.deadline.time ? { time: r.deadline.time } : {}), title: '', place: '', days, past: over });
      }
    }
    if (r.status === 'closed') continue;
    for (const task of r.tasks ?? []) {
      if (task.done || !task.due) continue;
      const days = daysApart(today, task.due);
      // Late is still to do: it is never "past", which would ask how it went.
      if (days <= horizonDays) items.push({ ...who, key: `${r.id}:t:${task.id}`, kind: 'task', date: task.due, title: task.text, place: '', days, past: false });
    }
    for (const e of r.events ?? []) {
      if (e.done) continue;
      const days = daysApart(today, e.date);
      const past = endOf(e) < wall;
      if (days > horizonDays || days < -ASK_AFTER_DAYS) continue;
      items.push({ ...who, key: `${r.id}:${e.id}`, eventId: e.id, kind: e.kind, date: e.date, ...(e.time ? { time: e.time } : {}), title: e.title, place: e.place, days, past });
    }
  }
  const when = (i: AgendaItem) => `${i.date}T${i.time ?? '23:59'}`;
  return items.sort((a, b) => Number(b.past) - Number(a.past) || when(a).localeCompare(when(b)) || a.name.localeCompare(b.name));
}

/** Two things at the same hour: an interview laid over another. */
export function clashesWith(records: readonly ApplicationRecord[], event: Pick<ApplicationEvent, 'id' | 'date' | 'time' | 'minutes'>): { record: ApplicationRecord; event: ApplicationEvent }[] {
  if (!event.time) return [];
  const start = `${event.date}T${event.time}`;
  const end = endOf(event);
  const out: { record: ApplicationRecord; event: ApplicationEvent }[] = [];
  for (const record of records) {
    if (record.status === 'closed') continue;
    for (const other of record.events ?? []) {
      if (other.id === event.id || other.done || !other.time) continue;
      if (`${other.date}T${other.time}` < end && start < endOf(other)) out.push({ record, event: other });
    }
  }
  return out;
}

const byTime = (a: ApplicationEvent, b: ApplicationEvent) =>
  `${a.date}T${a.time ?? '23:59'}`.localeCompare(`${b.date}T${b.time ?? '23:59'}`);

export const sortedEvents = (r: ApplicationRecord): ApplicationEvent[] => [...(r.events ?? [])].sort(byTime);

/** Add it, or replace the one with its id. */
export function withEvent(events: readonly ApplicationEvent[] | undefined, event: ApplicationEvent): ApplicationEvent[] {
  return [...(events ?? []).filter((e) => e.id !== event.id), event].sort(byTime).slice(-EVENTS_MAX);
}

export const withoutEvent = (events: readonly ApplicationEvent[] | undefined, id: string): ApplicationEvent[] =>
  (events ?? []).filter((e) => e.id !== id);

/** Where an application stands once this is on its calendar. Never moves it back. */
export function statusWith(status: ApplicationStatus, kind: EventKind): ApplicationStatus {
  if (status === 'closed' || status === 'interview') return status;
  return kind === 'interview' || kind === 'offer' ? 'interview' : 'submitted';
}

/** Both sides' events by id, the newer side's word on each. An event put in on one device survives an edit on the other. */
export function mergeEvents(newer: readonly ApplicationEvent[] | undefined, older: readonly ApplicationEvent[] | undefined): ApplicationEvent[] | undefined {
  if (!newer?.length) return older?.length ? [...older] : newer ? [] : undefined;
  if (!older?.length) return [...newer];
  const ids = new Set(newer.map((e) => e.id));
  return [...newer, ...older.filter((e) => !ids.has(e.id))].sort(byTime).slice(-EVENTS_MAX);
}
