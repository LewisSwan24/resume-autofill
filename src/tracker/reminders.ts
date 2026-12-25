// When the extension speaks up about an application: the day before at a set hour, and on the day two hours ahead at the
// latest. The same rule as the phone's (mobile/app/src/tracker/model/reminderPlan.ts), here for every date in the list.
import { agendaOf, shiftDate, wallClock, type AgendaItem } from './events';
import type { ApplicationRecord } from './schema';

export interface ReminderSettings {
  /** Notifications from the browser. Needs the applicant's permission. */
  notify: boolean;
  /** How many things are due today or tomorrow, on the toolbar icon. */
  badge: boolean;
  dayBefore: boolean;
  dayOf: boolean;
  /** HH:MM. */
  time: string;
}

export const DEFAULT_REMINDERS: ReminderSettings = { notify: false, badge: true, dayBefore: true, dayOf: true, time: '09:00' };

export function readReminderSettings(raw: unknown): ReminderSettings {
  const from = (typeof raw === 'object' && raw !== null ? raw : {}) as Partial<Record<keyof ReminderSettings, unknown>>;
  const flag = (key: 'notify' | 'badge' | 'dayBefore' | 'dayOf') => (typeof from[key] === 'boolean' ? (from[key] as boolean) : DEFAULT_REMINDERS[key]);
  return {
    notify: flag('notify'),
    badge: flag('badge'),
    dayBefore: flag('dayBefore'),
    dayOf: flag('dayOf'),
    time: typeof from.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(from.time) ? from.time : DEFAULT_REMINDERS.time,
  };
}

/** A reminder missed while the browser was closed is still given within this, if the thing itself is ahead. */
export const LATE_HOURS = 18;
const LEAD_MIN = 120;

export interface Reminder {
  /** One for each date and each time it is set for, so that a moved interview is told of again. */
  id: string;
  /** Wall clock it is due at. */
  at: string;
  dayBefore: boolean;
  item: AgendaItem;
}

const pad = (n: number) => String(n).padStart(2, '0');

export function planReminders(records: readonly ApplicationRecord[], settings: ReminderSettings, wall: string = wallClock()): Reminder[] {
  const out: Reminder[] = [];
  for (const item of agendaOf(records, wall)) {
    if (item.past) continue;
    // Begun already: too late to say so.
    if (`${item.date}T${item.time ?? '23:59'}` <= wall) continue;
    const add = (at: string, dayBefore: boolean) => out.push({ id: `${item.key}|${item.date}T${item.time ?? ''}|${dayBefore ? 'd1' : 'd0'}`, at, dayBefore, item });
    if (settings.dayBefore) add(`${shiftDate(item.date, -1)}T${settings.time}`, true);
    if (settings.dayOf) {
      const [h, m] = settings.time.split(':').map(Number) as [number, number];
      const [th, tm] = (item.time ?? '23:59').split(':').map(Number) as [number, number];
      const lead = Math.max(0, th * 60 + tm - LEAD_MIN);
      const at = item.time ? Math.min(h * 60 + m, lead) : h * 60 + m;
      add(`${item.date}T${pad(Math.floor(at / 60))}:${pad(at % 60)}`, false);
    }
  }
  return out.sort((a, b) => a.at.localeCompare(b.at));
}

export const wallToMs = (wall: string): number => {
  const [date, time] = wall.split('T') as [string, string];
  const [y, mo, d] = date.split('-').map(Number) as [number, number, number];
  const [h, mi] = time.split(':').map(Number) as [number, number];
  return new Date(y, mo - 1, d, h, mi).getTime();
};

/** Due by now and not told yet. When the day-before one was missed as well, only the later of the two is given. */
export function dueReminders(plan: readonly Reminder[], told: ReadonlySet<string>, now: number): Reminder[] {
  const due = plan.filter((r) => {
    const at = wallToMs(r.at);
    return at <= now && now - at <= LATE_HOURS * 3_600_000 && !told.has(r.id);
  });
  return due.filter((r) => !(r.dayBefore && due.some((o) => o !== r && o.item.key === r.item.key)));
}

/** Things to do today or tomorrow. */
export const nearCount = (records: readonly ApplicationRecord[], wall: string = wallClock()): number =>
  agendaOf(records, wall).filter((i) => !i.past && i.days <= 1).length;
