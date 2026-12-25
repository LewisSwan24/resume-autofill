// How the search is going over time: applications sent each week, how long a first answer took, and which sites answer.
// Worked out from the dates at which each application changed its state. Pure.
import { shiftDate, wallClock } from './events';
import { STATUS_LOG_MAX, type ApplicationRecord } from './schema';

type Logged = Pick<ApplicationRecord, 'status' | 'statusAt'> & { log?: ApplicationRecord['log'] };

/** Notes the state a record is in now, when the last note says another one. The same object when there is nothing to add. */
export function withStatusLog<T extends Logged>(record: T): T {
  const log = record.log ?? [];
  if (log.at(-1)?.status === record.status) return record;
  return { ...record, log: [...log, { status: record.status, at: record.statusAt }].slice(-STATUS_LOG_MAX) };
}

export const mergeLogs = (a: ApplicationRecord['log'], b: ApplicationRecord['log']): ApplicationRecord['log'] => {
  if (!a?.length || !b?.length) return a?.length ? a : b;
  const seen = new Set<string>();
  return [...a, ...b]
    .sort((x, y) => x.at - y.at)
    .filter((e) => !seen.has(`${e.status}:${e.at}`) && seen.add(`${e.status}:${e.at}`) !== undefined)
    .slice(-STATUS_LOG_MAX);
};

/** When it went in; null when that was never noted. */
export function sentAt(r: ApplicationRecord): number | null {
  if (r.status === 'wish' || r.status === 'filling') return null;
  return r.log?.find((e) => e.status === 'submitted')?.at ?? (r.status === 'submitted' ? r.statusAt : null);
}

/** When the company first answered, with an interview, an offer or a no; null when it has not, or that was never noted. */
export function answeredAt(r: ApplicationRecord): number | null {
  const sent = sentAt(r);
  if (sent === null) return null;
  const answer = r.log?.find((e) => e.at >= sent && (e.status === 'interview' || (e.status === 'closed' && (r.outcome === 'rejected' || r.outcome === 'offer'))));
  return answer?.at ?? null;
}

export interface Pace {
  /** Weeks from Monday, oldest first, this one last. */
  weeks: { monday: string; sent: number }[];
  sent: number;
  answered: number;
  /** The middle one of the days to a first answer; null under three answers. */
  medianDays: number | null;
  /** The sites most used, with how many there answered. */
  sites: { host: string; sent: number; answered: number }[];
}

export const PACE_WEEKS = 8;
/** Fewer than this say nothing about how long it takes. */
const MIN_ANSWERS = 3;

export const mondayOf = (epoch: number): string => {
  const date = wallClock(epoch).slice(0, 10);
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return shiftDate(date, -((new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7));
};

export function paceOf(records: readonly ApplicationRecord[], now: number = Date.now()): Pace {
  const thisWeek = mondayOf(now);
  const weeks = Array.from({ length: PACE_WEEKS }, (_, i) => ({ monday: shiftDate(thisWeek, (i - PACE_WEEKS + 1) * 7), sent: 0 }));
  const sites = new Map<string, { host: string; sent: number; answered: number }>();
  const took: number[] = [];
  let sent = 0;
  for (const r of records) {
    const at = sentAt(r);
    if (at === null) continue;
    sent += 1;
    const week = weeks.find((w) => w.monday === mondayOf(at));
    if (week) week.sent += 1;
    const site = sites.get(r.host) ?? { host: r.host, sent: 0, answered: 0 };
    sites.set(r.host, site);
    site.sent += 1;
    const answer = answeredAt(r);
    if (answer === null) continue;
    site.answered += 1;
    took.push((answer - at) / 86_400_000);
  }
  took.sort((a, b) => a - b);
  const mid = Math.floor(took.length / 2);
  const median = took.length % 2 ? took[mid]! : ((took[mid - 1] ?? 0) + (took[mid] ?? 0)) / 2;
  return {
    weeks,
    sent,
    answered: took.length,
    medianDays: took.length >= MIN_ANSWERS ? Math.round(median) : null,
    sites: [...sites.values()].sort((a, b) => b.sent - a.sent || a.host.localeCompare(b.host)).slice(0, 6),
  };
}
