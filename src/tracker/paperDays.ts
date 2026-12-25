// The days a visa, a certificate or a language score runs out, taken from the resume, so they can go into a calendar
// long before a form asks. Apart from the applications' own dates: a visa is nothing to share by accident. Pure.
import type { Resume } from '../schema';
import { LANGUAGE_TEST_LABELS, isLanguageTestCode } from '../schema/languageTests';

export interface PaperDay {
  uid: string;
  kind: 'visa' | 'certificate' | 'test';
  name: string;
  /** 'YYYY-MM-DD'. Where only the month is known, its first day: better early than late. */
  date: string;
  /** The month is all the resume says. */
  month: boolean;
  /** From today. */
  days: number;
}

/** Scores most who ask for them take for two years. */
const TWO_YEARS: ReadonlySet<string> = new Set(['ielts', 'toefl', 'toeic', 'pte', 'duolingo', 'topik']);

function dayOf(date: string | null, years = 0): { date: string; month: boolean } | null {
  const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(date ?? '');
  if (!m) return null;
  // 29 February has no day of its own two years later.
  const at = new Date(Date.UTC(Number(m[1]) + years, Number(m[2]) - 1, Number(m[3] ?? 1)));
  return { date: at.toISOString().slice(0, 10), month: !m[3] };
}

/** Those still ahead, the nearest first. `resume` comes with what it inherits. */
export function paperDays(resume: Resume, today: string): PaperDay[] {
  const out: PaperDay[] = [];
  const now = Date.parse(`${today}T00:00:00Z`);
  const add = (uid: string, kind: PaperDay['kind'], name: string, at: { date: string; month: boolean } | null) => {
    if (!at) return;
    const days = Math.round((Date.parse(`${at.date}T00:00:00Z`) - now) / 86_400_000);
    if (days >= 0) out.push({ uid, kind, name, ...at, days });
  };
  add('paper-visa', 'visa', resume.workRights.visaType, dayOf(resume.workRights.visaExpiry));
  for (const c of resume.certificates) if (c.name.trim()) add(`paper-${c.id}`, 'certificate', c.name.trim(), dayOf(c.expiryDate));
  for (const l of resume.languages) {
    const latest = new Map<string, string>();
    for (const x of l.tests) if (x.test && TWO_YEARS.has(x.test) && x.date > (latest.get(x.test) ?? '')) latest.set(x.test, x.date);
    for (const [test, date] of latest) if (isLanguageTestCode(test)) add(`paper-${l.id}-${test}`, 'test', LANGUAGE_TEST_LABELS[test], dayOf(date, 2));
  }
  return out.sort((a, b) => a.days - b.days);
}
