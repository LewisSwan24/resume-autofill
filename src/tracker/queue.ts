// What to apply to next: the jobs put on the list and not sent yet, the nearest deadline first. Pure.
import { wallClock } from './events';
import type { ApplicationRecord } from './schema';

const due = (r: ApplicationRecord): string => (r.deadline ? `${r.deadline.date}T${r.deadline.time ?? '23:59'}` : '9999');

/** `except`: the one already open. Forms past their deadline are left out. */
export function toApply(records: readonly ApplicationRecord[], except?: string, wall: string = wallClock()): ApplicationRecord[] {
  return records
    .filter((r) => (r.status === 'wish' || r.status === 'filling') && /^https?:/i.test(r.url) && r.id !== except && due(r) >= wall)
    // Begun ones before new ones on the same day: they are nearly done.
    .sort((a, b) => due(a).localeCompare(due(b)) || Number(a.status === 'wish') - Number(b.status === 'wish') || a.createdAt - b.createdAt);
}
