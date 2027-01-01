// What the applicant told one employer: the answers in the form as they stood when they asked to keep them, to read
// again before an interview. Never an identity number, a password, an equal-opportunity answer or a file. Pure.
import { FIELD_SYNONYMS, allSynonyms, isNeverFill } from '../dictionary/fields';
import { normalizeLabel } from '../dictionary/normalize';
import type { FieldReport } from '../engine/types';
import type { FieldKey } from '../schema/fieldKeys';
import { isSensitiveFieldKey } from '../schema/sensitive';
import { isReachable } from './reach';
import { cutReach, hasReach } from './reachInText';
import { SENT_LABEL_MAX, SENT_ROWS_MAX, SENT_TOTAL_MAX, SENT_VALUE_MAX, type ApplicationRecord, type SentCopy, type SentRow } from './schema';

export { isReachable };

const NOT_KEPT = /^(?:diversity|attachments)\./;

/** Whether the answer to a question may be kept at all. */
export const isKept = (label: string, key: FieldReport['fieldKey'] | undefined): boolean => /\p{L}/u.test(label) && !isNeverFill(label) && !isSensitiveFieldKey(key) && !(key && NOT_KEPT.test(key));

/** The rows whose boxes are worth reading back, filled or not. Phone numbers and addresses only when they are asked for. */
export const rowsToKeep = (fields: readonly FieldReport[], withPhones = false): FieldReport[] =>
  fields.filter((f) => (withPhones || !isReachable(f)) && !f.fieldId.startsWith('section:') && isKept(f.label, f.fieldKey));

export function sentRows(fields: readonly FieldReport[], values: readonly { frameId: number; fieldId: string; value: string }[], withPhones = false): SentRow[] {
  const read = new Map(values.map((v) => [`${v.frameId}:${v.fieldId}`, v.value]));
  return rowsToKeep(fields, withPhones).flatMap((f) => {
    const value = read.get(`${f.frameId ?? 0}:${f.fieldId}`)?.trim();
    return value && (withPhones || !isReachable(f, value)) ? [{ label: f.label.trim().slice(0, SENT_LABEL_MAX), value: value.slice(0, SENT_VALUE_MAX), ...(isReachable(f, value) ? { reach: true as const } : {}) }] : [];
  });
}

export interface FoundInRow {
  label: string;
  /** The clauses that hold one. */
  gone: string[];
}

/** Long answers with a phone number or a home address in the middle, to ask about before they are kept. */
export const foundInRows = (rows: readonly SentRow[]): FoundInRow[] =>
  rows.flatMap((r) => {
    const { gone } = r.reach ? { gone: [] } : cutReach(r.value);
    return gone.length > 0 ? [{ label: r.label, gone }] : [];
  });

/** The rows with those clauses taken out; one with nothing else in it goes. */
export const cutRows = (rows: readonly SentRow[]): SentRow[] =>
  rows.flatMap((r) => {
    const { text, gone } = r.reach ? { text: r.value, gone: [] } : cutReach(r.value);
    return gone.length === 0 ? [r] : text ? [{ ...r, value: text }] : [];
  });

/** A later step of the form adds to the copy; a page kept a second time takes the place of its first copy. */
export function addSent(before: SentCopy | undefined, rows: readonly SentRow[], now: number, withPhones = false): SentCopy {
  const had = before?.rows ?? [];
  const again = new Set(rows.map((r) => r.label));
  const known = new Set(had.map((r) => r.label));
  // Two steps may both ask for a "Description": only a page with mostly the same questions is the same page.
  const samePage = rows.filter((r) => known.has(r.label)).length * 2 > rows.length;
  const said = new Set(rows.map((r) => `${r.label}\n${r.value}`));
  const all = [...had.filter((r) => (samePage ? !again.has(r.label) : !said.has(`${r.label}\n${r.value}`))), ...rows].slice(-SENT_ROWS_MAX);
  let left = SENT_TOTAL_MAX;
  // The newest first when there is too much for one record.
  const kept: SentRow[] = [];
  for (const row of [...all].reverse()) {
    left -= row.label.length + row.value.length;
    if (left < 0) break;
    kept.unshift(row);
  }
  return { rows: kept, updatedAt: now, ...(withPhones || before?.phones ? { phones: true as const } : {}) };
}

/** The rows with a word in the question or the answer; long answers first when nothing is looked for. */
export function findSent(rows: readonly SentRow[], query: string): SentRow[] {
  const words = query.normalize('NFKC').toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...rows];
  return rows.filter((r) => {
    const text = `${r.label} ${r.value}`.normalize('NFKC').toLowerCase();
    return words.every((w) => text.includes(w));
  });
}

export const sentText = (rows: readonly SentRow[]): string => rows.map((r) => (r.value.includes('\n') || r.value.length > 60 ? `${r.label}\n${r.value}` : `${r.label}: ${r.value}`)).join('\n\n');

export type WithSent = ApplicationRecord & { sent: SentCopy };

/** "State", "Suburb/City", 区号: names that only a part of an address or a phone number has in the dictionary. */
const NAMES_OF_REACH: ReadonlySet<string> = (() => {
  const [theirs, others] = [new Set<string>(), new Set<string>()];
  for (const key of Object.keys(FIELD_SYNONYMS) as FieldKey[]) {
    const names = isReachable({ label: '', fieldKey: key }) ? theirs : others;
    for (const name of allSynonyms(key)) names.add(normalizeLabel(name));
  }
  return new Set([...theirs].filter((name) => name && !others.has(name)));
})();

/** Whether a kept answer is one: marked when it was kept, or, in a copy from before, by its question and what it says. */
export const rowReaches = (row: SentRow): boolean =>
  row.reach === true || isReachable({ label: row.label }, row.value) || [row.label, ...row.label.split(/\s[·|]\s/).slice(-1), ...row.label.split('/')].some((name) => NAMES_OF_REACH.has(normalizeLabel(name)));

export const reachRows = (copy: SentCopy): SentRow[] => copy.rows.filter((r) => rowReaches(r) || hasReach(r.value));

/** The copies that hold a phone number or an address nobody asked to keep: made before these were left out. */
export const withReach = (records: readonly ApplicationRecord[]): WithSent[] => records.filter((r): r is WithSent => r.sent !== undefined && !r.sent.phones && reachRows(r.sent).length > 0);

/** Null when nothing else is left in it. */
export function withoutReach({ phones: _asked, ...copy }: SentCopy): SentCopy | null {
  const rows = cutRows(copy.rows.filter((r) => !rowReaches(r)));
  return rows.length > 0 ? { ...copy, rows } : null;
}
