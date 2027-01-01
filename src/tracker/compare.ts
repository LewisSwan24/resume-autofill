// A second application to one company: which answers on this page are not what the applicant told them last time. Only
// from the copy they kept themselves. It points; which of the two is right is theirs to say. Pure.
import type { FieldReport } from '../engine/types';
import { askKey } from '../library/askKey';
import { applicationsTo } from './related';
import type { ApplicationRecord, SentCopy } from './schema';
import { rowsToKeep } from './sent';

export interface SentDifference {
  id: string;
  field: FieldReport;
  label: string;
  now: string;
  before: string;
}
export interface SentComparison {
  /** Questions both forms asked, once each. */
  compared: number;
  differences: SentDifference[];
  /** Long answers that are not the same: written anew for each job, so only counted. */
  longer: number;
  /** Asked more than once on one of the two, so nothing says which answers belong together. */
  repeated: number;
}

const LONG = 60;

/** The same answer in two ways of writing it. A part of a date is the same as the date it is part of. */
export function sameAnswer(a: string, b: string): boolean {
  const [x, y] = [plain(a), plain(b)];
  // "5" to a question that was answered "5天" is the same; "5天" and "5个月" are not.
  if (/^\d+(?:\.\d+)?$/.test(x) !== /^\d+(?:\.\d+)?$/.test(y)) return x.replace(UNIT, '$1') === y.replace(UNIT, '$1');
  return x === y || (DATE.test(x) && DATE.test(y) && (x.startsWith(`${y}-`) || y.startsWith(`${x}-`)));
}
const UNIT = /^(\d+(?:\.\d+)?)(?:年|个月|月|周|天|岁|人|次|years?|months?|weeks?|days?)$/;
const DATE = /^\d{4}-\d{2}(?:-\d{2})?$/;
const MOBILE = /^(?:(?:\+|00)?86)?(1[3-9]\d{9})$/;

function plain(text: string): string {
  const s = text.normalize('NFKC').trim().toLowerCase();
  const [, year, month, day] = /^(\d{4})\s*[-/.年]\s*(\d{1,2})(?:\s*[-/.月]\s*(\d{1,2}))?\s*[月日]?$/.exec(s) ?? [];
  if (year && Number(month) >= 1 && Number(month) <= 12) return [year, month!.padStart(2, '0'), ...(day ? [day.padStart(2, '0')] : [])].join('-');
  const mobile = MOBILE.exec(s.replace(/[\s()-]/g, ''));
  if (mobile) return mobile[1]!;
  // Marks go, except where they are part of a number: 3.5 is not 35, 10-20 is not 1020, C++ is not C.
  return s
    .replace(/(\d),(?=\d{3}(?!\d))/g, '$1')
    .replace(/\s+/g, '')
    .replace(/(?<!\d)(?![+#%])[\p{P}\p{S}](?!\d)/gu, '');
}

/** Null when the applicant has no earlier copy for this company. */
export function lastSent(records: readonly ApplicationRecord[], company: string, except?: string): (ApplicationRecord & { sent: SentCopy }) | null {
  const had = applicationsTo(records, company, except).filter((r): r is ApplicationRecord & { sent: SentCopy } => (r.sent?.rows.length ?? 0) > 0);
  return had.sort((a, b) => b.sent.updatedAt - a.sent.updatedAt)[0] ?? null;
}

const countBy = (labels: readonly string[]): Map<string, number> => {
  const n = new Map<string, number>();
  for (const label of labels) n.set(askKey(label), (n.get(askKey(label)) ?? 0) + 1);
  return n;
};

export function compareSent(fields: readonly FieldReport[], values: readonly { frameId: number; fieldId: string; value: string }[], copy: SentCopy): SentComparison {
  const read = new Map(values.map((v) => [`${v.frameId}:${v.fieldId}`, v.value.trim()]));
  const here = countBy(fields.filter((f) => !f.fieldId.startsWith('section:')).map((f) => f.label));
  const there = countBy(copy.rows.map((r) => r.label));
  const out: SentComparison = { compared: 0, differences: [], longer: 0, repeated: 0 };
  for (const field of rowsToKeep(fields, true)) {
    const key = askKey(field.label);
    const id = `${field.frameId ?? 0}:${field.fieldId}`;
    const now = read.get(id);
    if (!now || !key || !there.has(key)) continue;
    if (here.get(key) !== 1 || there.get(key) !== 1) {
      out.repeated += 1;
      continue;
    }
    const before = copy.rows.find((r) => askKey(r.label) === key)!.value;
    out.compared += 1;
    if (sameAnswer(now, before)) continue;
    if (Math.max(now.length, before.length) > LONG) out.longer += 1;
    else out.differences.push({ id, field, label: field.label.trim(), now, before });
  }
  return out;
}
