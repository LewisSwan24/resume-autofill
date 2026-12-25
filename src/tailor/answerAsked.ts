// A condition of a job that one tap answers: "Your resume does not say" whether the applicant can travel, so they say it
// here and every later form has it too. Pure.
import { setByPath, updateResume } from '../editor/mutations';
import type { Profile } from '../schema';
import type { Condition } from './conditions';

export type AnswerValue = boolean | number | null;
export interface Answerable {
  path: string;
  type: 'bool' | 'number';
  max: number;
}

/** Where the answer to a condition is kept, or null when it takes more than a yes or a number. */
export function answerableAt(c: Pick<Condition, 'kind' | 'asked'>): Answerable | null {
  switch (c.kind) {
    case 'arrangement':
      return { path: `questions.${c.asked}`, type: 'bool', max: 0 };
    case 'sponsorship':
      return { path: 'workRights.requiresSponsorship', type: 'bool', max: 0 };
    case 'days':
      return { path: 'questions.internshipDaysPerWeek', type: 'number', max: 7 };
    case 'length':
      return { path: 'questions.internshipMonths', type: 'number', max: 36 };
    case 'certificate':
      return c.asked.startsWith('驾驶证') ? { path: 'questions.driversLicence', type: 'bool', max: 0 } : null;
    default:
      return null;
  }
}

/** Kept in the resume the version was made from: it is about the applicant, not about one job. */
export function withAnswer(profile: Profile, resumeId: string, path: string, value: AnswerValue): Profile {
  const byId = new Map(profile.resumes.map((r) => [r.id, r]));
  let id = resumeId;
  const seen = new Set<string>();
  for (let base = byId.get(id)?.variantOf; base && byId.has(base) && !seen.has(base); base = byId.get(id)?.variantOf) {
    seen.add(id);
    id = base;
  }
  return byId.has(id) ? updateResume(profile, id, (r) => setByPath(r, path, value)) : profile;
}
