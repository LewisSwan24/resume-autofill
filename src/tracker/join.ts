// Two copies of one application made into one: from two devices, or two records of one job. Pure.
import { mergeEvents } from './events';
import { mergeLogs } from './pace';
import { APPLICATION_STATUSES, HISTORY_MAX, TAGS_MAX, type ApplicationRecord } from './schema';
import { sameCompany } from './related';
import { mergePractice, mergeTasks } from './tasks';

/** Of two versions of one part, the one written last. */
export const newerOf = <T extends { updatedAt: number }>(a: T | undefined, b: T | undefined): T | undefined => (!b || (a && a.updatedAt >= b.updatedAt) ? a : b);

/** The newer edit wins. Fills, events and the job text of the older one are kept, since each device adds its own. */
export function joined(newer: ApplicationRecord, older: ApplicationRecord): ApplicationRecord {
  const seen = new Set(newer.history.map((h) => h.at));
  const history = [...newer.history, ...older.history.filter((h) => !seen.has(h.at))].sort((a, b) => b.at - a.at).slice(0, HISTORY_MAX);
  const events = mergeEvents(newer.events, older.events);
  const job = newer.job ?? older.job;
  const letter = newerOf(newer.letter, older.letter);
  const offer = newerOf(newer.offer, older.offer);
  const people = newerOf(newer.people, older.people);
  const sent = newerOf(newer.sent, older.sent);
  const via = newer.via ?? older.via;
  const ending = newerOf(newer.ending, older.ending);
  const tasks = mergeTasks(newer.tasks, older.tasks);
  const practice = mergePractice(newer.practice, older.practice);
  const log = mergeLogs(newer.log, older.log);
  // No list of tags is an app that does not know them; one that does and has none left keeps an empty list.
  const tags = newer.tags ?? older.tags;
  const distinct = [...new Set([...(newer.distinct ?? []), ...(older.distinct ?? [])])].slice(0, 20);
  // An app that knows the star also writes the log.
  const star = newer.star ?? (newer.log ? undefined : older.star);
  return { ...newer, history, ...(events ? { events } : {}), ...(job ? { job } : {}), ...(letter ? { letter } : {}), ...(offer ? { offer } : {}), ...(people ? { people } : {}), ...(sent ? { sent } : {}), ...(via ? { via } : {}), ...(ending ? { ending } : {}), ...(tasks ? { tasks } : {}), ...(practice ? { practice } : {}), ...(log ? { log } : {}), ...(tags ? { tags } : {}), ...(distinct.length > 0 ? { distinct } : {}), ...(star ? { star } : {}) };
}

/** How far each state is; 已结束 says nothing about how far it got. */
const reach = (r: ApplicationRecord): number => (r.status === 'closed' ? 1.5 : APPLICATION_STATUSES.indexOf(r.status));

/** `kept` keeps its page and id. What either one says is kept; the state is the one that got further. */
export function mergeDuplicate(kept: ApplicationRecord, other: ApplicationRecord, now: number): ApplicationRecord {
  const both = joined(kept, other);
  const further = reach(other) > reach(kept) ? other : kept;
  const notes = [kept.notes, other.notes].map((n) => n.trim()).filter((n, i, all) => n && all.indexOf(n) === i);
  const deadline = kept.deadline ?? other.deadline;
  const tags = [...new Set([...(kept.tags ?? []), ...(other.tags ?? [])])].slice(0, TAGS_MAX);
  const paused = kept.paused ?? other.paused;
  return {
    ...both,
    company: kept.company || other.company,
    companyGuessed: kept.company ? kept.companyGuessed : other.companyGuessed,
    position: kept.position || other.position,
    status: further.status,
    statusAt: further.statusAt,
    ...(further.outcome ? { outcome: further.outcome } : {}),
    ...(deadline ? { deadline } : {}),
    ...(tags.length > 0 ? { tags } : {}),
    ...(paused ? { paused } : {}),
    ...(kept.star || other.star ? { star: true } : {}),
    remind: kept.remind || other.remind,
    notes: notes.join('\n\n').slice(0, 1000),
    createdAt: Math.min(kept.createdAt, other.createdAt),
    openedAt: Math.max(kept.openedAt, other.openedAt),
    updatedAt: now,
  };
}

const plain = (text: string): string => text.normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '');

export interface Duplicate {
  kept: ApplicationRecord;
  other: ApplicationRecord;
}

/** Two pages of one job at one company, neither of which the applicant said was another job. The one worked on longer is kept. */
export function duplicatesIn(records: readonly ApplicationRecord[]): Duplicate[] {
  const out: Duplicate[] = [];
  const taken = new Set<string>();
  for (const [i, a] of records.entries()) {
    const job = plain(a.position);
    if (job.length < 2 || taken.has(a.id)) continue;
    const b = records.slice(i + 1).find((x) => !taken.has(x.id) && plain(x.position) === job && sameCompany(x.company, a.company) && !a.distinct?.includes(x.id) && !x.distinct?.includes(a.id));
    if (!b) continue;
    taken.add(a.id).add(b.id);
    const weight = (r: ApplicationRecord) => reach(r) * 100 + r.history.length * 2 + (r.events?.length ?? 0) * 3;
    out.push(weight(b) > weight(a) ? { kept: b, other: a } : { kept: a, other: b });
  }
  return out;
}

/** Every tag in use, the most used first. */
export function tagsOf(records: readonly ApplicationRecord[]): { tag: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const r of records) for (const tag of r.tags ?? []) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  return [...counts.entries()].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

/** What a chip of the list asks for: every record, the starred ones, or one tag's. */
export type MarkFilter = null | { star: true } | { tag: string };
export const hasMark = (r: ApplicationRecord, mark: MarkFilter): boolean => mark === null || ('star' in mark ? r.star === true : (r.tags ?? []).includes(mark.tag));
