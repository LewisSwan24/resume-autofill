// Limits a page states in words: how long an answer, how large a file, how many jobs at one company, how much notice.
import { describe, expect, it } from 'vitest';
import { limitInLabel } from '../../../src/answers/limit';
import { limitsIn } from '../../../src/drivers/native/fileLimits';
import { companyRule } from '../../../src/tracker/companyLimit';
import { readNotice } from '../../../src/tracker/noticeDays';
import { readAsked } from '../../../src/interview/asked';

const KB = 1024;

describe('how long an answer may be', () => {
  it.each([
    ['自我评价（1,000字以内）', 1000],
    ['Cover letter (1,500 characters max)', 1500],
    ['Up to 2,000 characters', 2000],
    ['不少于300字，不超过800字', 800],
  ])('reads %s', (label, max) => expect(limitInLabel(label)).toEqual({ max, unit: 'chars' }));

  it.each(['自我评价（300字以上）', '300字起', 'Minimum 200 words'])('takes no floor for a limit: %s', (label) => expect(limitInLabel(label)).toBeNull());
});

describe('how large a file may be', () => {
  it('takes "no larger than" for a ceiling', () => {
    expect(limitsIn('At least 300 x 400 pixels, no larger than 500KB')).toEqual({ maxBytes: 500 * KB });
    expect(limitsIn('Photo must not be larger than 200KB')).toEqual({ maxBytes: 200 * KB });
    expect(limitsIn('Must be larger than 20KB')).toEqual({ minBytes: 20 * KB });
  });

  it('reads 宽 and 高 set apart, and the pixels of a 2寸 photo', () => {
    expect(limitsIn('大小 20KB-200KB，宽 295 高 413 像素').pixels).toEqual({ width: 295, height: 413 });
    expect(limitsIn('2寸照片（413×626）').pixels).toEqual({ width: 413, height: 626 });
  });
});

it('reads one application per year as one', () => {
  expect(companyRule('Candidates can only submit one application per year').most?.n).toBe(1);
  expect(companyRule('We have 3 roles open and 2 offices.')).toEqual({});
});

it.each([
  ["30 days' written notice", { n: 30, unit: 'day' }],
  ['半个月', { n: 15, unit: 'day' }],
  ['立即到岗', { n: 0, unit: 'day' }],
  ['4 weeks', { n: 4, unit: 'week' }],
])('reads the notice in %s', (said, notice) => expect(readNotice(said)).toEqual(notice));

it('cuts numbered questions pasted on one line', () => {
  expect(readAsked('1.TCP和UDP的区别 2.HTTP状态码 3.进程和线程').map((a) => a.question)).toEqual(['TCP和UDP的区别', 'HTTP状态码', '进程和线程']);
  expect(readAsked('What is 3.5 times 2? 7')).toHaveLength(1);
});
