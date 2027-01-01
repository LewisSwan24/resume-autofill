import { describe, expect, it } from 'vitest';
import { afterAccept } from '../../../src/tracker/afterAccept';
import { ApplicationRecordSchema, type ApplicationRecord } from '../../../src/tracker/schema';

const rec = (id: string, over: Record<string, unknown>): ApplicationRecord =>
  ApplicationRecordSchema.parse({ id, url: `https://jobs.example/${id}`, host: 'jobs.example', title: '', company: id, companyGuessed: false, position: '', status: 'submitted', remind: false, notes: '', createdAt: 1, statusAt: 1, openedAt: 1, updatedAt: 1, history: [], ...over });
const taken = { currency: 'AUD', period: 'year', base: 80000, accepted: true, updatedAt: 1 };

describe('afterAccept', () => {
  it.each(['interview', 'closed'])('lists who is still waiting when the taken one is %s', (status) => {
    const found = afterAccept([rec('taken', { status, outcome: 'offer', offer: taken }), rec('waiting', {}), rec('over', { status: 'closed', outcome: 'rejected' })]);
    expect([found?.accepted.id, found?.others.map((o) => [o.record.id, o.tell])]).toEqual(['taken', [['waiting', 'withdraw']]]);
  });

  it('says nothing for an offer that was turned down after all', () => {
    expect(afterAccept([rec('taken', { status: 'closed', outcome: 'withdrawn', offer: taken }), rec('waiting', {})])).toBeNull();
  });
});
