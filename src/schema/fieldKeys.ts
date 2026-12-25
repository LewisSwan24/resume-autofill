// Field-key catalogue: every fillable leaf of the resume model plus derived keys.
// A FieldKey is "<module>.<field>". Array modules use the module-level key; the entry index
// comes from card alignment at fill time. Top-level string modules live under `misc.*`.
import {
  AWARD_LEVELS, DEGREES, DIVERSITY_ANSWERS, EDUCATION_TYPES, EMPLOYMENT_TYPES, GENDERS, GENDER_ANSWERS, ID_TYPES,
  MARITAL_STATUSES, POLITICAL_STATUSES, PROFICIENCIES, RELATIONSHIPS, SALARY_CURRENCIES, SALARY_PERIODS, SALUTATIONS,
  WORK_KINDS, WORK_RIGHTS_STATUSES, COMPANY_TYPES, PAPER_KINDS, SCHOOL_TYPES,
} from './resume';
import { APPLICATION_QUESTIONS, QUESTION_ENUM_VALUES } from './questions';

export type FieldKey = string;
export type SectionKey =
  | 'basics' | 'contact' | 'jobIntention' | 'education' | 'work' | 'internship' | 'projects'
  | 'campus' | 'awards' | 'languages' | 'certificates' | 'skills' | 'family'
  | 'emergencyContact' | 'referees' | 'workRights' | 'diversity' | 'selfIntro' | 'works' | 'papers' | 'training'
  | 'attachments' | 'other';
export type ValueType = 'text' | 'longtext' | 'date' | 'enum' | 'bool' | 'region' | 'file' | 'number' | 'list' | 'period';
export interface FieldKeyDef {
  key: FieldKey;
  type: ValueType;
  enumDomain?: string;        // key into option dictionary, e.g. 'gender', 'degree', 'politicalStatus'
  derived?: boolean;          // computed at fill time (e.g. basics.fullName)
  sections: SectionKey[];     // sections where this key may legitimately appear
}

/** Canonical codes per enum domain. Bool fields use `yesNo` (`'yes'` ↔ true, `'no'` ↔ false). */
export const ENUM_VALUES: Readonly<Record<string, readonly string[]>> = {
  gender: GENDERS,
  salutation: SALUTATIONS,
  idType: ID_TYPES,
  maritalStatus: MARITAL_STATUSES,
  politicalStatus: POLITICAL_STATUSES,
  workRightsStatus: WORK_RIGHTS_STATUSES,
  employmentType: EMPLOYMENT_TYPES,
  degree: DEGREES,
  educationType: EDUCATION_TYPES,
  workKind: WORK_KINDS,
  schoolType: SCHOOL_TYPES,
  companyType: COMPANY_TYPES,
  paperKind: PAPER_KINDS,
  awardLevel: AWARD_LEVELS,
  proficiency: PROFICIENCIES,
  relationship: RELATIONSHIPS,
  diversity: DIVERSITY_ANSWERS,
  yesNo: ['yes', 'no'],
  studentType: ['domestic', 'international'],
  salaryCurrency: SALARY_CURRENCIES,
  salaryPeriod: SALARY_PERIODS,
  ...QUESTION_ENUM_VALUES,
};

/** Every enum domain used by FIELD_KEYS (the option dictionary must cover each). */
export const ENUM_DOMAINS: string[] = Object.keys(ENUM_VALUES);

/** Choices that are settings in the editor: no field on a page has them as its value. */
export const SETTING_ENUM_VALUES: Readonly<Record<string, readonly string[]>> = {
  genderAnswer: GENDER_ANSWERS,
};

// ---------------------------------------------------------------- builders

type Opts = { enumDomain?: string; derived?: boolean };
const def = (key: FieldKey, type: ValueType, sections: SectionKey[], opts: Opts = {}): FieldKeyDef => ({
  key, type, sections, ...opts,
});

/** Builds defs for one module sharing the same sections. */
function module(
  name: string,
  sections: SectionKey[],
  fields: Record<string, ValueType | [ValueType, string]>,
): FieldKeyDef[] {
  return Object.entries(fields).map(([field, spec]) =>
    Array.isArray(spec)
      ? def(`${name}.${field}`, spec[0], sections, { enumDomain: spec[1] })
      : def(`${name}.${field}`, spec, sections),
  );
}

const yesNo = (): [ValueType, string] => ['bool', 'yesNo'];

// ---------------------------------------------------------------- catalogue

export const FIELD_KEYS: FieldKeyDef[] = [
  ...module('basics', ['basics', 'contact', 'other'], {
    salutation: ['enum', 'salutation'], familyName: 'text', givenName: 'text', middleName: 'text', preferredName: 'text',
    englishName: 'text', familyNamePinyin: 'text', givenNamePinyin: 'text', pronouns: 'text',
    gender: ['enum', 'gender'], birthDate: 'date', nationality: 'text', ethnicity: 'text',
    idType: ['enum', 'idType'], idNumber: 'text', maritalStatus: ['enum', 'maritalStatus'],
    politicalStatus: ['enum', 'politicalStatus'], partyJoinDate: 'date', height: 'number', weight: 'number',
    nativePlace: 'region', birthPlace: 'region', studentOrigin: 'region', household: 'region', currentLocation: 'region',
  }),
  def('basics.fullName', 'text', ['basics', 'contact', 'other'], { derived: true }),
  // The name in Chinese characters, on an English form.
  def('basics.chineseName', 'text', ['basics', 'contact', 'other'], { derived: true }),
  // 是否党员, 是否已婚: yes or no from the answer the resume holds.
  def('basics.asked', 'bool', ['basics', 'other'], { derived: true, enumDomain: 'yesNo' }),
  def('basics.namePinyin', 'text', ['basics', 'contact', 'other'], { derived: true }),
  def('basics.age', 'number', ['basics', 'other'], { derived: true }),
  // 出生年月（年龄） in one box, as official forms have it.
  def('basics.birthAndAge', 'text', ['basics', 'other'], { derived: true }),
  def('basics.isAdult', 'bool', ['basics', 'other'], { derived: true, enumDomain: 'yesNo' }),

  ...module('contact', ['contact', 'basics', 'other'], {
    email: 'text', phoneCountryCode: 'text', phone: 'text', altPhone: 'text', altEmail: 'text', wechat: 'text', qq: 'text',
    addressCountry: 'text', addressProvince: 'text', addressCity: 'text', addressDistrict: 'text',
    addressStreet: 'text', postcode: 'text',
    linkedin: 'text', github: 'text', portfolio: 'text', website: 'text',
  }),
  def('contact.phoneType', 'text', ['contact', 'basics'], { derived: true }),
  def('contact.phoneFull', 'text', ['contact', 'basics', 'other'], { derived: true }),
  def('contact.addressFull', 'text', ['contact', 'basics', 'other'], { derived: true }),
  // "Are you located in Australia?": yes or no, worked out from the country in the address.
  def('contact.inNamedCountry', 'bool', ['contact', 'basics', 'other'], { derived: true, enumDomain: 'yesNo' }),

  ...module('workRights', ['workRights', 'basics', 'other'], {
    status: ['enum', 'workRightsStatus'], visaType: 'text', visaExpiry: 'date',
    requiresSponsorship: yesNo(), hasFullWorkRights: yesNo(),
  }),
  def('workRights.citizenOrResident', 'bool', ['workRights', 'basics', 'other'], { derived: true, enumDomain: 'yesNo' }),
  // "Are you a domestic or international student?"
  def('workRights.studentType', 'enum', ['workRights', 'education', 'basics', 'other'], { derived: true, enumDomain: 'studentType' }),
  def('workRights.citizen', 'bool', ['workRights', 'basics', 'other'], { derived: true, enumDomain: 'yesNo' }),

  ...module('jobIntention', ['jobIntention', 'other'], {
    positions: 'list', cities: 'list', industry: 'text', employmentType: ['enum', 'employmentType'],
    salaryMin: 'number', salaryMax: 'number', salaryCurrency: ['enum', 'salaryCurrency'],
    salaryPeriod: ['enum', 'salaryPeriod'], availableFrom: 'date', noticePeriod: 'text',
    acceptRelocation: yesNo(),
  }),
  // Asked among the basics as often as beside the job.
  def('jobIntention.acceptAdjustment', 'bool', ['jobIntention', 'basics', 'other'], { enumDomain: 'yesNo' }),
  def('jobIntention.howDidYouHear', 'text', ['jobIntention', 'basics', 'other']),
  // "What are your salary expectations?" in one box: the range written out with its currency and period.
  def('jobIntention.salaryRange', 'text', ['jobIntention', 'other'], { derived: true }),

  // Asked anywhere on a form: next to the job, among the basics, or in a block of its own.
  ...module('questions', ['jobIntention', 'basics', 'other'], Object.fromEntries(
    APPLICATION_QUESTIONS.map((q): [string, ValueType | [ValueType, string]] => [q.key, q.type === 'bool' ? yesNo() : q.enumDomain ? [q.type, q.enumDomain] : q.type]),
  )),
  // 是否应届: yes or no, from the same answer as 应届 / 往届.
  def('questions.isFreshGraduate', 'bool', ['jobIntention', 'basics', 'other'], { derived: true, enumDomain: 'yesNo' }),
  // "Are you currently employed by <the company>?": No follows from never having worked there.
  def('questions.employedHereNow', 'bool', ['jobIntention', 'basics', 'other'], { derived: true, enumDomain: 'yesNo' }),

  ...module('education', ['education'], {
    school: 'text', schoolEn: 'text', country: 'text', city: 'text', degree: ['enum', 'degree'],
    educationType: ['enum', 'educationType'], major: 'text', minor: 'text', department: 'text',
    startDate: 'date', endDate: 'date', current: yesNo(), gpa: 'text', gpaScale: 'text', averageMark: 'text', ranking: 'text',
    courses: 'longtext', thesis: 'text', honors: 'longtext',
    researchArea: 'text', schoolType: ['enum', 'schoolType'], diplomaNumber: 'text', degreeNumber: 'text',
  }),

  ...module('work', ['work', 'internship'], {
    kind: ['enum', 'workKind'], company: 'text', position: 'text', department: 'text', city: 'text',
    startDate: 'date', endDate: 'date', current: yesNo(), description: 'longtext',
    companyIndustry: 'text', companyType: ['enum', 'companyType'], companySize: 'text', reportsTo: 'text',
    teamSize: 'number', salary: 'text', reasonForLeaving: 'text', referenceName: 'text', referencePhone: 'text',
    mayContact: yesNo(),
  }),

  ...module('projects', ['projects'], {
    name: 'text', role: 'text', startDate: 'date', endDate: 'date', current: yesNo(),
    description: 'longtext', link: 'text', company: 'text', teamSize: 'number', tools: 'text',
  }),

  ...module('works', ['works'], { title: 'text', link: 'text', description: 'longtext', fileId: 'file' }),

  ...module('papers', ['papers'], {
    title: 'text', kind: ['enum', 'paperKind'], venue: 'text', date: 'date', authorship: 'text', number: 'text',
    link: 'text', description: 'longtext',
  }),

  ...module('training', ['training'], {
    name: 'text', organization: 'text', city: 'text', startDate: 'date', endDate: 'date', current: yesNo(),
    certificate: 'text', description: 'longtext',
  }),
  def('training.period', 'period', ['training'], { derived: true }),

  ...module('campus', ['campus'], {
    organization: 'text', role: 'text', startDate: 'date', endDate: 'date', current: yesNo(),
    description: 'longtext', level: ['enum', 'awardLevel'],
  }),

  // A span of dates in one field, worked out from the two ends.
  def('education.period', 'period', ['education'], { derived: true }),
  // 届别: the year of graduating.
  // Still at school and full-time, as a form asks before an internship (蔚来): worked out from the latest schooling.
  def('education.fullTimeStudent', 'bool', ['basics', 'jobIntention', 'education', 'other'], { derived: true, enumDomain: 'yesNo' }),
  // 是否最高学历 on a schooling card: whether this card is the highest the resume holds.
  def('education.isHighest', 'bool', ['education'], { derived: true, enumDomain: 'yesNo' }),
  // 专业总人数: the second half of 5/120.
  def('education.rankTotal', 'number', ['education'], { derived: true }),
  // First, 2:1, Distinction: from the honours or the grade.
  def('education.degreeClass', 'text', ['education', 'basics', 'other'], { derived: true }),
  def('education.studyYears', 'text', ['education', 'basics'], { derived: true }),
  def('education.yearOfStudy', 'text', ['education', 'basics', 'other'], { derived: true }),
  def('education.schoolAndMajor', 'text', ['education', 'basics', 'other'], { derived: true }),
  def('education.classYear', 'text', ['education', 'basics', 'other'], { derived: true }),
  // 在校导师: a referee who supervised the applicant at this card's school.
  def('education.supervisor', 'text', ['education'], { derived: true }),
  def('work.companyAndPosition', 'text', ['work', 'internship', 'basics', 'other'], { derived: true }),
  def('work.firstStart', 'date', ['basics', 'work', 'other'], { derived: true }),
  def('work.period', 'period', ['work', 'internship'], { derived: true }),
  def('projects.period', 'period', ['projects'], { derived: true }),
  def('campus.period', 'period', ['campus'], { derived: true }),

  ...module('awards', ['awards'], {
    name: 'text', date: 'date', level: ['enum', 'awardLevel'], issuer: 'text', description: 'longtext',
  }),

  ...module('languages', ['languages'], {
    language: 'text', proficiency: ['enum', 'proficiency'], certificate: 'text', score: 'text',
    listeningSpeaking: ['enum', 'proficiency'], readingWriting: ['enum', 'proficiency'],
  }),

  ...module('certificates', ['certificates'], { name: 'text', date: 'date', issuer: 'text', number: 'text', expiryDate: 'date' }),

  ...module('skills', ['skills'], { name: 'text', level: 'text', years: 'number' }),
  // "Are you available to start in February 2027?", 能否于2027年7月前到岗.
  // The week someone can work: all of it as text, and one day's times ("Monday availability", 周三开始时间).
  def('jobIntention.week', 'longtext', ['jobIntention', 'other'], { derived: true }),
  def('jobIntention.dayTime', 'text', ['jobIntention', 'other'], { derived: true }),
  def('jobIntention.asked', 'bool', ['jobIntention', 'other'], { derived: true, enumDomain: 'yesNo' }),
  // "Do you have experience with Python?", "How many years of SQL …?", "Do you speak Mandarin?", "Do you have a
  // bachelor's degree?": found by the shape of the question (askedOfResume), answered from what the resume says.
  def('skills.asked', 'bool', ['skills', 'jobIntention', 'other'], { derived: true, enumDomain: 'yesNo' }),
  def('skills.askedYears', 'number', ['skills', 'jobIntention', 'other'], { derived: true }),
  def('languages.asked', 'bool', ['languages', 'jobIntention', 'other'], { derived: true, enumDomain: 'yesNo' }),
  def('certificates.asked', 'bool', ['certificates', 'jobIntention', 'other'], { derived: true, enumDomain: 'yesNo' }),
  def('education.asked', 'bool', ['education', 'jobIntention', 'other'], { derived: true, enumDomain: 'yesNo' }),

  ...module('family', ['family'], {
    name: 'text', relationship: ['enum', 'relationship'], employer: 'text', position: 'text', phone: 'text',
    politicalStatus: ['enum', 'politicalStatus'], birthDate: 'date', education: ['enum', 'degree'], address: 'text',
  }),
  def('family.employerAndPosition', 'text', ['family'], { derived: true }),
  def('family.age', 'number', ['family'], { derived: true }),

  def('emergencyContact.nameAndPhone', 'text', ['emergencyContact', 'family', 'basics', 'contact', 'other'], { derived: true }),
  ...module('emergencyContact', ['emergencyContact', 'family'], {
    name: 'text', relationship: ['enum', 'relationship'], phone: 'text', email: 'text', address: 'text',
  }),

  ...module('referees', ['referees'], {
    name: 'text', title: 'text', company: 'text', email: 'text', phone: 'text', relationship: 'text', yearsKnown: 'text',
  }),

  ...module('diversity', ['diversity', 'other'], {
    indigenous: ['enum', 'diversity'], disability: ['enum', 'diversity'],
    genderIdentity: ['enum', 'diversity'], veteran: ['enum', 'diversity'],
  }),

  def('misc.selfIntroduction', 'longtext', ['selfIntro', 'other']),
  def('misc.hobbies', 'longtext', ['selfIntro', 'other']),
  // "Paste your resume": the whole of it as text.
  def('misc.resumeText', 'longtext', ['other', 'attachments', 'selfIntro'], { derived: true }),
  // 个人简历 as dated lines, 奖惩情况, 家庭主要成员: a whole part of the resume in one box (src/engine/summaries.ts).
  def('misc.timeline', 'longtext', ['other', 'basics', 'selfIntro', 'education', 'work'], { derived: true }),
  def('misc.awardsText', 'longtext', ['other', 'awards', 'basics', 'selfIntro'], { derived: true }),
  def('misc.familyText', 'longtext', ['other', 'family', 'basics'], { derived: true }),
  // 英语水平 among the basics: the tests with their scores, or how well it is spoken.
  def('languages.english', 'text', ['basics', 'other'], { derived: true }),
  // 其他语言: those beside English and the resume's own.
  def('languages.others', 'text', ['languages', 'basics', 'other'], { derived: true }),
  // 教师资格证编号: the certificate the box names (src/engine/certificateAsked.ts).
  def('certificates.named', 'text', ['certificates', 'basics', 'other'], { derived: true }),
  def('languages.putonghua', 'text', ['languages', 'certificates', 'basics', 'other'], { derived: true }),
  // Long-text answers drafted from the resume and the page's job, never filled without the applicant (src/answers).
  def('answers.coverLetter', 'longtext', ['selfIntro', 'other', 'jobIntention'], { derived: true }),
  def('answers.whyUs', 'longtext', ['selfIntro', 'other', 'jobIntention'], { derived: true }),
  def('answers.strengths', 'longtext', ['selfIntro', 'other', 'jobIntention'], { derived: true }),
  def('answers.careerPlan', 'longtext', ['selfIntro', 'other', 'jobIntention'], { derived: true }),
  def('answers.experience', 'longtext', ['selfIntro', 'other', 'jobIntention', 'work'], { derived: true }),
  def('answers.proudProject', 'longtext', ['selfIntro', 'other', 'jobIntention', 'projects'], { derived: true }),
  def('answers.achievement', 'longtext', ['selfIntro', 'other', 'jobIntention', 'awards'], { derived: true }),
  def('projects.duties', 'longtext', ['projects'], { derived: true }),
  def('projects.outcomes', 'longtext', ['projects'], { derived: true }),

  ...module('attachments', ['attachments', 'other'], {
    resume: 'file', photo: 'file', transcript: 'file', portfolio: 'file', coverLetter: 'file', diploma: 'file', languageCert: 'file', certificates: 'file',
  }),
];

const BY_KEY = new Map(FIELD_KEYS.map((d) => [d.key, d]));

export function getFieldKeyDef(key: FieldKey): FieldKeyDef | undefined {
  return BY_KEY.get(key);
}
