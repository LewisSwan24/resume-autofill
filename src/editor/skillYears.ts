// How long the resume shows each skill in use: the months of the jobs and projects that name it, counted once where they
// overlap. "How many years of SQL?" is on many forms, and the dates to answer it are already there. Pure.
import type { Resume } from '../schema';
import { mentions } from '../tailor/keywords';

export interface SkillUse {
  /** Its place among the resume's skills. */
  index: number;
  name: string;
  /** What the applicant wrote, if anything. */
  stated: number | null;
  months: number;
  /** The jobs and projects that name it. */
  where: string[];
}

type Span = [number, number];

const monthNumber = (date: string | null | undefined): number | null => {
  const m = /^(\d{4})-(\d{2})/.exec(date ?? '');
  return m ? Number(m[1]) * 12 + Number(m[2]) - 1 : null;
};

/** Both months counted, as someone counts them. Null without a start, or without an end that is not now. */
function spanOf(entry: { startDate: string | null; endDate: string | null; current: boolean }, now: number): Span | null {
  const start = monthNumber(entry.startDate);
  const end = entry.current ? now : monthNumber(entry.endDate);
  if (start === null || end === null || end < start || start > now) return null;
  return [start, Math.min(end, now)];
}

/** Months covered by any of them: two jobs in one month are one month. */
export function monthsCovered(spans: readonly Span[]): number {
  let total = 0;
  let reached = -Infinity;
  for (const [from, to] of [...spans].sort((a, b) => a[0] - b[0])) {
    const start = Math.max(from, reached + 1);
    if (to >= start) total += to - start + 1;
    reached = Math.max(reached, to);
  }
  return total;
}

export function skillUse(resume: Pick<Resume, 'skills' | 'work' | 'projects'>, today: Date): SkillUse[] {
  const now = today.getFullYear() * 12 + today.getMonth();
  const entries = [
    ...resume.work.map((w) => ({ span: spanOf(w, now), where: w.company.trim() || w.position.trim(), text: `${w.position}\n${w.description}` })),
    ...resume.projects.map((p) => ({ span: spanOf(p, now), where: p.name.trim(), text: `${p.name}\n${p.tools ?? ''}\n${p.description}` })),
  ];
  return resume.skills.flatMap((s, index) => {
    const name = s.name.trim();
    if (!name) return [];
    const named = entries.filter((e) => e.span !== null && mentions(e.text, name));
    return [{ index, name, stated: s.years, months: monthsCovered(named.map((e) => e.span!)), where: [...new Set(named.map((e) => e.where).filter(Boolean))] }];
  });
}

/** Whole years only: what is rounded down never says more than the dates do. */
export const wholeYears = (months: number): number => Math.floor(months / 12);

/** A skill whose written years go well past what the dates show, which someone may ask about. */
export const saysMore = (use: SkillUse): boolean => use.stated !== null && use.months > 0 && use.stated * 12 - use.months >= 12;
