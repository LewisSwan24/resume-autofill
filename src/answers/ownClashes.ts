// "The form contradicts itself": answers on one form that cannot both be true, read from the page before it is sent.
// Only where both are plain and stand once; a date that could be read two ways, or a pair not surely of one entry, says
// nothing. Nothing is changed or kept. Pure.
import type { FieldKey, FieldReport } from '../engine/types';

export type ClashKind = 'order' | 'stillThere' | 'pastStart' | 'pay' | 'age' | 'fresh' | 'twice';
export interface OwnClash {
  kind: ClashKind;
  field: FieldReport;
  label: string;
  now: string;
  /** The answer it does not go with. */
  other?: { label: string; now: string };
}

/** Year, month and day as far as they are said; null for one that can be read two ways. */
export function dateOf(value: string): number[] | null {
  const text = value.normalize('NFKC').trim();
  const y = /^((?:19|20)\d{2})(?:\s*[-./年]\s*(\d{1,2})(?:\s*[-./月]\s*(\d{1,2})\s*日?)?\s*月?)?(?:T[\d:.]+Z?)?$/.exec(text);
  const m = y ? null : /^(\d{1,2})\s*[-./]\s*((?:19|20)\d{2})$/.exec(text);
  const d = y || m ? null : /^(\d{1,2})\s*[-./]\s*(\d{1,2})\s*[-./]\s*((?:19|20)\d{2})$/.exec(text);
  let parts: (string | undefined)[] = y ? [y[1], y[2], y[3]] : m ? [m[2], m[1]] : [];
  if (d) {
    const [a, b] = [Number(d[1]), Number(d[2])];
    parts = a > 12 ? [d[3], d[2], d[1]] : b > 12 ? [d[3], d[1], d[2]] : a === b ? [d[3], d[1], d[2]] : [];
  }
  const out = parts.filter((p) => p !== undefined).map(Number);
  return out.length === 0 || (out[1] ?? 1) < 1 || (out[1] ?? 1) > 12 || (out[2] ?? 1) < 1 || (out[2] ?? 1) > 31 ? null : out;
}
/** Below nought when the first is surely the earlier, as far as both say. */
const compare = (a: readonly number[], b: readonly number[]): number => {
  for (let i = 0; i < Math.min(a.length, b.length); i += 1) if (a[i] !== b[i]) return a[i]! - b[i]!;
  return 0;
};
const isYes = (value: string): boolean => /^(?:true|是|是的|yes|y|on|至今|目前在职|present|current)$/i.test(value.trim());
const amount = (value: string): number | null => (/^\d[\d,]*(?:\.\d+)?$/.test(value.trim()) ? Number(value.replace(/,/g, '')) : null);
const AGAIN = /确认|再次|重复|再输|confirm|re-?enter|re-?type|repeat|again|verify/i;

const SPANS = [
  ['education.startDate', 'education.endDate', 'education.current'],
  ['work.startDate', 'work.endDate', 'work.current'],
  ['campus.startDate', 'campus.endDate', 'campus.current'],
  ['projects.startDate', 'projects.endDate', null],
] as const;

export function ownClashes(fields: readonly FieldReport[], values: readonly { frameId: number; fieldId: string; value: string }[], today: string): OwnClash[] {
  const read = new Map(values.map((v) => [`${v.frameId}:${v.fieldId}`, v.value.trim()]));
  const rows = fields.flatMap((field) => {
    const now = read.get(`${field.frameId ?? 0}:${field.fieldId}`);
    return now && field.fieldKey ? [{ field, key: field.fieldKey as string, label: field.label.replace(/\s+/g, ' ').trim(), now }] : [];
  });
  type Row = (typeof rows)[number];
  const one = (key: FieldKey | string, among: readonly Row[] = rows): Row | undefined => {
    const all = among.filter((r) => r.key === key);
    return all.length === 1 ? all[0] : undefined;
  };
  const out: OwnClash[] = [];
  const say = (kind: ClashKind, row: Row, other?: Row) => out.push({ kind, field: row.field, label: row.label, now: row.now, ...(other ? { other: { label: other.label, now: other.now } } : {}) });
  const now = today.split('-').map(Number);

  for (const [start, end, current] of SPANS) {
    const entries = new Set(rows.filter((r) => r.key === start || r.key === end).map((r) => r.field.entry));
    for (const entry of entries) {
      const mine = rows.filter((r) => r.field.entry === entry);
      const [from, to, still] = [one(start, mine), one(end, mine), current ? one(current, mine) : undefined];
      const [a, b] = [from ? dateOf(from.now) : null, to ? dateOf(to.now) : null];
      if (from && to && a && b && compare(a, b) > 0) say('order', to, from);
      // An end that lies ahead goes with "still there": the day of graduation.
      else if (to && b && still && isYes(still.now) && compare(b, now) < 0) say('stillThere', to, still);
    }
  }

  const ready = one('jobIntention.availableFrom');
  const day = ready ? dateOf(ready.now) : null;
  if (ready && day && day.length >= 2 && compare(day, now) < 0) say('pastStart', ready);

  const [least, most] = [one('jobIntention.salaryMin'), one('jobIntention.salaryMax')];
  const [low, high] = [least ? amount(least.now) : null, most ? amount(most.now) : null];
  if (least && most && low !== null && high !== null && high > 0 && low > high) say('pay', least, most);

  const [age, born] = [one('basics.age'), one('basics.birthDate')];
  const birth = born ? dateOf(born.now) : null;
  const years = age ? /^(\d{2})\s*(?:岁|周岁|years?(?: old)?)?$/i.exec(age.now) : null;
  // Counted the old way somebody is up to two years older.
  if (age && born && birth && years) {
    const full = now[0]! - birth[0]!;
    if (Number(years[1]) > full + 1 || Number(years[1]) < full - 1) say('age', age, born);
  }

  const [fresh, worked] = [one('questions.isFreshGraduate'), one('questions.yearsExperience')];
  const long = worked ? /^(\d{1,2})(?:\.\d)?\s*(?:年|years?)?$/i.exec(worked.now) : null;
  if (fresh && worked && long && Number(long[1]) >= 3 && isYes(fresh.now)) say('fresh', worked, fresh);

  for (const key of ['contact.email', 'contact.phone']) {
    const both = rows.filter((r) => r.key === key);
    const plain = (v: string) => (key === 'contact.email' ? v.toLowerCase() : v.replace(/\D/g, ''));
    const [first, second] = [both.find((r) => !AGAIN.test(r.label)), both.find((r) => AGAIN.test(r.label))];
    if (both.length === 2 && first && second && plain(first.now) !== plain(second.now)) say('twice', second, first);
  }
  return out;
}
