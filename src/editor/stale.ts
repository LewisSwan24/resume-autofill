// What in a resume time has overtaken: a start date gone by, a visa or certificate run out, a course that should have
// ended, a language score past the two years most places take it for. Pure.
import type { Resume } from '../schema';
import { LANGUAGE_TEST_LABELS, isLanguageTestCode } from '../schema/languageTests';
import type { ProfileTarget } from './fieldTarget';

export type StaleKind = 'availablePast' | 'visaPast' | 'visaSoon' | 'studyLong' | 'studyEnded' | 'certificatePast' | 'certificateSoon' | 'testOld';
export interface StaleItem {
  kind: StaleKind;
  /** The thing it is about: a school, a certificate, a test. */
  name: string;
  date: string;
  target: ProfileTarget;
}

/** Scores these tests' own makers, or most who ask for them, take for two years. */
const TWO_YEARS: ReadonlySet<string> = new Set(['ielts', 'toefl', 'toeic', 'pte', 'duolingo', 'topik']);
const SOON_DAYS = 90;
/** Still studying after this many years is more likely an entry not looked at again. */
const LONG_STUDY_YEARS = 7;

const DAY = 86_400_000;
/** The last day a `YYYY-MM` or `YYYY-MM-DD` can mean. */
function lastDay(date: string): number | null {
  const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(date);
  if (!m) return null;
  return m[3] ? Date.UTC(+m[1]!, +m[2]! - 1, +m[3]) : Date.UTC(+m[1]!, +m[2]!, 0);
}

/** `resume` comes with what it inherits; `today` is a local day. */
export function staleIn(resume: Resume, today: string): StaleItem[] {
  const now = lastDay(today);
  if (now === null) return [];
  const out: StaleItem[] = [];
  const left = (date: string | null): number | null => {
    const end = date ? lastDay(date) : null;
    return end === null ? null : Math.round((end - now) / DAY);
  };
  const available = resume.jobIntention.availableFrom;
  if ((left(available) ?? 0) < 0) out.push({ kind: 'availablePast', name: '', date: available, target: { module: 'jobIntention', field: 'availableFrom' } });

  const visa = resume.workRights.visaExpiry;
  const visaLeft = left(visa);
  if (visaLeft !== null && visaLeft < SOON_DAYS) out.push({ kind: visaLeft < 0 ? 'visaPast' : 'visaSoon', name: resume.workRights.visaType, date: visa, target: { module: 'workRights', field: 'visaExpiry' } });

  resume.education.forEach((e, entry) => {
    const end = left(e.endDate);
    if (e.current && end !== null && end < 0) out.push({ kind: 'studyEnded', name: e.school, date: e.endDate!, target: { module: 'education', entry, field: 'endDate' } });
    else if (e.current && (left(e.startDate) ?? 0) < -LONG_STUDY_YEARS * 365) out.push({ kind: 'studyLong', name: e.school, date: e.startDate, target: { module: 'education', entry, field: 'endDate' } });
  });
  resume.certificates.forEach((c, entry) => {
    const days = left(c.expiryDate);
    if (days !== null && days < SOON_DAYS) out.push({ kind: days < 0 ? 'certificatePast' : 'certificateSoon', name: c.name, date: c.expiryDate, target: { module: 'certificates', entry, field: 'expiryDate' } });
  });
  resume.languages.forEach((l, entry) => {
    for (const x of l.tests) {
      if (!x.test || !TWO_YEARS.has(x.test) || !isLanguageTestCode(x.test) || (left(x.date) ?? 0) >= -730) continue;
      // A later sitting of the same test answers for the old one.
      if (l.tests.some((y) => y !== x && y.test === x.test && y.date > x.date)) continue;
      out.push({ kind: 'testOld', name: LANGUAGE_TEST_LABELS[x.test], date: x.date, target: { module: 'languages', entry, field: 'certificate' } });
    }
  });
  return out;
}
