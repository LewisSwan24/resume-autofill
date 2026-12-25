// Order of the application list and table.
import { APPLICATION_STATUSES, agendaOf, type ApplicationRecord } from '../../../src/tracker';
import { nameOf } from './labels';

export type SortKey = 'opened' | 'company' | 'position' | 'status' | 'deadline' | 'next' | 'updated';
export interface Sort {
  key: SortKey;
  down: boolean;
}

/** Newest first where the column is a moment, soonest or A first elsewhere. */
export const naturalSort = (key: SortKey): Sort => ({ key, down: key === 'opened' || key === 'updated' });

const LAST = '9999';
const nextOf = (r: ApplicationRecord): string => {
  const item = agendaOf([r]).find((i) => !i.past);
  return item ? `${item.date}T${item.time ?? '23:59'}` : LAST;
};

export function sortRecords(records: readonly ApplicationRecord[], sort: Sort): ApplicationRecord[] {
  const text = new Intl.Collator('zh-CN', { numeric: true, sensitivity: 'base' });
  const by: Record<SortKey, (a: ApplicationRecord, b: ApplicationRecord) => number> = {
    opened: (a, b) => a.openedAt - b.openedAt,
    updated: (a, b) => a.updatedAt - b.updatedAt,
    company: (a, b) => text.compare(nameOf(a), nameOf(b)),
    position: (a, b) => text.compare(a.position, b.position),
    status: (a, b) => APPLICATION_STATUSES.indexOf(a.status) - APPLICATION_STATUSES.indexOf(b.status),
    deadline: (a, b) => (a.deadline?.date ?? LAST).localeCompare(b.deadline?.date ?? LAST),
    next: (a, b) => nextOf(a).localeCompare(nextOf(b)),
  };
  // Rows with nothing in the column stay at the end whichever way it is sorted.
  const empty = (r: ApplicationRecord) =>
    (sort.key === 'deadline' && !r.deadline) || (sort.key === 'next' && nextOf(r) === LAST) || (sort.key === 'position' && r.position === '');
  return [...records].sort((a, b) => Number(empty(a)) - Number(empty(b)) || (sort.down ? -1 : 1) * by[sort.key](a, b) || b.openedAt - a.openedAt);
}
