// The phone number an application was filled with, when no copy of the answers has it.
import { expect, it } from 'vitest';
import { createSampleProfile, type Resume } from '../../../src/schema';
import { oldContacts } from '../../../src/tracker/oldContact';
import { ApplicationRecordSchema } from '../../../src/tracker/schema';

const sample = createSampleProfile().resumes[0]!;
const resume = (phone: string, email = 'a@example.com'): Resume => ({ ...sample, contact: { ...sample.contact, phone, email } });
const record = (over: object = {}) => ApplicationRecordSchema.parse({ id: 'r', url: 'https://jobs.example.com/a', host: 'jobs.example.com', company: '北辰海洋科技', position: '后端', status: 'submitted', statusAt: 1, createdAt: 1, openedAt: 1, updatedAt: 1, ...over });
const sent = (label: string, value: string) => ({ sent: { rows: [{ label, value }], updatedAt: 1 } });
const found = (over: object, then: Resume | null, now = resume('13911114444')) => oldContacts([record(over)], [now], () => then).map((o) => o.old);

it('comes from the resume of that day', () => {
  expect(found({}, resume('13822223333'))).toEqual([[{ kind: 'phone', value: '13822223333' }]]);
  expect(found(sent('期望月薪', '1'), resume('13822223333', 'old@example.com'))).toEqual([[{ kind: 'email', value: 'old@example.com' }, { kind: 'phone', value: '13822223333' }]]);
});
it('says nothing where it is the same, not known, closed, or where the form was seen to hold the new one', () => {
  expect(found({}, resume('+86 139 1111 4444'))).toEqual([]);
  expect(found({}, null)).toEqual([]);
  expect(found({ status: 'closed' }, resume('13822223333'))).toEqual([]);
  expect(found(sent('手机', '13911114444'), resume('13822223333'))).toEqual([]);
});
