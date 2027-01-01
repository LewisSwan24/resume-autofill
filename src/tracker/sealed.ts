// What an application record holds that is the applicant's own writing: the cover letter, the answers sent, where a form was left, notes, what an offer pays, other people's contacts, and
// what an interview asked and how they answered. With the vault on these parts are kept apart, encrypted under its key; the rest of the
// record stays readable, because the reminders and the list of sites need it while the vault is locked.
import type { ApplicationEvent, ApplicationRecord } from './schema';

export const TRACKER_PRIVATE_KEY = 'extensionTrackerPrivate';

type EventPart = Partial<Pick<ApplicationEvent, 'notes' | 'asked'>>;
export interface PrivatePart {
  letter?: ApplicationRecord['letter'];
  offer?: ApplicationRecord['offer'];
  people?: ApplicationRecord['people'];
  practice?: ApplicationRecord['practice'];
  sent?: ApplicationRecord['sent'];
  paused?: ApplicationRecord['paused'];
  via?: ApplicationRecord['via'];
  ending?: ApplicationRecord['ending'];
  notes?: string;
  events?: Record<string, EventPart>;
}
export type PrivateParts = Record<string, PrivatePart>;

/** The record without its private parts, and those parts; null when it has none. */
export function splitRecord(record: ApplicationRecord): { open: ApplicationRecord; own: PrivatePart | null } {
  const { letter, offer, people, practice, sent, paused, via, ending, ...open } = record;
  const events: Record<string, EventPart> = {};
  const openEvents = record.events?.map((e) => {
    const { asked, ...rest } = e;
    const part: EventPart = { ...(e.notes ? { notes: e.notes } : {}), ...(asked?.length ? { asked } : {}) };
    if (Object.keys(part).length > 0) events[e.id] = part;
    return { ...rest, notes: '' };
  });
  const own: PrivatePart = { ...(letter ? { letter } : {}), ...(offer ? { offer } : {}), ...(people ? { people } : {}), ...(practice?.length ? { practice } : {}), ...(sent ? { sent } : {}), ...(paused ? { paused } : {}), ...(via ? { via } : {}), ...(ending ? { ending } : {}), ...(record.notes ? { notes: record.notes } : {}), ...(Object.keys(events).length > 0 ? { events } : {}) };
  return { open: { ...open, notes: '', ...(openEvents ? { events: openEvents } : {}) }, own: Object.keys(own).length > 0 ? own : null };
}

export function joinRecord(open: ApplicationRecord, own: PrivatePart | undefined): ApplicationRecord {
  if (!own) return open;
  return {
    ...open,
    // Notes still in the open come from before the vault kept them apart.
    notes: own.notes || open.notes,
    ...(own.letter ? { letter: own.letter } : {}),
    ...(own.offer ? { offer: own.offer } : {}),
    ...(own.people ? { people: own.people } : {}),
    ...(own.practice ? { practice: own.practice } : {}),
    ...(own.sent ? { sent: own.sent } : {}),
    ...(own.paused ? { paused: own.paused } : {}),
    ...(own.via ? { via: own.via } : {}),
    ...(own.ending ? { ending: own.ending } : {}),
    ...(open.events ? { events: open.events.map((e) => (own.events?.[e.id] ? { ...e, ...own.events[e.id] } : e)) } : {}),
  };
}

export function splitAll(records: readonly ApplicationRecord[]): { open: ApplicationRecord[]; own: PrivateParts } {
  const own: PrivateParts = {};
  const open = records.map((r) => {
    const parts = splitRecord(r);
    if (parts.own) own[r.id] = parts.own;
    return parts.open;
  });
  return { open, own };
}
