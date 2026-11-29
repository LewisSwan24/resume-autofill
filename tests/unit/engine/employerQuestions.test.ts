// Wordings seen on real application pages: a preferred name asked as a whole sentence, "are you currently employed by
// <the company>", and a question about restrictions from an employer that the resume has no answer for.
import { afterEach, describe, expect, it } from 'vitest';
import { resolveValue } from '../../../src/engine/values';
import { FIELD_DEPS } from '../../../src/engine/fieldDeps';
import { scanDocument } from '../../../src/engine/scan';
import { ResumeSchema, type Resume } from '../../../src/schema';

afterEach(() => {
  document.body.innerHTML = '';
});

const resume = (questions: Record<string, unknown>): Resume =>
  ResumeSchema.parse({ id: 'e', title: 'E', locale: 'en-AU', questions });
const keys = (html: string) => {
  document.body.innerHTML = html;
  return scanDocument(document).classifications.map((c) => c.fieldKey);
};
const yesNo = (question: string, name: string) => `<fieldset><legend>${question}</legend>
  <label><input type="radio" name="${name}" value="true">Yes</label><label><input type="radio" name="${name}" value="false">No</label>
</fieldset>`;

describe('a preferred name asked as a sentence', () => {
  it('is the preferred name', () => {
    expect(keys(`<div><label for="p">What's the name you'd prefer us to use throughout the interview process?</label><input id="p"></div>`))
      .toEqual(['basics.preferredName']);
    expect(keys(`<div><label for="p">What name would you prefer us to use?</label><input id="p"></div>`)).toEqual(['basics.preferredName']);
  });
});

describe('"are you currently employed by" the company', () => {
  it('is found on the page, apart from having worked there before and from being employed at all', () => {
    expect(keys(yesNo('Are you currently employed by Quillon Pumps?', 'a'))).toEqual(['questions.employedHereNow']);
    expect(keys(`<div><label for="s">Are you currently employed by us?</label><select id="s"><option>Yes</option><option>No</option></select></div>`))
      .toEqual(['questions.employedHereNow']);
    expect(keys(yesNo('Are you currently employed?', 'b'))).not.toContain('questions.employedHereNow');
    expect(keys(yesNo('Have you worked for us before?', 'c'))).toEqual(['questions.workedHereBefore']);
  });

  it('is answered No only for someone who has never worked there, and left for the applicant otherwise', () => {
    expect(resolveValue('questions.employedHereNow', resume({ workedHereBefore: false }), 0, null)?.raw).toBe(false);
    expect(resolveValue('questions.employedHereNow', resume({ workedHereBefore: true }), 0, null)).toBeNull();
    expect(resolveValue('questions.employedHereNow', resume({}), 0, null)).toBeNull();
    expect(FIELD_DEPS['questions.employedHereNow']).toEqual(['questions.workedHereBefore']);
  });
});

describe('restrictions from an employer', () => {
  it('are left for the applicant, not read as having worked there', () => {
    const found = keys(yesNo('Are you subject to any employment agreements and/or post-employment restrictions with your current employer or a past employer?', 'r'));
    expect(found).not.toContain('questions.workedHereBefore');
    expect(found).not.toContain('questions.employedHereNow');
    expect(found.filter((k) => k !== null)).toEqual([]);
  });
});
