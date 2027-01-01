// 「留一份答案」 leaves out where somebody can be called or found, unless the applicant ticks it.
import { describe, expect, it } from 'vitest';
import type { FieldReport } from '../../../src/engine/types';
import { rowsToKeep, sentRows } from '../../../src/tracker/sent';

const field = (label: string, fieldKey: string | null): FieldReport => ({ fieldId: label, frameId: 0, label, fieldKey, outcome: 'filled' }) as unknown as FieldReport;
const FIELDS = [
  field('姓名', 'basics.fullName'), field('手机号码', 'contact.phone'), field('现居住地址', 'contact.addressFull'), field('紧急联系人电话', 'emergencyContact.phone'),
  field('邮箱', 'contact.email'), field('家长联系电话', null), field('Home address', null), field('为什么选择我们', null), field('Email address', null),
];

describe('keeping a copy of the answers', () => {
  it('leaves phone numbers and addresses out by default', () => {
    expect(rowsToKeep(FIELDS).map((f) => f.label)).toEqual(['姓名', '邮箱', '为什么选择我们', 'Email address']);
  });
  it('keeps them when asked to', () => {
    expect(rowsToKeep(FIELDS, true)).toHaveLength(FIELDS.length);
    const values = FIELDS.map((f) => ({ frameId: 0, fieldId: f.fieldId, value: 'x' }));
    expect(sentRows(FIELDS, values)).toHaveLength(4);
    expect(sentRows(FIELDS, values, true)).toHaveLength(FIELDS.length);
  });
});
