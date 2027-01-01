// Several jobs at one company, applied for within days: the forms ask mostly the same, so only what is not the same needs a
// look. Which questions the earlier forms did not have, which answers differ, and which text still names the other job.
// From the copies the applicant kept themselves. It points and changes nothing. Pure.
import type { FieldReport } from '../engine/types';
import { askKey } from '../library/askKey';
import { sameAnswer } from './compare';
import { applicationsTo } from './related';
import type { ApplicationRecord, SentCopy } from './schema';
import { isReachable, rowReaches, rowsToKeep } from './sent';

export const BATCH_DAYS = 14;
export type Sent = ApplicationRecord & { sent: SentCopy };
const hasSent = (r: ApplicationRecord): r is Sent => (r.sent?.rows.length ?? 0) > 0;

/** What to call one of them. */
export const jobName = (r: Pick<ApplicationRecord, 'position' | 'title' | 'host'>): string => r.position.trim() || r.title?.trim() || r.host;

/** The other applications to this company kept within two weeks of `at`, the newest first. */
export function batchOf(records: readonly ApplicationRecord[], company: string, at: number, except?: string): Sent[] {
  return applicationsTo(records, company, except)
    .filter(hasSent)
    .filter((r) => Math.abs(at - r.sent.updatedAt) < BATCH_DAYS * 86_400_000)
    .sort((a, b) => b.sent.updatedAt - a.sent.updatedAt);
}

/** The answers to the questions asked once on a form. Two boxes of one name: nothing says which is which. */
function answersOf(copy: SentCopy): { once: Map<string, string>; often: Set<string> } {
  const once = new Map<string, string>();
  const often = new Set<string>();
  for (const row of copy.rows) {
    const { label, value } = row;
    const key = askKey(label);
    if (once.has(key)) often.add(key);
    else once.set(key, value);
  }
  for (const key of often) once.delete(key);
  return { once, often };
}

export interface BatchRow {
  id: string;
  field: FieldReport;
  label: string;
  now: string;
}
export interface BatchComparison {
  /** Questions answered as on every other form that asked them. */
  same: number;
  /** Questions none of the other copies has an answer to, an empty one as well. */
  fresh: BatchRow[];
  differs: (BatchRow & { before: string; job: string })[];
  /** Long answers that are not the same: written for each job, so only counted. */
  longer: number;
  repeated: number;
  /** An answer that names the other job. */
  carried: (BatchRow & { job: string })[];
}

const LONG = 60;
/** What the applicant did before may well have the name of a job applied for. */
const OWN_PAST = /^(?:work|projects|campus|education|training|awards|certificates|publications|patents)\./;
const plain = (text: string): string => text.normalize('NFKC').toLowerCase().replace(/[\s（）()【】[\]·|/\\—–-]+/g, '');

/** The other jobs whose name is unlike this one's, and unlike anything the applicant has worked as. */
export function otherJobs(batch: readonly ApplicationRecord[], own: string, titles: readonly string[]): string[] {
  const mine = plain(own);
  // Without this job's own name there is no telling whether a name belongs here.
  if (!mine) return [];
  const past = titles.map(plain).filter(Boolean);
  return [...new Set(batch.map((r) => r.position.trim()))].filter((name) => {
    const p = plain(name);
    return (/\p{Script=Han}/u.test(p) ? p.length >= 4 : p.length >= 8) && !mine.includes(p) && !past.some((x) => x.includes(p));
  });
}

export function compareBatch(
  fields: readonly FieldReport[],
  values: readonly { frameId: number; fieldId: string; value: string }[],
  batch: readonly Sent[],
  about: { position: string; titles: readonly string[] },
): BatchComparison {
  const read = new Map(values.map((v) => [`${v.frameId}:${v.fieldId}`, v.value.trim()]));
  const here = new Map<string, number>();
  for (const f of fields) if (!f.fieldId.startsWith('section:')) here.set(askKey(f.label), (here.get(askKey(f.label)) ?? 0) + 1);
  const copies = batch.map((r) => ({ job: jobName(r), ...answersOf(r.sent) }));
  const others = otherJobs(batch, about.position, about.titles);
  const out: BatchComparison = { same: 0, fresh: [], differs: [], longer: 0, repeated: 0, carried: [] };
  for (const field of rowsToKeep(fields, true)) {
    const key = askKey(field.label);
    const id = `${field.frameId ?? 0}:${field.fieldId}`;
    const now = read.get(id);
    // A box that did not answer is not said to be anything.
    if (now === undefined || !key) continue;
    const row: BatchRow = { id, field, label: field.label.replace(/\s+/g, ' ').trim(), now };
    const named = now && !(field.fieldKey && OWN_PAST.test(field.fieldKey)) ? others.find((name) => plain(now).includes(plain(name))) : undefined;
    if (named) {
      out.carried.push({ ...row, job: named });
      continue;
    }
    if (copies.some((c) => c.often.has(key)) || (here.get(key) !== 1 && copies.some((c) => c.once.has(key)))) {
      out.repeated += 1;
      continue;
    }
    const asked = copies.filter((c) => c.once.has(key));
    if (asked.length === 0) {
      // Left out of the copies on purpose: that they are not there says nothing about what was asked.
      if (isReachable(field, now)) continue;
      out.fresh.push(row);
      continue;
    }
    const other = asked.find((c) => !sameAnswer(now, c.once.get(key)!));
    if (!other) out.same += 1;
    else if (Math.max(now.length, other.once.get(key)!.length) > LONG) out.longer += 1;
    else out.differs.push({ ...row, before: other.once.get(key)!, job: other.job });
  }
  return out;
}

export interface CopyRow {
  label: string;
  value: string;
  /** What the others hold: null where that copy has no answer to it. */
  others: { job: string; value: string | null }[];
}

/** One kept copy beside the others: the rows that are not the same on all of them. */
export function unlikeOthers(copy: SentCopy, others: readonly Sent[]): { rows: CopyRow[]; same: number; repeated: number } {
  const own = answersOf(copy);
  const copies = others.map((r) => ({ job: jobName(r), ...answersOf(r.sent) }));
  const out = { rows: [] as CopyRow[], same: 0, repeated: 0 };
  for (const row of copy.rows) {
    const { label, value } = row;
    const key = askKey(label);
    const once = own.once.has(key) && !copies.some((c) => c.often.has(key));
    const beside = once ? copies.map((c) => ({ job: c.job, value: c.once.get(key) ?? null })).filter((b) => b.value !== null || !rowReaches(row)) : [];
    if (!once) out.repeated += 1;
    else if (beside.every((b) => b.value !== null && sameAnswer(b.value, value))) out.same += 1;
    else out.rows.push({ label, value, others: beside.filter((b) => b.value === null || !sameAnswer(b.value, value)) });
  }
  return out;
}
