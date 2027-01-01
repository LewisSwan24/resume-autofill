import { afterEach, describe, expect, it } from 'vitest';
import { intentDisplay } from '../../../src/drivers/execute';
import { planFill } from '../../../src/engine/plan';
import { resolveValue } from '../../../src/engine/values';
import { scanDocument } from '../../../src/engine/scan';
import { createSampleProfile, type Resume } from '../../../src/schema';

afterEach(() => document.body.replaceChildren());

type Rights = Partial<Resume['workRights']>;
/** What the plan would put in: the words, or the option picked from a list. */
const answer = (label: string, rights: Rights, options: string[] = ['Yes', 'No'], salary = false): string | null => {
  document.body.innerHTML = `<form><div><label for="b">${label}</label>${options.length ? `<select id="b"><option value="">Select...</option>${options.map((o) => `<option>${o}</option>`).join('')}</select>` : '<input id="b" type="text">'}</div></form>`;
  const { contexts, classifications } = scanDocument(document);
  const resume = structuredClone(createSampleProfile().resumes.find((r) => r.locale === 'en-AU')!);
  Object.assign(resume.workRights, rights);
  if (salary) Object.assign(resume.jobIntention, { salaryMin: 85000, salaryMax: null, salaryCurrency: 'AUD', salaryPeriod: 'year' });
  const step = planFill(contexts, classifications, resume, {}).steps[0];
  if (!step) return null;
  if (step.intent.kind !== 'choice') return intentDisplay(step.intent);
  const all = contexts[0]!.control.options!;
  const m = step.intent.match(all);
  return m.status === 'matched' ? all[m.index]!.label : null;
};

const BOTH = 'Do you have full legal working rights within Australia or New Zealand and do not require further visa sponsorship now or in the future?';

describe('two facts in one question', () => {
  const asked = (label: string, hasFullWorkRights: boolean | null, requiresSponsorship: boolean | null) => {
    const resume = structuredClone(createSampleProfile().resumes.find((r) => r.locale === 'en-AU')!);
    Object.assign(resume.workRights, { hasFullWorkRights, requiresSponsorship });
    return resolveValue('workRights.hasFullWorkRights', resume, 0, null, { askedAs: label })?.raw ?? null;
  };
  it('when pressed, a yes only when the resume says both, a no when it says one is missing, else nothing', () => {
    expect(asked(BOTH, true, false)).toBe(true);
    expect(asked(BOTH, true, true)).toBe(false);
    expect(asked(BOTH, false, null)).toBe(false);
    expect(asked(BOTH, true, null)).toBeNull();
    // One fact asked: the other says nothing about it.
    expect(asked('Do you have full working rights in Australia?', true, true)).toBe(true);
  });
  it('is never answered by the fill itself, nor for another country', () => {
    expect(answer(BOTH, { hasFullWorkRights: true, requiresSponsorship: false })).toBeNull();
    expect(asked('Do you have full working rights in Canada and do not require sponsorship?', true, false)).toBeNull();
  });
});

describe('work rights picked from a list', () => {
  const LIST = ['Australian Citizen', 'Permanent Resident / NZ Citizen', 'Valid Visa (No sponsorship required)', 'No/Restricted Working Rights'];
  const ASK = 'What are your current work rights in Australia?';
  it('a visa that needs no sponsor', () => {
    expect(answer(ASK, { status: 'graduate_visa', hasFullWorkRights: true, requiresSponsorship: false }, LIST)).toBe('Valid Visa (No sponsorship required)');
    expect(answer(ASK, { status: 'citizen' }, LIST)).toBe('Australian Citizen');
  });
  it('a plain yes or no to the same question still gets one', () => expect(answer(ASK, { hasFullWorkRights: true }, ['Yes', 'No'])).toBe('Yes'));
  it('nothing when a sponsor is needed, the resume does not say, or the hours are limited', () => {
    expect(answer(ASK, { status: 'graduate_visa', hasFullWorkRights: true, requiresSponsorship: true }, LIST)).toBeNull();
    expect(answer(ASK, { status: 'graduate_visa', hasFullWorkRights: null, requiresSponsorship: null }, LIST)).toBeNull();
    expect(answer(ASK, { status: 'student_visa', hasFullWorkRights: false, requiresSponsorship: false }, LIST)).not.toBe('Valid Visa (No sponsorship required)');
  });
});

it.each([
  ['What salary range are you seeking?', true],
  ['Asking Pay (Annual)', true],
  ['Expected salary', true],
  ['What salary range are you seeking? (Inclusive of superannuation)', false],
  ['Expected salary (including 11.5% super)', false],
])('pay with super counted in is not the figure in the resume: %s', (label, known) => {
  const said = answer(label, {}, [], true);
  if (known) expect(said ?? '').toMatch(/85,?000/);
  else expect(said).toBeNull();
});
