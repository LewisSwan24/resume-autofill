import { expect, it } from 'vitest';
import { nextOf } from '../../../src/tracker';
import { readRecord } from '../../../src/tracker/schema';

it('says what comes next before what is over and unanswered', () => {
  const rec = readRecord({
    id: 'a', url: 'https://one.example/1', host: 'one.example', company: 'Alpha', status: 'interview', statusAt: 1, createdAt: 1, openedAt: 1, updatedAt: 1,
    events: [{ id: 'e1', kind: 'test', date: '2026-12-25', time: '10:00' }, { id: 'e2', kind: 'interview', date: '2026-12-28', time: '14:30' }],
  })!;
  expect(nextOf(rec, '2026-12-27T09:00')?.eventId).toBe('e2');
  expect(nextOf(rec, '2026-12-29T09:00')?.eventId).toBe('e1');
});
