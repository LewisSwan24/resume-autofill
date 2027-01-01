import { describe, expect, it } from 'vitest';
import { sameKind } from '../../../src/engine/labelKind';

describe('a label only like one that is known', () => {
  it.each([
    ['degree start', 'degree'],
    ['telephone', 'telephone type'],
    ['university email', 'university'],
    ['address', 'email address'],
    ['退伍时间', '获奖时间'],
    ['when did you leave', 'why did you leave'],
    ['employer', 'employer type'],
  ])('is no match for another kind of thing: %s, %s', (label, known) => {
    expect(sameKind(label, known)).toBe(false);
  });
  it.each([
    ['毕业的时间', '毕业时间'],
    ['graduation date', 'date of graduation'],
    ['your mobile number', 'mobile number'],
    ['所在学校', '学校'],
    ['start', 'start date'],
    ['when did you start', 'start date'],
  ])('is one for the same kind: %s, %s', (label, known) => {
    expect(sameKind(label, known)).toBe(true);
  });
});
