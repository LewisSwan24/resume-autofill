// Over all the jobs the applicant kept: what they ask for most, whether the resume says it, and which jobs not sent yet
// the resume covers best. Counted from the job texts on this device. Pure.
import type { Resume } from '../schema';
import type { ApplicationRecord } from '../tracker/schema';
import { analyzeResumeAgainstJd, saidBy } from './analyzer';
import { findKeywords, namesFor } from './keywords';

/** The latest ones: tastes change, and each text takes a while to read. */
export const DEMAND_JOBS_MAX = 40;
/** Below this, a count says little. */
export const DEMAND_JOBS_MIN = 3;

export interface Wanted {
  name: string;
  jobs: number;
  /** The resume says it. */
  has: boolean;
}

export interface Covered {
  id: string;
  hit: number;
  total: number;
}

export interface Demand {
  /** How many jobs were read. */
  jobs: number;
  wanted: Wanted[];
  /** Not sent yet, the best covered first. */
  open: Covered[];
}

export function demandOf(records: readonly ApplicationRecord[], resume: Resume): Demand {
  const read = records
    .filter((r) => (r.job?.text.length ?? 0) > 80)
    .sort((a, b) => b.openedAt - a.openedAt)
    .slice(0, DEMAND_JOBS_MAX);
  const counts = new Map<string, { name: string; jobs: Set<string> }>();
  for (const r of read) {
    for (const word of findKeywords(r.job!.text, 20)) {
      // One skill under several names is one skill.
      const key = [...namesFor(word)].map((n) => n.toLowerCase()).sort()[0]!;
      const one = counts.get(key) ?? { name: word, jobs: new Set<string>() };
      one.jobs.add(r.id);
      counts.set(key, one);
    }
  }
  const text = saidBy(resume);
  const wanted = [...counts.values()]
    .filter((c) => c.jobs.size >= 2)
    .map((c) => ({ name: c.name, jobs: c.jobs.size, has: text(c.name) }))
    .sort((a, b) => b.jobs - a.jobs || Number(a.has) - Number(b.has))
    .slice(0, 30);
  const open = read
    .filter((r) => r.status === 'wish' || r.status === 'filling')
    .map((r) => {
      const match = analyzeResumeAgainstJd(resume, r.job!.text, { role: r.position });
      return { id: r.id, hit: match.matchedKeywords.length, total: match.totalKeywords };
    })
    .filter((c) => c.total >= 4)
    .sort((a, b) => b.hit / b.total - a.hit / a.total || b.total - a.total)
    .slice(0, 8);
  return { jobs: read.length, wanted, open };
}
