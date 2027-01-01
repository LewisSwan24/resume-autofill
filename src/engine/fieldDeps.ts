// What a frame needs from the resume (data minimisation, M1.1): the `frame:needs` answer type and the
// single dependency table that says which resume leaves a field key reads.
//
// Mirrors `resolveValue` in ./values.ts: a derived key reads several leaves (basics.fullName → family +
// given name), and the `endDate` of a card is blanked while `current` is true. Keep the two in sync;
// tests/unit/engine/fieldDeps.test.ts resolves every derived key against a subset built from this table.
import type { Resume } from '../schema/resume';
import { FIELD_KEYS, getFieldKeyDef, type FieldKey, type SectionKey } from '../schema/fieldKeys';

export type AttachmentKey =
  | 'attachments.resume' | 'attachments.photo' | 'attachments.transcript' | 'attachments.portfolio'
  | 'attachments.coverLetter' | 'attachments.diploma' | 'attachments.languageCert' | 'attachments.certificates';

export const ATTACHMENT_KEYS: readonly AttachmentKey[] = [
  'attachments.resume',
  'attachments.photo',
  'attachments.transcript',
  'attachments.portfolio',
  'attachments.coverLetter',
  'attachments.diploma',
  'attachments.languageCert',
  'attachments.certificates',
];

/** Attachment key → the `resume.attachments` property that holds its file id. */
export const ATTACHMENT_PROP: Readonly<Record<AttachmentKey, keyof Resume['attachments']>> = {
  'attachments.resume': 'resumeFileId',
  'attachments.photo': 'photoFileId',
  'attachments.transcript': 'transcriptFileId',
  'attachments.portfolio': 'portfolioFileId',
  'attachments.coverLetter': 'coverLetterFileId',
  'attachments.diploma': 'diplomaFileId',
  'attachments.languageCert': 'languageCertFileId',
  'attachments.certificates': 'certificatesFileId',
};

export const isAttachmentKey = (key: string): key is AttachmentKey =>
  (ATTACHMENT_KEYS as readonly string[]).includes(key);

/** Sections that repeat as cards (one per resume entry). */
export const REPEAT_SECTIONS: readonly SectionKey[] = [
  'education', 'work', 'internship', 'projects', 'works', 'papers', 'training', 'campus', 'awards', 'languages', 'certificates', 'skills',
  'family', 'referees',
];

/** Array modules of the resume (`internship` cards are fed by the `work` module). */
export const ARRAY_MODULE_NAMES = [
  'education', 'work', 'projects', 'works', 'papers', 'training', 'campus', 'awards', 'languages', 'certificates', 'skills', 'family', 'referees',
] as const;
export type ArrayModuleName = (typeof ARRAY_MODULE_NAMES)[number];

export const isArrayModuleName = (m: string): m is ArrayModuleName =>
  (ARRAY_MODULE_NAMES as readonly string[]).includes(m);

/** Resume module a repeated section reads (`internship` → `work`); null for non-repeated sections. */
export function sectionModule(section: SectionKey): ArrayModuleName | null {
  const m = section === 'internship' ? 'work' : section;
  return isArrayModuleName(m) ? m : null;
}

/**
 * Answer of a frame to `frame:needs`. Carries no resume data and no locale: only which field keys the
 * frame recognised, which repeated sections it has (cards or add buttons) and which upload controls.
 */
export interface FrameNeeds {
  /** Recognised keys at or above the review threshold (attachment keys are listed in `attachmentKeys`). */
  fieldKeys: FieldKey[];
  /** Repeated sections present on the page. */
  repeatSections: SectionKey[];
  /** Upload controls that will take a file. */
  attachmentKeys: AttachmentKey[];
  /** Questions the frame does not recognise, in the page's words: an answer given on this site before may fit one. */
  asked?: string[];
}

export const emptyNeeds = (): FrameNeeds => ({ fieldKeys: [], repeatSections: [], attachmentKeys: [] });

export const isEmptyNeeds = (n: FrameNeeds): boolean =>
  n.fieldKeys.length === 0 && n.repeatSections.length === 0 && n.attachmentKeys.length === 0;

const KNOWN_SECTIONS: ReadonlySet<string> = new Set(REPEAT_SECTIONS);
const MAX_ENTRIES = 512;
export const ASKED_MAX = 80;
export const ASKED_LENGTH_MAX = 120;

const stringList = (x: unknown): string[] | null =>
  Array.isArray(x) && x.length <= MAX_ENTRIES && x.every((s) => typeof s === 'string') ? (x as string[]) : null;

/**
 * Validate an untrusted `frame:needs` answer. Returns null when it is not the right shape; unknown keys,
 * sections and attachment names are dropped (they could never resolve to data anyway).
 */
export function parseFrameNeeds(x: unknown): FrameNeeds | null {
  if (typeof x !== 'object' || x === null || Array.isArray(x)) return null;
  const o = x as Record<string, unknown>;
  const keys = stringList(o.fieldKeys);
  const sections = stringList(o.repeatSections);
  const attachments = stringList(o.attachmentKeys);
  if (!keys || !sections || !attachments) return null;
  const attachmentKeys = new Set<AttachmentKey>(attachments.filter(isAttachmentKey));
  const fieldKeys = new Set<FieldKey>();
  for (const k of keys) {
    if (isAttachmentKey(k)) attachmentKeys.add(k);
    else if (getFieldKeyDef(k)) fieldKeys.add(k);
  }
  const asked = (stringList(o.asked) ?? []).filter((q) => q !== '' && q.length <= ASKED_LENGTH_MAX).slice(0, ASKED_MAX);
  return {
    ...(asked.length > 0 ? { asked } : {}),
    fieldKeys: [...fieldKeys],
    repeatSections: [...new Set(sections.filter((s): s is SectionKey => KNOWN_SECTIONS.has(s)))],
    attachmentKeys: [...attachmentKeys],
  };
}

// ---------------------------------------------------------------- dependency table

const ADDRESS_KEYS = [
  'contact.addressCountry', 'contact.addressProvince', 'contact.addressCity', 'contact.addressDistrict',
  'contact.addressStreet', 'contact.postcode',
];

/** Drafts made of the sentences of experiences (src/letters/evidence.ts). */
const STORY_KEYS = [
  'work.company', 'work.position', 'work.description', 'projects.name', 'projects.role', 'projects.description',
  'campus.organization', 'campus.role', 'campus.description',
];

const DRAFT_KEYS = [
  'misc.selfIntroduction', 'basics.familyName', 'basics.givenName', 'basics.englishName',
  'work.company', 'work.position', 'work.description', 'projects.name', 'projects.role', 'projects.description',
  'skills.name', 'awards.name', 'jobIntention.positions', 'jobIntention.industry',
];

/** What a resume as text says (src/templates/renderText.ts): the parts of the printed page, no more. */
const PRINTED_KEYS = [
  'basics.familyName', 'basics.givenName', 'basics.preferredName', 'basics.englishName', 'misc.selfIntroduction',
  'contact.phone', 'contact.phoneCountryCode', 'contact.email', 'contact.addressCity', 'contact.addressProvince', 'contact.addressCountry',
  'contact.linkedin', 'contact.github', 'contact.portfolio', 'contact.website',
  'jobIntention.positions', 'jobIntention.cities', 'jobIntention.availableFrom', 'jobIntention.week', 'jobIntention.employmentType', 'workRights.status',
  ...['school', 'schoolEn', 'major', 'degree', 'startDate', 'endDate', 'current', 'gpa', 'gpaScale', 'averageMark', 'ranking', 'honors', 'courses', 'thesis'].map((f) => `education.${f}`),
  ...['company', 'position', 'department', 'city', 'startDate', 'endDate', 'current', 'description'].map((f) => `work.${f}`),
  ...['name', 'role', 'startDate', 'endDate', 'current', 'link', 'description'].map((f) => `projects.${f}`),
  ...['title', 'link', 'description'].map((f) => `works.${f}`),
  ...['title', 'venue', 'authorship', 'date', 'kind', 'number', 'link', 'description'].map((f) => `papers.${f}`),
  ...['name', 'organization', 'city', 'certificate', 'startDate', 'endDate', 'current', 'description'].map((f) => `training.${f}`),
  ...['organization', 'role', 'startDate', 'endDate', 'current', 'description'].map((f) => `campus.${f}`),
  'skills.name', 'skills.level', 'languages.language', 'languages.proficiency', 'languages.certificate', 'languages.score',
  'certificates.name', 'certificates.issuer', 'certificates.date', 'awards.name', 'awards.level', 'awards.issuer', 'awards.date',
];

const REFEREE_KIND: FieldKey[] = ['referees.title', 'referees.company', 'referees.relationship', 'work.company', 'work.current', 'work.endDate', 'education.school', 'education.schoolEn'];

/**
 * Field key → the other keys whose leaves its value is computed from (beyond its own leaf).
 *  - derived keys: see `derived()` in values.ts;
 *  - `<array module>.endDate` → `.current` (a current entry has no end date, see resolveValue).
 */
export const FIELD_DEPS: Readonly<Record<FieldKey, readonly FieldKey[]>> = {
  'basics.fullName': ['basics.familyName', 'basics.givenName', 'basics.middleName'],
  'basics.namePinyin': ['basics.familyNamePinyin', 'basics.givenNamePinyin', 'basics.englishName', 'basics.familyName', 'basics.givenName'],
  'basics.englishName': ['basics.familyNamePinyin', 'basics.givenNamePinyin', 'basics.familyName', 'basics.givenName'],
  'basics.familyNamePinyin': ['basics.familyName'],
  'basics.givenNamePinyin': ['basics.givenName'],
  'basics.age': ['basics.birthDate'],
  'family.employerAndPosition': ['family.employer', 'family.position', 'family.relationship'],
  'family.age': ['family.birthDate', 'family.relationship'],
  // 父亲姓名 takes the father's entry.
  'family.name': ['family.relationship'],
  'family.employer': ['family.relationship'],
  'family.position': ['family.relationship'],
  'family.phone': ['family.relationship'],
  'family.politicalStatus': ['family.relationship'],
  'family.birthDate': ['family.relationship'],
  'family.education': ['family.relationship'],
  'family.address': ['family.relationship'],
  'basics.isAdult': ['basics.birthDate'],
  'education.fullTimeStudent': ['education.startDate', 'education.endDate', 'education.current', 'education.educationType'],
  // A list may say where the school was, how it was attended, or its other name: 海外留学生, 统招本科, 诺丁汉大学（英国）
  // (schoolingOptions.ts).
  'education.educationType': ['education.country'],
  'education.degree': ['education.country', 'education.educationType'],
  'education.school': ['education.country', 'education.schoolEn'],
  'education.schoolEn': ['education.country', 'education.school'],
  'education.isHighest': ['education.degree', 'education.endDate', 'education.current'],
  // Which country the rights are for (rightsCountry.ts): a question about another one is not answered by them.
  // Of several visas on a list, the one that needs no sponsor is known by both answers (rightsAndSponsorship.ts).
  'workRights.hasFullWorkRights': ['workRights.status', 'workRights.requiresSponsorship', 'basics.nationality', 'contact.addressCountry'],
  'workRights.requiresSponsorship': ['workRights.status', 'basics.nationality', 'contact.addressCountry'],
  'workRights.status': ['workRights.hasFullWorkRights', 'workRights.requiresSponsorship', 'basics.nationality', 'contact.addressCountry'],
  'workRights.visaType': ['workRights.status', 'basics.nationality', 'contact.addressCountry'],
  'workRights.visaExpiry': ['workRights.status', 'basics.nationality', 'contact.addressCountry'],
  'workRights.citizenOrResident': ['workRights.status', 'basics.nationality', 'contact.addressCountry'],
  'workRights.studentType': ['workRights.status', 'basics.nationality', 'contact.addressCountry'],
  'workRights.citizen': ['workRights.status', 'basics.nationality', 'contact.addressCountry'],
  'basics.currentLocation': ['contact.addressCountry', 'contact.addressProvince', 'contact.addressCity'],
  // On a list of places these tell the ones of one name apart (matchPlace in values.ts).
  'contact.addressCity': ['contact.addressCountry', 'contact.addressProvince'],
  // A short form means different things in different countries (placeSpellings in the dictionary).
  'contact.addressProvince': ['contact.addressCountry'],
  // Several places share a code, and the country of the address settles which one.
  'contact.phoneCountryCode': ['contact.addressCountry'],
  // A page whose box shows another country's code needs the number with its own.
  'contact.phone': ['contact.phoneCountryCode'],
  'contact.portfolio': ['contact.website'],
  'contact.phoneType': ['contact.phone', 'contact.phoneCountryCode'],
  'education.studyYears': ['education.startDate', 'education.endDate', 'education.degree'],
  'contact.phoneFull': ['contact.phone', 'contact.phoneCountryCode'],
  'contact.addressFull': ADDRESS_KEYS,
  'contact.inNamedCountry': ['contact.addressCountry'],
  'education.period': ['education.startDate', 'education.endDate', 'education.current'],
  'basics.chineseName': ['basics.familyName', 'basics.givenName'],
  'basics.givenName': ['basics.familyName'],
  'basics.asked': ['basics.politicalStatus', 'basics.maritalStatus', 'basics.nationality', 'workRights.status', 'contact.addressCountry'],
  'jobIntention.week': [],
  'jobIntention.asked': ['jobIntention.availableFrom', 'jobIntention.week'],
  'jobIntention.dayTime': ['jobIntention.week'],
  'education.rankTotal': ['education.ranking'],
  'education.asked': ['education.degree', 'education.major', 'education.minor', 'education.endDate', 'education.current', 'education.schoolType'],
  'certificates.asked': ['certificates.name', 'certificates.expiryDate'],
  'skills.asked': ['skills.name', 'skills.years'],
  'skills.askedYears': ['skills.name', 'skills.years'],
  'languages.asked': ['languages.language', 'languages.proficiency', 'languages.certificate', 'languages.score'],
  'education.yearOfStudy': ['education.startDate', 'education.endDate', 'education.current', 'education.degree', 'education.educationType'],
  'education.schoolAndMajor': ['education.school', 'education.department', 'education.major', 'education.degree', 'education.endDate'],
  'education.classYear': ['education.endDate', 'education.degree'],
  'education.supervisor': ['education.school', 'education.schoolEn', 'referees.name', 'referees.company', 'referees.relationship'],
  'work.companyAndPosition': ['work.company', 'work.position', 'work.startDate', 'work.endDate', 'work.current'],
  'work.firstStart': ['work.startDate', 'work.kind'],
  'work.period': ['work.startDate', 'work.endDate', 'work.current'],
  'projects.period': ['projects.startDate', 'projects.endDate', 'projects.current'],
  'training.period': ['training.startDate', 'training.endDate', 'training.current'],
  'campus.period': ['campus.startDate', 'campus.endDate', 'campus.current'],
  // Long-text drafts (src/answers/draft.ts) read the introduction, the first work entry or project, skills, awards
  // and the job intention.
  ...Object.fromEntries(
    ['answers.coverLetter', 'answers.whyUs', 'answers.strengths', 'answers.careerPlan'].map((key) => [key, DRAFT_KEYS]),
  ),
  ...Object.fromEntries(['answers.experience', 'answers.proudProject', 'answers.achievement'].map((key) => [key, STORY_KEYS])),
  'misc.resumeText': PRINTED_KEYS,
  'misc.timeline': [
    ...['school', 'schoolEn', 'major', 'degree', 'startDate', 'endDate', 'current'].map((f) => `education.${f}`),
    ...['company', 'department', 'position', 'startDate', 'endDate', 'current'].map((f) => `work.${f}`),
  ],
  'misc.awardsText': ['awards.name', 'awards.level', 'awards.issuer', 'awards.date', 'education.honors'],
  'misc.familyText': ['name', 'relationship', 'employer', 'position', 'phone', 'birthDate', 'politicalStatus'].map((f) => `family.${f}`),
  'languages.others': ['languages.language', 'languages.proficiency', 'languages.certificate', 'languages.score'],
  'languages.english': ['languages.language', 'languages.proficiency', 'languages.certificate', 'languages.score'],
  'certificates.named': ['certificates.name', 'certificates.number', 'certificates.date', 'certificates.issuer', 'certificates.expiryDate'],
  'education.degreeClass': ['education.honors', 'education.gpa'],
  'basics.birthAndAge': ['basics.birthDate'],
  'emergencyContact.nameAndPhone': ['emergencyContact.name', 'emergencyContact.phone', 'emergencyContact.relationship'],
  'languages.putonghua': ['languages.certificate', 'languages.score', 'certificates.name'],
  'projects.duties': ['projects.role', 'projects.description'],
  'projects.outcomes': ['projects.description'],
  // With no works, a works card takes the portfolio link (the portfolio file goes as attachments.portfolio).
  'works.link': ['contact.portfolio'],
  // Worked out from the latest schooling when the applicant left it empty (derived() in values.ts).
  'questions.graduateStatus': ['education.startDate', 'education.endDate', 'education.current'],
  'questions.wonScholarship': ['awards.name'],
  'questions.employedHereNow': ['questions.workedHereBefore'],
  'questions.isFreshGraduate': ['questions.graduateStatus', 'education.startDate', 'education.endDate', 'education.current'],
  // A figure says something only with its period and currency: a monthly one is no answer to 期望年薪 as it stands.
  'jobIntention.salaryMin': ['jobIntention.salaryMax', 'jobIntention.salaryPeriod', 'jobIntention.salaryCurrency'],
  'questions.currentSalary': ['jobIntention.salaryPeriod', 'jobIntention.salaryCurrency'],
  'education.gpa': ['education.gpaScale', 'education.averageMark'],
  'education.averageMark': ['education.gpa', 'education.gpaScale'],
  'jobIntention.salaryMax': ['jobIntention.salaryPeriod', 'jobIntention.salaryCurrency'],
  'jobIntention.salaryRange': ['jobIntention.salaryMin', 'jobIntention.salaryMax', 'jobIntention.salaryCurrency', 'jobIntention.salaryPeriod'],
  'languages.listeningSpeaking': ['languages.proficiency'],
  'languages.readingWriting': ['languages.proficiency'],
  'education.endDate': ['education.current'],
  // 是否在读: by its dates.
  'education.current': ['education.startDate', 'education.endDate'],
  'work.endDate': ['work.current'],
  // "Current employer": only a job still held (HELD_NOW in values.ts).
  'work.company': ['work.current', 'work.endDate'],
  'work.position': ['work.current', 'work.endDate'],
  'work.department': ['work.current', 'work.endDate'],
  'projects.endDate': ['projects.current'],
  'training.endDate': ['training.current'],
  // "Academic referee", "Your current manager": which of them that is shows in who they are and where the applicant was.
  'referees.name': REFEREE_KIND,
  'referees.title': REFEREE_KIND,
  'referees.company': REFEREE_KIND,
  'referees.email': REFEREE_KIND,
  'referees.phone': REFEREE_KIND,
  'referees.relationship': REFEREE_KIND,
  'referees.yearsKnown': REFEREE_KIND,
  // Without a reference of its own, a job takes the referee who works there.
  'work.referenceName': ['work.company', 'referees.name', 'referees.company'],
  'work.referencePhone': ['work.company', 'referees.phone', 'referees.company'],
  'campus.endDate': ['campus.current'],
};

/**
 * Leaves of an array module that card alignment needs whenever any entry of the module is sent:
 * `work.kind` splits internship from work entries (sectionEntries in values.ts); a language's name and test say which
 * entry a question means (mother tongue left out, languageRow in values.ts).
 */
export const ENTRY_ALIGNMENT_FIELDS: Readonly<Partial<Record<ArrayModuleName, readonly string[]>>> = {
  work: ['kind'],
  // 本科院校, 硕士教育, 第一学历, and 最高学历 beside the name: found by the level and the dates (values.ts).
  // 海外学历 and 国内学历: by the country.
  education: ['degree', 'endDate', 'current', 'educationType', 'country'],
  languages: ['language', 'certificate'],
};

/** Leaves of an entry that a requested leaf is read from too: a language's level and score come first from its tests. */
export const ENTRY_LEAF_SOURCES: Readonly<Partial<Record<ArrayModuleName, Readonly<Record<string, readonly string[]>>>>> = {
  languages: { certificate: ['tests'], score: ['tests'] },
};

/** The keys plus everything their values are computed from. */
export function expandFieldKeys(keys: Iterable<FieldKey>): Set<FieldKey> {
  const out = new Set<FieldKey>();
  for (const k of keys) {
    out.add(k);
    for (const dep of FIELD_DEPS[k] ?? []) out.add(dep);
  }
  return out;
}

/** Every catalogued key (for tests). */
export const ALL_FIELD_KEYS: readonly FieldKey[] = FIELD_KEYS.map((d) => d.key);
