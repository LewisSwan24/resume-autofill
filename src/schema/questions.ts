// Application questions: what forms ask beyond the resume itself (能否出差, 已有几份 offer, Do you hold a driver's
// licence?). One answer each, of a fixed type, kept once per resume and empty until the applicant answers it.
import { z } from 'zod';

export const WORK_ARRANGEMENTS = ['onsite', 'hybrid', 'remote'] as const;
/** 应届 or 往届: graduating in this recruiting season, or earlier. */
export const GRADUATE_STATUSES = ['fresh_graduate', 'past_graduate'] as const;
/** Australian government security clearance held now. */
export const SECURITY_CLEARANCES = ['none', 'baseline', 'nv1', 'nv2', 'pv'] as const;
/** Where the applicant stands now: at school, in a job and looking, free within a month, free at once. */
export const EMPLOYMENT_STATES = ['student', 'employed_looking', 'employed_month', 'available_now'] as const;
/** 户口性质. */
export const HOUSEHOLD_TYPES = ['urban', 'rural', 'resident'] as const;
export const BLOOD_TYPES = ['a', 'b', 'ab', 'o'] as const;
export const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;

export type QuestionGroup = 'arrangements' | 'offers' | 'relations' | 'identity' | 'screening';
/** `list`: several answers, in the applicant's own words; `enumDomain` then names the choices a form may offer. */
export type QuestionType = 'bool' | 'number' | 'text' | 'enum' | 'list';

export interface ApplicationQuestion {
  key: string;
  group: QuestionGroup;
  type: QuestionType;
  /** For `enum` and `list`: the option domain, whose codes are in `QUESTION_ENUM_VALUES`. */
  enumDomain?: string;
}

const q = (key: string, group: QuestionGroup, type: QuestionType, enumDomain?: string): ApplicationQuestion =>
  enumDomain ? { key, group, type, enumDomain } : { key, group, type };

/** In the order the editor shows them, group by group. */
export const APPLICATION_QUESTIONS: readonly ApplicationQuestion[] = [
  q('canTravel', 'arrangements', 'bool'),
  q('shiftWork', 'arrangements', 'bool'),
  q('weekendWork', 'arrangements', 'bool'),
  q('availableDays', 'arrangements', 'list', 'weekday'),
  q('overtime', 'arrangements', 'bool'),
  q('canWorkOnsite', 'arrangements', 'bool'),
  q('workArrangement', 'arrangements', 'enum', 'workArrangement'),
  q('earlyInternship', 'arrangements', 'bool'),
  q('internshipDaysPerWeek', 'arrangements', 'number'),
  q('internshipMonths', 'arrangements', 'number'),
  q('acceptConversion', 'arrangements', 'bool'),
  q('hoursPerWeek', 'arrangements', 'number'),
  q('interviewCity', 'arrangements', 'text'),
  q('ownTransport', 'arrangements', 'bool'),
  q('jobRotation', 'arrangements', 'bool'),
  q('overseasPosting', 'arrangements', 'bool'),
  q('needsHousing', 'arrangements', 'bool'),
  q('contactTime', 'arrangements', 'text'),
  q('contactMethod', 'arrangements', 'text'),
  q('interviewAdjustments', 'arrangements', 'text'),

  q('offerCount', 'offers', 'number'),
  q('offerSalaryRange', 'offers', 'text'),
  q('currentSalary', 'offers', 'number'),
  q('tripartiteSigned', 'offers', 'bool'),

  q('relativesAtCompany', 'relations', 'bool'),
  q('relativesDetail', 'relations', 'text'),
  q('workedHereBefore', 'relations', 'bool'),
  q('referrerName', 'relations', 'text'),
  q('campusAmbassador', 'relations', 'bool'),
  q('referralCode', 'relations', 'text'),
  q('conflictOfInterest', 'relations', 'bool'),
  q('appliedBefore', 'relations', 'bool'),

  q('graduateStatus', 'identity', 'enum', 'graduateStatus'),
  q('furtherStudyPlan', 'identity', 'bool'),
  q('formerName', 'identity', 'text'),
  q('securityClearance', 'identity', 'enum', 'securityClearance'),
  q('driversLicence', 'identity', 'bool'),
  q('licenceClass', 'identity', 'text'),
  q('employmentState', 'identity', 'enum', 'employmentState'),
  q('studentNumber', 'identity', 'text'),
  q('studentLeader', 'identity', 'bool'),
  q('gaokaoScore', 'identity', 'number'),
  q('gaokaoYear', 'identity', 'number'),
  q('computerLevel', 'identity', 'text'),
  q('atar', 'identity', 'number'),
  q('householdType', 'identity', 'enum', 'householdType'),
  q('onlyChild', 'identity', 'bool'),
  q('healthStatus', 'identity', 'text'),
  q('bloodType', 'identity', 'enum', 'bloodType'),
  q('overseasExperience', 'identity', 'bool'),
  q('graduateOnTime', 'identity', 'bool'),
  q('failedCourses', 'identity', 'bool'),
  q('wonScholarship', 'identity', 'bool'),
  q('startupExperience', 'identity', 'bool'),
  q('needsHousehold', 'identity', 'bool'),
  q('paidSocialInsurance', 'identity', 'bool'),
  q('archivePlace', 'identity', 'text'),
  q('passportHeld', 'identity', 'bool'),
  q('eyesight', 'identity', 'text'),
  q('clothingSize', 'identity', 'text'),
  q('shoeSize', 'identity', 'text'),
  q('dietary', 'identity', 'text'),

  q('englishWorkingLanguage', 'screening', 'bool'),
  q('yearsExperience', 'screening', 'number'),
  q('yearsLeading', 'screening', 'number'),
  q('background', 'screening', 'text'),
  q('gapReason', 'screening', 'text'),
  q('publications', 'screening', 'text'),
  q('criminalRecord', 'screening', 'bool'),
  q('disciplinaryRecord', 'screening', 'bool'),
  q('nonCompete', 'screening', 'bool'),
  q('policeCheck', 'screening', 'bool'),
  q('policeCheckHeld', 'screening', 'bool'),
  q('childrenCheck', 'screening', 'bool'),
  q('preMedical', 'screening', 'bool'),
  q('firstAid', 'screening', 'bool'),
  q('dismissedBefore', 'screening', 'bool'),
  q('heavyLifting', 'screening', 'bool'),
  q('whiteCard', 'screening', 'bool'),
  q('rsaCertificate', 'screening', 'bool'),
  q('forkliftLicence', 'screening', 'bool'),
];

export const QUESTION_ENUM_VALUES = {
  workArrangement: WORK_ARRANGEMENTS,
  graduateStatus: GRADUATE_STATUSES,
  securityClearance: SECURITY_CLEARANCES,
  employmentState: EMPLOYMENT_STATES,
  householdType: HOUSEHOLD_TYPES,
  bloodType: BLOOD_TYPES,
  weekday: WEEKDAYS,
} as const;

/** Spelled out so each answer keeps its own type; a test holds it to `APPLICATION_QUESTIONS`. */
export const QuestionsSchema = z.object({
  canTravel: z.boolean().nullable().default(null),
  shiftWork: z.boolean().nullable().default(null),
  overtime: z.boolean().nullable().default(null),
  canWorkOnsite: z.boolean().nullable().default(null),
  workArrangement: z.enum(WORK_ARRANGEMENTS).nullable().default(null),
  earlyInternship: z.boolean().nullable().default(null),
  internshipDaysPerWeek: z.number().nonnegative().nullable().default(null),
  internshipMonths: z.number().nonnegative().nullable().default(null),
  offerCount: z.number().nonnegative().nullable().default(null),
  offerSalaryRange: z.string().default(''),
  currentSalary: z.number().nonnegative().nullable().default(null),
  relativesAtCompany: z.boolean().nullable().default(null),
  relativesDetail: z.string().default(''),
  workedHereBefore: z.boolean().nullable().default(null),
  referrerName: z.string().default(''),
  campusAmbassador: z.boolean().nullable().default(null),
  graduateStatus: z.enum(GRADUATE_STATUSES).nullable().default(null),
  furtherStudyPlan: z.boolean().nullable().default(null),
  securityClearance: z.enum(SECURITY_CLEARANCES).nullable().default(null),
  driversLicence: z.boolean().nullable().default(null),
  englishWorkingLanguage: z.boolean().nullable().default(null),
  yearsExperience: z.number().nonnegative().nullable().default(null),
  yearsLeading: z.number().nonnegative().nullable().default(null),
  background: z.string().default(''),
  hoursPerWeek: z.number().nonnegative().nullable().default(null),
  interviewCity: z.string().default(''),
  ownTransport: z.boolean().nullable().default(null),
  referralCode: z.string().default(''),
  conflictOfInterest: z.boolean().nullable().default(null),
  licenceClass: z.string().default(''),
  employmentState: z.enum(EMPLOYMENT_STATES).nullable().default(null),
  studentNumber: z.string().default(''),
  studentLeader: z.boolean().nullable().default(null),
  gaokaoScore: z.number().nonnegative().nullable().default(null),
  atar: z.number().nonnegative().nullable().default(null),
  householdType: z.enum(HOUSEHOLD_TYPES).nullable().default(null),
  onlyChild: z.boolean().nullable().default(null),
  healthStatus: z.string().default(''),
  bloodType: z.enum(BLOOD_TYPES).nullable().default(null),
  overseasExperience: z.boolean().nullable().default(null),
  publications: z.string().default(''),
  criminalRecord: z.boolean().nullable().default(null),
  disciplinaryRecord: z.boolean().nullable().default(null),
  nonCompete: z.boolean().nullable().default(null),
  policeCheck: z.boolean().nullable().default(null),
  childrenCheck: z.boolean().nullable().default(null),
  preMedical: z.boolean().nullable().default(null),
  firstAid: z.boolean().nullable().default(null),
  graduateOnTime: z.boolean().nullable().default(null),
  failedCourses: z.boolean().nullable().default(null),
  wonScholarship: z.boolean().nullable().default(null),
  startupExperience: z.boolean().nullable().default(null),
  jobRotation: z.boolean().nullable().default(null),
  overseasPosting: z.boolean().nullable().default(null),
  needsHousing: z.boolean().nullable().default(null),
  needsHousehold: z.boolean().nullable().default(null),
  paidSocialInsurance: z.boolean().nullable().default(null),
  passportHeld: z.boolean().nullable().default(null),
  appliedBefore: z.boolean().nullable().default(null),
  dismissedBefore: z.boolean().nullable().default(null),
  heavyLifting: z.boolean().nullable().default(null),
  whiteCard: z.boolean().nullable().default(null),
  rsaCertificate: z.boolean().nullable().default(null),
  forkliftLicence: z.boolean().nullable().default(null),
  archivePlace: z.string().default(''),
  eyesight: z.string().default(''),
  clothingSize: z.string().default(''),
  shoeSize: z.string().default(''),
  dietary: z.string().default(''),
  contactTime: z.string().default(''),
  weekendWork: z.boolean().nullable().default(null),
  availableDays: z.array(z.string()).default([]),
  acceptConversion: z.boolean().nullable().default(null),
  contactMethod: z.string().default(''),
  interviewAdjustments: z.string().default(''),
  tripartiteSigned: z.boolean().nullable().default(null),
  formerName: z.string().default(''),
  gaokaoYear: z.number().nonnegative().nullable().default(null),
  computerLevel: z.string().default(''),
  gapReason: z.string().default(''),
  policeCheckHeld: z.boolean().nullable().default(null),
});

export type Questions = z.infer<typeof QuestionsSchema>;
