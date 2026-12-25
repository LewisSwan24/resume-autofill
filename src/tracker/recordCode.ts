// One application as a short text another device of the same person can read: from a QR code, or sent as a message. It says
// where the job is, how far it is and what is on the calendar. Letters, offers, contacts and copies of answers stay behind.
// What comes in is someone's text until the schema has seen it. Pure.
import { mergeDuplicate } from './join';
import { ApplicationRecordSchema, EVENTS_MAX, EVENT_KINDS, TAGS_MAX, TASKS_MAX, type ApplicationRecord } from './schema';

const MARK = 'RAF1:';
/** A code with more than this is too fine for a phone to read off a screen. */
export const QR_MAX_BYTES = 850;
const TEXT_MAX = 20_000;

/** What a code had no room for. */
export type LeftOut = 'notes' | 'past' | 'tasks' | 'places';

type Packed = Record<string, unknown>;

function packed(r: ApplicationRecord, leave: ReadonlySet<LeftOut>): Packed {
  const events = (r.events ?? []).filter((e) => !leave.has('past') || !e.done);
  const tasks = leave.has('tasks') ? [] : (r.tasks ?? []);
  return {
    u: r.url,
    ...(r.company && !r.companyGuessed ? { c: r.company } : {}),
    ...(r.position ? { p: r.position } : {}),
    s: r.status,
    ...(r.outcome ? { o: r.outcome } : {}),
    ...(r.deadline ? { d: [r.deadline.date, ...(r.deadline.time ? [r.deadline.time] : [])] } : {}),
    ...(events.length > 0 ? { e: events.map((e) => [e.kind, e.date, e.time ?? '', e.minutes ?? 0, e.title, leave.has('places') ? '' : e.place, e.done ? 1 : 0]) } : {}),
    ...(tasks.length > 0 ? { k: tasks.map((x) => [x.text, x.done ? 1 : 0, x.due ?? '']) } : {}),
    ...(r.tags?.length ? { g: r.tags } : {}),
    ...(r.via && (r.via.source || r.via.code || r.via.name) ? { v: [r.via.source, r.via.code, r.via.name] } : {}),
    ...(r.star ? { x: 1 } : {}),
    ...(r.notes && !leave.has('notes') ? { n: r.notes } : {}),
  };
}

const bytesOf = (text: string): number => new TextEncoder().encode(text).length;
const written = (r: ApplicationRecord, leave: ReadonlySet<LeftOut>): string => MARK + JSON.stringify(packed(r, leave));

/** The text for a QR code. What does not fit is left out, the least needed first; null when even the link does not fit. */
export function recordForQr(r: ApplicationRecord, withNotes: boolean): { text: string; left: LeftOut[] } | null {
  const leave = new Set<LeftOut>(withNotes ? [] : ['notes']);
  const holds: Record<LeftOut, boolean> = {
    notes: r.notes !== '',
    past: (r.events ?? []).some((e) => e.done),
    tasks: (r.tasks ?? []).length > 0,
    places: (r.events ?? []).some((e) => e.place !== ''),
  };
  const left: LeftOut[] = [];
  for (const next of [null, 'notes', 'past', 'tasks', 'places'] as const) {
    if (next) {
      if (leave.has(next) || !holds[next]) continue;
      leave.add(next);
      left.push(next);
    }
    const text = written(r, leave);
    if (bytesOf(text) <= QR_MAX_BYTES) return { text, left };
  }
  return null;
}

/** The whole of it, to send as a message, with a first line a person can read. */
export const recordAsText = (r: ApplicationRecord, withNotes: boolean, title: string): string => `${title}\n${written(r, new Set<LeftOut>(withNotes ? [] : ['notes']))}`;

export const hasRecordCode = (text: string): boolean => text.includes(`${MARK}{`);

const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.slice(0, max) : '');
const list = (v: unknown, max: number): unknown[][] => (Array.isArray(v) ? v.filter((x): x is unknown[] => Array.isArray(x)).slice(0, max) : []);

/** The object that starts at the mark, whatever stands after it. */
function objectAt(text: string): unknown {
  const from = text.indexOf(`${MARK}{`);
  if (from < 0) return null;
  const body = text.slice(from + MARK.length, from + MARK.length + TEXT_MAX);
  for (let end = body.lastIndexOf('}'); end > 0; end = body.lastIndexOf('}', end - 1)) {
    try {
      return JSON.parse(body.slice(0, end + 1));
    } catch {
      // Something else in the message ends in a bracket too.
    }
  }
  return null;
}

/** The record a text holds, as a new one of this device. Null when the text was cut or changed on the way. */
export function readRecordCode(text: string, now: number, newId: () => string, guess: (url: string) => string): ApplicationRecord | null {
  const raw = objectAt(text);
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const p = raw as Packed;
  let host: string;
  try {
    host = new URL(str(p.u, 2048)).host;
  } catch {
    return null;
  }
  const company = str(p.c, 80);
  const d = Array.isArray(p.d) ? p.d : [];
  const v = Array.isArray(p.v) ? p.v : [];
  const events = list(p.e, EVENTS_MAX).flatMap(([kind, date, time, minutes, title, place, done]) =>
    EVENT_KINDS.includes(kind as (typeof EVENT_KINDS)[number])
      ? [{ id: newId(), kind, date, ...(time ? { time, ...(typeof minutes === 'number' && minutes > 0 ? { minutes } : {}) } : {}), title: str(title, 80), place: str(place, 500), done: done === 1 }]
      : [],
  );
  const tasks = list(p.k, TASKS_MAX).flatMap(([what, done, due]) => (str(what, 120) ? [{ id: newId(), text: str(what, 120), done: done === 1, ...(due ? { due } : {}) }] : []));
  const tags = Array.isArray(p.g) ? p.g.map((g) => str(g, 20).trim()).filter(Boolean).slice(0, TAGS_MAX) : [];
  const parsed = ApplicationRecordSchema.safeParse({
    id: newId(),
    url: p.u,
    host,
    company: company || guess(str(p.u, 2048)).slice(0, 80),
    companyGuessed: company === '',
    position: str(p.p, 80),
    status: p.s,
    ...(p.o ? { outcome: p.o } : {}),
    ...(d[0] ? { deadline: { date: d[0], ...(d[1] ? { time: d[1] } : {}) } } : {}),
    statusAt: now,
    createdAt: now,
    openedAt: now,
    updatedAt: now,
    notes: str(p.n, 1000),
    ...(events.length > 0 ? { events } : {}),
    ...(tasks.length > 0 ? { tasks } : {}),
    ...(tags.length > 0 ? { tags } : {}),
    ...(v.some(Boolean) ? { via: { source: str(v[0], 40), code: str(v[1], 40), name: str(v[2], 40) } } : {}),
    ...(p.x === 1 ? { star: true } : {}),
  });
  return parsed.success ? parsed.data : null;
}

/** Put on the record of the same page. A date or a thing to do that is already there does not come in twice. */
export function withShared(mine: ApplicationRecord, got: ApplicationRecord, now: number): ApplicationRecord {
  const events = (got.events ?? []).filter((e) => !(mine.events ?? []).some((m) => m.kind === e.kind && m.date === e.date && (m.time ?? '') === (e.time ?? '')));
  const tasks = (got.tasks ?? []).filter((x) => !(mine.tasks ?? []).some((m) => m.text === x.text));
  const { events: _events, tasks: _tasks, ...rest } = got;
  const known = mine.notes.includes(got.notes.trim()) ? { ...rest, notes: '' } : rest;
  const both = mergeDuplicate(mine, { ...known, ...(events.length > 0 ? { events } : {}), ...(tasks.length > 0 ? { tasks } : {}) }, now);
  return mine.companyGuessed && !got.companyGuessed ? { ...both, company: got.company, companyGuessed: false } : both;
}
