// An offer has been taken: who else is still waiting to hear from the applicant, and what to tell each of them. Pure.
import { hasEnded } from './ending';
import type { ApplicationRecord } from './schema';

export interface StillOpen {
  record: ApplicationRecord;
  /** Turning down an offer, or leaving a process; null where nothing was handed in, so that nobody has to be told. */
  tell: 'decline' | 'withdraw' | null;
}

export interface AfterAccept {
  accepted: ApplicationRecord;
  others: StillOpen[];
}

/** Null until an offer is marked as taken, and when nothing else is open. */
export function afterAccept(records: readonly ApplicationRecord[]): AfterAccept | null {
  // Marked as closed once the offer is taken: it is still the one that was taken.
  const accepted = records.filter((r) => r.offer?.accepted && r.outcome !== 'rejected' && r.outcome !== 'withdrawn').sort((a, b) => b.offer!.updatedAt - a.offer!.updatedAt)[0];
  if (!accepted) return null;
  const rank = { decline: 0, withdraw: 1 } as const;
  const others = records
    .filter((r) => r.id !== accepted.id && !hasEnded(r) && !r.offer?.accepted)
    .map((record): StillOpen => {
      if (record.offer || record.outcome === 'offer') return { record, tell: 'decline' };
      return { record, tell: record.status === 'submitted' || record.status === 'interview' ? 'withdraw' : null };
    })
    // An offer that is waiting comes first, then who is in the middle of interviews.
    .sort((a, b) => (a.tell ? rank[a.tell] : 2) - (b.tell ? rank[b.tell] : 2) || Number(b.record.status === 'interview') - Number(a.record.status === 'interview') || b.record.updatedAt - a.record.updatedAt);
  return others.length > 0 ? { accepted, others } : null;
}
