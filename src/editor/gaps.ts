// What forms ask that the resume does not say yet: first what the applicant's own fills ran into, then what forms of its
// kind ask most. Only names of fields and how often, never a value or a site. Pure.
import { z } from 'zod';
import type { FieldReport } from '../engine/types';
import type { Resume } from '../schema';
import { isSensitiveFieldKey } from '../schema/sensitive';
import type { ProfileTarget } from './fieldTarget';
import { placeOf } from './typed';
import { getByPath } from './mutations';

export const MET_GAPS_MAX = 200;
export const MetGapsSchema = z.record(z.string().max(80), z.object({ times: z.number().int().min(1).max(9999), at: z.number().int().nonnegative() }));
export type MetGaps = z.infer<typeof MetGapsSchema>;

export const readMetGaps = (raw: unknown): MetGaps => {
  const parsed = MetGapsSchema.safeParse(raw);
  return parsed.success ? parsed.data : {};
};

/** One fill's fields the resume had nothing for. The same object when there were none. */
export function noteGaps(met: MetGaps, fields: readonly Pick<FieldReport, 'fieldKey' | 'outcome' | 'note'>[], now: number): MetGaps {
  const keys = new Set(fields.filter((f) => f.outcome === 'no_data' && !f.note && f.fieldKey && !isSensitiveFieldKey(f.fieldKey) && placeOf(f.fieldKey)).map((f) => f.fieldKey!));
  if (keys.size === 0) return met;
  const next: MetGaps = { ...met };
  for (const key of keys) next[key] = { times: Math.min(9999, (met[key]?.times ?? 0) + 1), at: now };
  const kept = Object.entries(next).sort(([, a], [, b]) => b.at - a.at);
  return Object.fromEntries(kept.slice(0, MET_GAPS_MAX));
}

/** Asked on most forms of a kind, the most often first. */
const OFTEN: Record<'zh' | 'en', readonly string[]> = {
  zh: [
    'basics.familyName', 'basics.givenName', 'contact.phone', 'contact.email', 'basics.gender', 'basics.birthDate', 'basics.politicalStatus', 'basics.ethnicity', 'basics.nativePlace', 'basics.household', 'basics.currentLocation',
    'jobIntention.positions', 'jobIntention.cities', 'jobIntention.availableFrom', 'jobIntention.acceptAdjustment', 'jobIntention.salaryMin', 'contact.addressCity', 'contact.addressStreet', 'contact.wechat',
    'emergencyContact.name', 'emergencyContact.phone', 'emergencyContact.relationship', 'questions.graduateStatus', 'questions.graduateOnTime', 'questions.internshipDaysPerWeek', 'questions.internshipMonths',
    'questions.relativesAtCompany', 'questions.workedHereBefore', 'questions.employmentState', 'questions.householdType', 'questions.healthStatus', 'misc.selfIntroduction', 'misc.hobbies',
  ],
  en: [
    'basics.givenName', 'basics.familyName', 'contact.phone', 'contact.email', 'contact.addressStreet', 'contact.addressCity', 'contact.addressProvince', 'contact.postcode', 'workRights.status', 'workRights.requiresSponsorship', 'workRights.hasFullWorkRights',
    'jobIntention.availableFrom', 'jobIntention.noticePeriod', 'jobIntention.salaryMin', 'jobIntention.howDidYouHear', 'jobIntention.acceptRelocation', 'contact.linkedin', 'basics.salutation',
    'questions.workedHereBefore', 'questions.appliedBefore', 'questions.relativesAtCompany', 'questions.driversLicence', 'questions.yearsExperience', 'questions.canWorkOnsite', 'questions.workArrangement', 'questions.policeCheck',
    'questions.criminalRecord', 'questions.conflictOfInterest', 'misc.selfIntroduction',
  ],
};

export interface ResumeGap {
  key: string;
  labelKey: string;
  target: ProfileTarget;
  /** How many of the applicant's own fills met it; 0 for one that forms are only known to ask. */
  times: number;
}

const blank = (v: unknown): boolean =>
  v === undefined || v === null || v === '' || (Array.isArray(v) ? v.length === 0 : typeof v === 'object' && Object.values(v).every(blank));

/** `resume` comes with what it inherits. */
export function gapsOf(resume: Resume, met: MetGaps): ResumeGap[] {
  const own = Object.entries(met).sort(([, a], [, b]) => b.times - a.times || b.at - a.at).map(([key]) => key);
  const out: ResumeGap[] = [];
  const seen = new Set<string>();
  for (const key of [...own, ...OFTEN[resume.locale.startsWith('zh') ? 'zh' : 'en']]) {
    const place = placeOf(key);
    if (!place || seen.has(place.path) || !blank(getByPath(resume, place.path))) continue;
    seen.add(place.path);
    out.push({ key, labelKey: place.field.labelKey, target: { module: place.module, field: place.field.key }, times: met[key]?.times ?? 0 });
  }
  return out;
}
