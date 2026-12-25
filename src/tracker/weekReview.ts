// One week of the search looked back on: what was sent, who answered, what took place, which deadlines went by unsent, and
// what the week after holds. Counted from the list's own dates. Pure.
import { agendaOf, daysApart, shiftDate, sortedEvents, wallClock, type AgendaItem } from './events';
import { answeredAt, mondayOf, sentAt } from './pace';
import type { ApplicationRecord, EventKind } from './schema';

export interface ReviewLine {
  id: string;
  name: string;
  position: string;
}

export interface WeekReview {
  monday: string;
  sunday: string;
  sent: ReviewLine[];
  /** First answers that came in that week. */
  answers: (ReviewLine & { answer: 'interview' | 'offer' | 'rejected'; days: number })[];
  held: (ReviewLine & { kind: EventKind; title: string; date: string })[];
  /** Not sent, and the last day for it was in that week. */
  missed: (ReviewLine & { date: string })[];
  /** The seven days after it, or what is left of them. */
  next: AgendaItem[];
  /** Applications sent the week before, to compare with. */
  before: number;
}

const dayOf = (epoch: number): string => wallClock(epoch).slice(0, 10);

/** `back`: 0 for the week that is running, 1 for the last one. */
export function reviewWeek(records: readonly ApplicationRecord[], back: number, now: number = Date.now()): WeekReview {
  const wall = wallClock(now);
  const today = wall.slice(0, 10);
  const monday = shiftDate(mondayOf(now), -7 * back);
  const sunday = shiftDate(monday, 6);
  const inside = (date: string): boolean => date >= monday && date <= sunday;
  const out: WeekReview = { monday, sunday, sent: [], answers: [], held: [], missed: [], next: [], before: 0 };
  for (const r of records) {
    const who = { id: r.id, name: r.company || r.host, position: r.position };
    const sent = sentAt(r);
    if (sent !== null) {
      const day = dayOf(sent);
      if (inside(day)) out.sent.push(who);
      else if (inside(shiftDate(day, 7))) out.before += 1;
      const answer = answeredAt(r);
      const at = answer === null ? undefined : r.log?.find((e) => e.at === answer && (e.status === 'interview' || e.status === 'closed'));
      if (answer !== null && at && inside(dayOf(answer))) {
        out.answers.push({ ...who, answer: at.status === 'interview' ? 'interview' : r.outcome === 'offer' ? 'offer' : 'rejected', days: Math.max(0, daysApart(day, dayOf(answer))) });
      }
    }
    for (const e of sortedEvents(r)) {
      // Today's may still be to come; it counts once the day is over or it is ticked.
      if (inside(e.date) && (e.date < today || e.done)) out.held.push({ ...who, kind: e.kind, title: e.title, date: e.date });
    }
    if ((r.status === 'wish' || r.status === 'filling') && r.deadline && inside(r.deadline.date) && r.deadline.date < today) out.missed.push({ ...who, date: r.deadline.date });
  }
  out.held.sort((a, b) => a.date.localeCompare(b.date));
  // For the week that is running, what is left of it counts as ahead.
  const from = back === 0 ? today : shiftDate(sunday, 1) > today ? shiftDate(sunday, 1) : today;
  const until = shiftDate(from, 6);
  out.next = agendaOf(records, wall, 14).filter((i) => !i.past && i.date >= from && i.date <= until);
  return out;
}

export const emptyWeek = (w: WeekReview): boolean => w.sent.length + w.answers.length + w.held.length + w.missed.length + w.next.length === 0;
