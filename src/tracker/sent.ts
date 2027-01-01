// What the applicant told one employer: the answers in the form as they stood when they asked to keep them, to read
// again before an interview. Never an identity number, a password, an equal-opportunity answer or a file. Pure.
import { isNeverFill } from '../dictionary/fields';
import type { FieldReport } from '../engine/types';
import { isSensitiveFieldKey } from '../schema/sensitive';
import { SENT_LABEL_MAX, SENT_ROWS_MAX, SENT_TOTAL_MAX, SENT_VALUE_MAX, type SentCopy, type SentRow } from './schema';

const NOT_KEPT = /^(?:diversity|attachments)\./;

/** Whether the answer to a question may be kept at all. */
export const isKept = (label: string, key: FieldReport['fieldKey'] | undefined): boolean => /\p{L}/u.test(label) && !isNeverFill(label) && !isSensitiveFieldKey(key) && !(key && NOT_KEPT.test(key));

/** The rows whose boxes are worth reading back, filled or not. */
export const rowsToKeep = (fields: readonly FieldReport[]): FieldReport[] => fields.filter((f) => !f.fieldId.startsWith('section:') && isKept(f.label, f.fieldKey));

export function sentRows(fields: readonly FieldReport[], values: readonly { frameId: number; fieldId: string; value: string }[]): SentRow[] {
  const read = new Map(values.map((v) => [`${v.frameId}:${v.fieldId}`, v.value]));
  return rowsToKeep(fields).flatMap((f) => {
    const value = read.get(`${f.frameId ?? 0}:${f.fieldId}`)?.trim();
    return value ? [{ label: f.label.trim().slice(0, SENT_LABEL_MAX), value: value.slice(0, SENT_VALUE_MAX) }] : [];
  });
}

/** A later step of the form adds to the copy; a page kept a second time takes the place of its first copy. */
export function addSent(before: SentCopy | undefined, rows: readonly SentRow[], now: number): SentCopy {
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
  return { rows: kept, updatedAt: now };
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
