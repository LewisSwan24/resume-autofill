// Forms filled and not sent yet whose resume has been changed since: they still hold what it said before. Worked out from
// the earlier versions that are kept anyway; nothing more is stored. Pure.
import { compareResumes, type Change, type CompareWords } from '../editor/compare';
import type { Resume } from '../schema';
import type { ResumeVersion } from '../storage/versions';
import type { ApplicationRecord } from './schema';
import { shownChanges, versionUsed } from './sentVersion';

export const REFILL_DAYS = 30;
export interface ToRefill {
  record: ApplicationRecord;
  /** When it was filled. */
  at: number;
  changes: Change[];
}

export function toRefill(records: readonly ApplicationRecord[], resumes: readonly Resume[], versions: readonly ResumeVersion[], words: CompareWords, now: number): ToRefill[] {
  return records
    .filter((r) => r.status === 'filling' && !(r.log ?? []).some((l) => l.status === 'submitted'))
    .flatMap((record): ToRefill[] => {
      const used = versionUsed(record, resumes, versions);
      if (used?.state !== 'changed' || now - used.at > REFILL_DAYS * 86_400_000) return [];
      const changes = shownChanges(compareResumes(used.now, used.then, words)).filter((c) => c.kind !== 'order');
      return changes.length > 0 ? [{ record, at: used.at, changes }] : [];
    })
    .sort((a, b) => b.at - a.at);
}
