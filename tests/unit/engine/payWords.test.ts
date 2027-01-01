// Expected pay in the words forms use, and in the period they ask for.
import { afterEach, expect, it } from 'vitest';
import { intentDisplay } from '../../../src/drivers/execute';
import { planFill } from '../../../src/engine/plan';
import { scanDocument } from '../../../src/engine/scan';
import { createSampleProfile } from '../../../src/schema/samples';

afterEach(() => document.body.replaceChildren());

const answer = (label: string, name = 'b', locale: 'zh-CN' | 'en-AU' = 'en-AU') => {
  document.body.innerHTML = `<form><div><label for="${name}">${label}</label><input id="${name}" name="${name}" type="text"></div></form>`;
  const { contexts, classifications } = scanDocument(document);
  const resume = structuredClone(createSampleProfile().resumes.find((r) => r.locale === locale)!);
  Object.assign(resume.jobIntention, locale === 'zh-CN' ? { salaryMin: 15000, salaryMax: null, salaryCurrency: 'CNY', salaryPeriod: 'month' } : { salaryMin: 85000, salaryMax: 95000, salaryCurrency: 'AUD', salaryPeriod: 'year' });
  const plan = planFill(contexts, classifications, resume, {});
  return plan.steps[0] ? intentDisplay(plan.steps[0].intent) : null;
};

it.each(['Desired Pay', 'Expected pay', 'What are your pay expectations?', 'Desired compensation'])('%s takes what the resume says of pay', (label) => expect(answer(label)).toContain('85,000'));
it('the page’s own name for the box, a span, does not make "Expected salary" a doubt', () => expect(answer('Expected salary* (required)', 'salary_expectations')).toMatch(/85/));
it('a year or a month in brackets sets the period', () => {
  expect(answer('要求待遇（年）', 'b', 'zh-CN')).toBe('180000');
  expect(answer('要求待遇（月）', 'b', 'zh-CN')).toBe('15000');
});
it.each(['Pay frequency', 'Desired pay frequency', 'Hourly pay rate', 'Payslip number', 'How did you pay for your studies?', 'Expected pay (USD per hour)', 'Current pay'])('%s is another question', (label) => expect(answer(label) ?? '').not.toMatch(/85/));
it('what is left after tax is another figure', () => expect(answer('期望薪资（税后）', 'b', 'zh-CN')).toBeNull());
