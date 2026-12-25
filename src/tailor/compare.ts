// The jobs not applied for yet, side by side: how long is left, which of the job's conditions the resume does not meet or
// does not mention, and which papers are missing. Facts only; whether to apply is for the applicant. Pure.
import { resumeOfRecord } from '../letters/recordResume';
import type { Profile } from '../schema';
import { wallClock } from '../tracker/events';
import { toApply } from '../tracker/queue';
import type { ApplicationRecord } from '../tracker/schema';
import { conditionsOf, papersOf, type Condition, type PaperId } from './conditions';

export interface Compared {
  record: ApplicationRecord;
  /** Whole days to the deadline: 0 is today. Null with none noted. */
  days: number | null;
  /** Required, and the resume says otherwise. */
  short: Condition[];
  /** Required, and the resume says nothing about it. */
  unsaid: Condition[];
  met: number;
  papers: PaperId[];
  /** The job's text was not kept, so there is nothing to compare with. */
  noText: boolean;
}

const daysBetween = (from: string, to: string): number => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

export function compareToApply(records: readonly ApplicationRecord[], profile: Profile, wall: string = wallClock()): Compared[] {
  const today = wall.slice(0, 10);
  return toApply(records, undefined, wall).map((record) => {
    const resume = resumeOfRecord(profile, record);
    const text = record.job?.text ?? '';
    const conditions = resume && text ? conditionsOf(text, resume, today).filter((c) => !c.soft) : [];
    return {
      record,
      days: record.deadline ? daysBetween(today, record.deadline.date) : null,
      short: conditions.filter((c) => c.state === 'short'),
      unsaid: conditions.filter((c) => c.state === 'unknown'),
      met: conditions.filter((c) => c.state === 'met').length,
      papers: resume && text ? papersOf(text, resume).filter((p) => !p.ready).map((p) => p.id) : [],
      noText: !text.trim(),
    };
  });
}
