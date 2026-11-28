// A salary box that says per year or per month gets the resume's figure in that period, not the figure as kept.
import { describe, expect, it } from 'vitest';
import { FILL_THRESHOLD } from '../../../src/engine/classify';
import { scanDocument } from '../../../src/engine/scan';
import { resolveValue } from '../../../src/engine/values';
import { createSampleProfile, type Resume } from '../../../src/schema';

const base = createSampleProfile().resumes.find((r) => r.id === 'sample-zh')!;

function withSalary(min: number | null, max: number | null, period: Resume['jobIntention']['salaryPeriod']): Resume {
  const r = structuredClone(base);
  r.jobIntention.salaryMin = min;
  r.jobIntention.salaryMax = max;
  r.jobIntention.salaryPeriod = period;
  return r;
}

const asked = (r: Resume, key: 'jobIntention.salaryMin' | 'jobIntention.salaryMax', label: string) =>
  resolveValue(key, r, 0, 'jobIntention', { askedAs: label })?.raw;

describe('a monthly figure asked per year', () => {
  const r = withSalary(15000, 20000, 'month');
  it.each(['期望年薪', '要求待遇（年）', '要求待遇(年)', 'Annual salary expectation', 'Expected salary (per annum)', 'Salary expectation p.a.'])(
    '"%s" gets twelve months of it',
    (label) => {
      expect(asked(r, 'jobIntention.salaryMin', label)).toBe(180000);
    },
  );
  it('the top of the range too', () => {
    expect(asked(r, 'jobIntention.salaryMax', '期望年薪上限')).toBe(240000);
  });
  it.each(['期望薪资', '期望月薪', 'Expected salary', 'Monthly salary expectation'])('"%s" gets the figure as kept', (label) => {
    expect(asked(r, 'jobIntention.salaryMin', label)).toBe(15000);
  });
});

describe('a yearly figure asked per month', () => {
  const r = withSalary(120000, null, 'year');
  it.each(['期望月薪', '要求待遇（月）', 'Expected monthly salary', 'Salary per month'])('"%s" gets a twelfth of it', (label) => {
    expect(asked(r, 'jobIntention.salaryMin', label)).toBe(10000);
  });
  it('a twelfth that is not whole is rounded', () => {
    expect(asked(withSalary(100000, null, 'year'), 'jobIntention.salaryMin', '期望月薪')).toBe(8333);
  });
  it.each(['期望年薪', 'Expected salary'])('"%s" gets the figure as kept', (label) => {
    expect(asked(r, 'jobIntention.salaryMin', label)).toBe(120000);
  });
});

describe('a figure whose period the resume does not say', () => {
  it('goes in as kept, whatever the box asks', () => {
    const r = withSalary(15000, null, null);
    expect(asked(r, 'jobIntention.salaryMin', '期望年薪')).toBe(15000);
    expect(asked(r, 'jobIntention.salaryMin', '期望月薪')).toBe(15000);
  });
});

describe('no figure', () => {
  it('stays unanswered', () => {
    expect(asked(withSalary(null, null, 'month'), 'jobIntention.salaryMin', '期望年薪')).toBeUndefined();
  });
});

describe('Feishu’s 要求待遇 boxes', () => {
  it.each(['要求待遇（年）', '要求待遇', '要求待遇（月）'])('"%s" is the expected salary', (label) => {
    document.body.innerHTML = `<form><div class="field"><label for="q">${label}</label><input id="q" type="text"></div></form>`;
    const c = scanDocument(document).classifications[0]!;
    expect(c.fieldKey).toBe('jobIntention.salaryMin');
    expect(c.confidence).toBeGreaterThanOrEqual(FILL_THRESHOLD);
  });
});
