// "What are your salary expectations?" in one box: the resume's range written out, with its currency and period.
import { afterEach, describe, expect, it } from 'vitest';
import { FILL_THRESHOLD } from '../../../src/engine/classify';
import { FIELD_DEPS } from '../../../src/engine/fieldDeps';
import { scanDocument } from '../../../src/engine/scan';
import type { Control } from '../../../src/engine/types';
import { resolveValue, toIntent } from '../../../src/engine/values';
import { ResumeSchema, type Resume } from '../../../src/schema';
import { getFieldKeyDef } from '../../../src/schema/fieldKeys';

afterEach(() => {
  document.body.innerHTML = '';
});

const resume = (locale: Resume['locale'], jobIntention: Record<string, unknown>): Resume =>
  ResumeSchema.parse({ id: 'r', title: 'R', locale, jobIntention });
const text = (r: Resume) => resolveValue('jobIntention.salaryRange', r, 0, null)?.raw ?? null;
const classified = (label: string, control = '<input id="a">') => {
  document.body.innerHTML = `<div><label for="a">${label}</label>${control}</div>`;
  const [c] = scanDocument(document).classifications;
  return c ? { key: c.fieldKey, fills: c.confidence >= FILL_THRESHOLD } : null;
};

describe('a box asking for the salary expected, as a range', () => {
  it.each(['Salary expectations', 'What are your salary expectations?', 'Expected salary range', 'Compensation expectations', '期望薪资范围', '薪资要求'])(
    '"%s" is the whole range, sure enough to fill',
    (label) => {
      expect(classified(label)).toEqual({ key: 'jobIntention.salaryRange', fills: true });
    },
  );

  it('leaves a box asking for one figure to the figure', () => {
    expect(classified('Expected salary')?.key).toBe('jobIntention.salaryMin');
    expect(classified('Maximum salary')?.key).toBe('jobIntention.salaryMax');
    expect(classified('期望薪资')?.key).toBe('jobIntention.salaryMin');
  });
});

describe('the range written out', () => {
  it('in English, with the currency, thousands marked and the period', () => {
    expect(text(resume('en-AU', { salaryMin: 90000, salaryMax: 110000, salaryCurrency: 'AUD', salaryPeriod: 'year' }))).toBe('AUD 90,000-110,000 per year');
    expect(text(resume('en-AU', { salaryMin: 7500, salaryMax: null, salaryCurrency: 'USD', salaryPeriod: 'month' }))).toBe('USD 7,500 per month');
    expect(text(resume('en-AU', { salaryMin: null, salaryMax: 110000, salaryCurrency: null, salaryPeriod: null }))).toBe('Up to 110,000');
  });

  it('in Chinese, as a Chinese form writes it', () => {
    expect(text(resume('zh-CN', { salaryMin: 15000, salaryMax: 20000, salaryCurrency: 'CNY', salaryPeriod: 'month' }))).toBe('15000-20000 元/月');
    expect(text(resume('zh-CN', { salaryMin: 300000, salaryMax: 300000, salaryCurrency: 'AUD', salaryPeriod: 'year' }))).toBe('300000 澳元/年');
    expect(text(resume('zh-CN', { salaryMin: null, salaryMax: 20000, salaryCurrency: null, salaryPeriod: 'month' }))).toBe('最高 20000/月');
  });

  it('is nothing without a figure', () => {
    expect(text(resume('en-AU', { salaryCurrency: 'AUD', salaryPeriod: 'year' }))).toBeNull();
  });

  it('is worked out from the four salary fields and nothing else', () => {
    expect(FIELD_DEPS['jobIntention.salaryRange']).toEqual([
      'jobIntention.salaryMin',
      'jobIntention.salaryMax',
      'jobIntention.salaryCurrency',
      'jobIntention.salaryPeriod',
    ]);
  });
});

describe('where it goes', () => {
  const def = getFieldKeyDef('jobIntention.salaryRange')!;
  const control = (html: string, kind: Control['kind']): Control => {
    document.body.innerHTML = html;
    return { id: 'c', el: document.body.firstElementChild as HTMLElement, kind, lib: 'native' };
  };

  it('into a text box, and never into a box that takes only a number or a list of bands', () => {
    expect(toIntent(def, 'AUD 90,000-110,000 per year', control('<input>', 'text'), 'en-AU', {})).toEqual({ kind: 'text', text: 'AUD 90,000-110,000 per year' });
    expect(toIntent(def, 'AUD 90,000-110,000 per year', control('<input type="number">', 'text'), 'en-AU', {})).toBeNull();
    expect(toIntent(def, 'AUD 90,000-110,000 per year', control('<select><option>$80k-$100k</option></select>', 'select'), 'en-AU', {})).toBeNull();
  });
});
