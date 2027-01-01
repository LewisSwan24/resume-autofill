// Resume data model (zod v4). Every module has defaults so that
// `ResumeSchema.parse({ id, title, locale })` yields a complete, empty resume.
import { SavedAnswerSchema } from '../library/schema';
import { WatchPageSchema } from '../watch/pages';
import { WorkNoteSchema } from '../editor/workNotes';
import { CommonAnswerSchema } from '../library/commonAnswers';
import { SiteAnswerSchema } from '../library/siteAnswers';
import { TaughtRuleSchema } from '../library/taught';
import { z } from 'zod';
import { DEFAULT_SENSITIVE_FIELD_MODE, SENSITIVE_FIELD_MODES } from './sensitive';
import { ResumeLayoutSchema } from './layout';
import { QuestionsSchema } from './questions';

// ---------------------------------------------------------------- primitives

/** Free text; empty string means "not provided". */
const text = () => z.string().default('');

/** `YYYY-MM` or `YYYY-MM-DD`. */
export const DATE_PATTERN = /^\d{4}-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?$/;
const dateString = () => z.string().regex(DATE_PATTERN, 'Expected YYYY-MM or YYYY-MM-DD');
/** Date that may be empty. */
const date = () => z.union([z.literal(''), dateString()]).default('');
/** End date: `null` + `current: true` represents "至今 / present". */
const endDate = () => z.union([z.literal(''), dateString()]).nullable().default(null);

/**
 * Stable identity of an entry in a repeatable section, so a variant can hide it by key rather than by
 * position. Optional: assigned when something needs to refer to the entry (see `variant.ts`).
 */
const entryId = () => z.string().min(1).max(64).optional();

const nullableBool = () => z.boolean().nullable().default(null);
const nullableNumber = () => z.number().nonnegative().nullable().default(null);
const nullableEnum = <const T extends readonly [string, ...string[]]>(values: T) =>
  z.enum(values).nullable().default(null);

// ---------------------------------------------------------------- enum codes

export const GENDERS = ['male', 'female', 'nonbinary', 'undisclosed'] as const;
/** A form's Title or 称谓. Never taken from the gender: only what the person picked. */
export const SALUTATIONS = ['mr', 'ms', 'mrs', 'miss', 'mx', 'dr', 'undisclosed'] as const;
export const ID_TYPES = ['id_card', 'passport', 'hk_macau_permit', 'taiwan_permit', 'other'] as const;
export const MARITAL_STATUSES = ['single', 'married', 'divorced', 'other'] as const;
export const POLITICAL_STATUSES = [
  'party_member', 'probationary_party_member', 'league_member', 'masses', 'democratic_party', 'other',
] as const;
export const WORK_RIGHTS_STATUSES = [
  'citizen', 'permanent_resident', 'graduate_visa', 'student_visa', 'working_holiday', 'other_temporary', 'no_rights',
] as const;
export const EMPLOYMENT_TYPES = ['full_time', 'part_time', 'internship', 'contract', 'graduate_program'] as const;
export const SALARY_CURRENCIES = ['CNY', 'AUD', 'USD'] as const;
export const SALARY_PERIODS = ['month', 'year', 'hour', 'day'] as const;
export const DEGREES = ['high_school', 'associate', 'bachelor', 'master', 'phd', 'other'] as const;
export const EDUCATION_TYPES = ['full_time', 'part_time'] as const;
export const WORK_KINDS = ['internship', 'full_time', 'part_time'] as const;
export const AWARD_LEVELS = [
  'national', 'provincial', 'municipal', 'school', 'college', 'international', 'other',
] as const;
export const PROFICIENCIES = ['native', 'fluent', 'proficient', 'intermediate', 'basic'] as const;
export const RELATIONSHIPS = ['father', 'mother', 'spouse', 'sibling', 'other'] as const;
export const DIVERSITY_ANSWERS = ['yes', 'no', 'prefer_not_to_say'] as const;
/** How to answer a gender question that offers a way to decline. */
export const GENDER_ANSWERS = ['prefer_not_to_say', 'from_resume'] as const;

// ---------------------------------------------------------------- modules

export const RegionSchema = z.object({
  country: z.string().optional(),
  province: z.string().optional(),
  city: z.string().optional(),
  district: z.string().optional(),
});

const region = () => RegionSchema.prefault({});

export const BasicsSchema = z.object({
  salutation: nullableEnum(SALUTATIONS),
  familyName: text(),
  givenName: text(),
  middleName: text(),
  preferredName: text(),
  englishName: text(),
  /** As on a passport, in Latin letters. */
  familyNamePinyin: text(),
  givenNamePinyin: text(),
  pronouns: text(),
  gender: nullableEnum(GENDERS),
  birthDate: date(),
  nationality: text(),
  ethnicity: text(),
  idType: nullableEnum(ID_TYPES),
  idNumber: text(),
  maritalStatus: nullableEnum(MARITAL_STATUSES),
  politicalStatus: nullableEnum(POLITICAL_STATUSES),
  partyJoinDate: date(),
  height: nullableNumber(),
  weight: nullableNumber(),
  nativePlace: region(),
  /** 出生地: where they were born, which 籍贯 (where the family is from) does not say. */
  birthPlace: region(),
  studentOrigin: region(),
  household: region(),
  currentLocation: region(),
});

export const AddressSchema = z.object({
  country: text(),
  province: text(),
  city: text(),
  district: text(),
  street: text(),
  postcode: text(),
});

/** 学校类别. A school may be several of these; the applicant gives the highest. */
export const SCHOOL_TYPES = ['p985', 'p211', 'double_first_class', 'public', 'private', 'overseas'] as const;
/** 公司性质. */
export const COMPANY_TYPES = [
  'state_owned', 'private', 'foreign', 'joint_venture', 'listed', 'government', 'public_institution', 'non_profit', 'startup', 'other',
] as const;

export const ContactSchema = z.object({
  email: text(),
  phoneCountryCode: z.string().default('+86'),
  phone: text(),
  /** 备用手机, 备用邮箱: only for a box that asks for a second one. */
  altPhone: text(),
  altEmail: text(),
  wechat: text(),
  qq: text(),
  address: AddressSchema.prefault({}),
  linkedin: text(),
  github: text(),
  portfolio: text(),
  website: text(),
});

export const WorkRightsSchema = z.object({
  status: nullableEnum(WORK_RIGHTS_STATUSES),
  visaType: text(),
  visaExpiry: date(),
  requiresSponsorship: nullableBool(),
  hasFullWorkRights: nullableBool(),
});

export const JobIntentionSchema = z.object({
  positions: z.array(z.string()).default([]),
  cities: z.array(z.string()).default([]),
  industry: text(),
  employmentType: nullableEnum(EMPLOYMENT_TYPES),
  salaryMin: nullableNumber(),
  salaryMax: nullableNumber(),
  salaryCurrency: nullableEnum(SALARY_CURRENCIES),
  salaryPeriod: nullableEnum(SALARY_PERIODS),
  availableFrom: date(),
  noticePeriod: text(),
  /** An ordinary week, "mon 09:00-17:00" a line (src/editor/week.ts). A line that says nothing is skipped there. */
  week: z.array(z.string().max(20)).default([]),
  acceptAdjustment: nullableBool(),
  acceptRelocation: nullableBool(),
  howDidYouHear: text(),
});

export const EducationSchema = z.object({
  id: entryId(),
  school: text(),
  schoolEn: text(),
  country: text(),
  city: text(),
  degree: nullableEnum(DEGREES),
  educationType: nullableEnum(EDUCATION_TYPES),
  major: text(),
  minor: text(),
  department: text(),
  startDate: date(),
  endDate: endDate(),
  current: z.boolean().default(false),
  gpa: text(),
  gpaScale: text(),
  /** Out of 100, the plain or credit-weighted average, for forms that ask for it instead of a grade point. */
  averageMark: text(),
  ranking: text(),
  courses: text(),
  thesis: text(),
  honors: text(),
  researchArea: text(),
  schoolType: nullableEnum(SCHOOL_TYPES),
  /** 毕业证书编号 and 学位证书编号, which are two certificates. */
  diplomaNumber: text(),
  degreeNumber: text(),
});

export const WorkEntrySchema = z.object({
  id: entryId(),
  kind: z.enum(WORK_KINDS).default('full_time'),
  company: text(),
  position: text(),
  department: text(),
  city: text(),
  startDate: date(),
  endDate: endDate(),
  current: z.boolean().default(false),
  description: text(),
  companyIndustry: text(),
  companyType: nullableEnum(COMPANY_TYPES),
  companySize: text(),
  reportsTo: text(),
  teamSize: nullableNumber(),
  salary: text(),
  reasonForLeaving: text(),
  referenceName: text(),
  referencePhone: text(),
  mayContact: nullableBool(),
});

export const ProjectSchema = z.object({
  id: entryId(),
  name: text(),
  role: text(),
  startDate: date(),
  endDate: endDate(),
  current: z.boolean().default(false),
  description: text(),
  link: text(),
  company: text(),
  teamSize: nullableNumber(),
  tools: text(),
});

/** A piece of the applicant's own work (作品): its file is one from the file store, else the portfolio file is used. */
export const WorkSampleSchema = z.object({
  id: entryId(),
  title: text(),
  link: text(),
  description: text(),
  fileId: z.string().optional(),
});

export const CampusEntrySchema = z.object({
  id: entryId(),
  organization: text(),
  role: text(),
  startDate: date(),
  endDate: endDate(),
  current: z.boolean().default(false),
  description: text(),
  level: nullableEnum(AWARD_LEVELS),
});

/** 培训经历: a course taken outside school. */
export const TrainingSchema = z.object({
  id: entryId(),
  name: text(),
  organization: text(),
  city: text(),
  startDate: date(),
  endDate: endDate(),
  current: z.boolean().default(false),
  certificate: text(),
  description: text(),
});

export const PAPER_KINDS = ['paper', 'patent', 'software_copyright', 'book', 'report', 'other'] as const;
/** 论文, 专利, 软件著作权: something published or registered. */
export const PaperSchema = z.object({
  id: entryId(),
  title: text(),
  kind: nullableEnum(PAPER_KINDS),
  /** The journal, conference or office. */
  venue: text(),
  date: date(),
  /** 第一作者, 2 / 5, as the applicant puts it. */
  authorship: text(),
  number: text(),
  link: text(),
  description: text(),
});

export const AwardSchema = z.object({
  id: entryId(),
  name: text(),
  date: date(),
  level: nullableEnum(AWARD_LEVELS),
  issuer: text(),
  description: text(),
});

/** Language tests by the codes the option dictionary (`languageCert`) and the fill know them by. */
export const LANGUAGE_TESTS = [
  'cet4', 'cet6', 'tem4', 'tem8', 'ielts', 'toefl', 'toeic', 'pte', 'duolingo', 'jlpt_n1', 'jlpt_n2', 'jlpt_n3', 'other',
  'jlpt_n4', 'jlpt_n5', 'topik', 'bec', 'catti', 'gre', 'gmat', 'testdaf', 'delf', 'hsk', 'putonghua',
] as const;

/** One sitting of a test: which test, the score, and when (optional). */
export const LanguageTestSchema = z.object({
  test: nullableEnum(LANGUAGE_TESTS),
  score: text(),
  date: date(),
});

export const LanguageEntrySchema = z.object({
  id: entryId(),
  language: text(),
  proficiency: nullableEnum(PROFICIENCIES),
  /** Levels asked apart on some forms (听说能力, 读写能力). Empty: the overall level answers them. */
  listeningSpeaking: nullableEnum(PROFICIENCIES),
  readingWriting: nullableEnum(PROFICIENCIES),
  /** Free text, as written before the test list existed. Kept: older resumes and other surfaces still read it. */
  certificate: text(),
  score: text(),
  /** Tests sat in this language. A fill reads these before the certificate and score above. */
  tests: z.array(LanguageTestSchema).default([]),
});

export const CertificateSchema = z.object({
  id: entryId(),
  name: text(),
  date: date(),
  issuer: text(),
  number: text(),
  expiryDate: date(),
});

export const SkillSchema = z.object({
  id: entryId(),
  name: text(),
  level: text(),
  years: nullableNumber(),
});

export const FamilyMemberSchema = z.object({
  id: entryId(),
  name: text(),
  relationship: nullableEnum(RELATIONSHIPS),
  employer: text(),
  position: text(),
  phone: text(),
  politicalStatus: nullableEnum(POLITICAL_STATUSES),
  birthDate: date(),
  education: nullableEnum(DEGREES),
  address: text(),
});

export const EmergencyContactSchema = z.object({
  name: text(),
  relationship: nullableEnum(RELATIONSHIPS),
  phone: text(),
  email: text(),
  address: text(),
});

export const RefereeSchema = z.object({
  id: entryId(),
  name: text(),
  title: text(),
  company: text(),
  email: text(),
  phone: text(),
  relationship: text(),
  yearsKnown: text(),
});

const diversityAnswer = () => z.enum(DIVERSITY_ANSWERS).default('prefer_not_to_say');

export const DiversitySchema = z.object({
  indigenous: diversityAnswer(),
  disability: diversityAnswer(),
  genderIdentity: diversityAnswer(),
  veteran: diversityAnswer(),
  genderAnswer: z.enum(GENDER_ANSWERS).default('prefer_not_to_say'),
});

export const AttachmentsSchema = z.object({
  resumeFileId: z.string().optional(),
  photoFileId: z.string().optional(),
  transcriptFileId: z.string().optional(),
  portfolioFileId: z.string().optional(),
  coverLetterFileId: z.string().optional(),
  /** 毕业证, 学位证. */
  diplomaFileId: z.string().optional(),
  /** 四六级, 雅思: the certificate or score report. */
  languageCertFileId: z.string().optional(),
  certificatesFileId: z.string().optional(),
});

export const CustomAnswerSchema = z.object({
  question: text(),
  answer: text(),
});

// ---------------------------------------------------------------- variant & recipe (Schema v2)

export const TRANSFORM_PRESETS = [
  'none',
  'trim',
  'uppercase',
  'lowercase',
  'phone_local',
  'date_ym',
  'date_ymd',
] as const;

export const VARIANT_SECTIONS = [
  'education',
  'work',
  'projects',
  'works',
  'papers',
  'training',
  'campus',
  'awards',
  'languages',
  'certificates',
  'skills',
  'family',
  'referees',
] as const;

export const VariantSectionSchema = z.enum(VARIANT_SECTIONS);

export const VariantMetaSchema = z.object({
  targetRole: z.string().max(120).optional(),
  customSummary: z.string().max(4000).optional(),
  hiddenSections: z.array(VariantSectionSchema).max(16).optional(),
  /** Legacy: positions in the base list. Converted to `hiddenIds` when a profile is read. */
  hiddenIndices: z.record(z.string(), z.array(z.number().int().nonnegative()).max(100)).optional(),
  /** Entries of the base hidden in this variant, by entry `id`, per section. */
  hiddenIds: z.record(z.string(), z.array(z.string().max(64)).max(100)).optional(),
  sectionOrder: z.array(VariantSectionSchema).max(16).optional(),
  highlightedSkills: z.array(z.string().max(64)).max(60).optional(),
  jdKeywords: z.array(z.string().max(64)).max(60).optional(),
});

export const SiteRecipeFingerprintSchema = z.object({
  tag: z.string().min(1).max(32),
  role: z.string().max(64).optional(),
  inputType: z.string().max(32).optional(),
  nameAttr: z.string().max(128).optional(),
  autocomplete: z.string().max(64).optional(),
  placeholder: z.string().max(160).optional(),
  labelTokens: z.array(z.string().max(64)).max(24).default([]),
  structuralPath: z.string().max(256).optional(),
});

export const SiteRecipeRuleSchema = z.object({
  id: z.string().min(1).max(64),
  fingerprint: SiteRecipeFingerprintSchema,
  fieldKey: z.string().max(128).optional(),
  constantValue: z.string().max(2000).optional(),
  transformPreset: z.enum(TRANSFORM_PRESETS).default('none'),
});

export const SiteRecipeSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(120),
  hostPattern: z.string().min(1).max(160),
  pathPattern: z.string().max(160).optional(),
  enabled: z.boolean().default(true),
  updatedAt: z.number().int().nonnegative(),
  rules: z.array(SiteRecipeRuleSchema).max(200).default([]),
});

// ---------------------------------------------------------------- resume / profile

export const LOCALES = ['zh-CN', 'en-AU'] as const;

export const ResumeSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  locale: z.enum(LOCALES),
  linkedResumeId: z.string().optional(),
  variantOf: z.string().min(1).optional(),
  variantMeta: VariantMetaSchema.optional(),
  createdAt: z.number().default(() => Date.now()),
  updatedAt: z.number().default(() => Date.now()),
  basics: BasicsSchema.prefault({}),
  contact: ContactSchema.prefault({}),
  workRights: WorkRightsSchema.prefault({}),
  jobIntention: JobIntentionSchema.prefault({}),
  questions: QuestionsSchema.prefault({}),
  education: z.array(EducationSchema).default([]),
  work: z.array(WorkEntrySchema).default([]),
  projects: z.array(ProjectSchema).default([]),
  works: z.array(WorkSampleSchema).default([]),
  papers: z.array(PaperSchema).default([]),
  training: z.array(TrainingSchema).default([]),
  campus: z.array(CampusEntrySchema).default([]),
  awards: z.array(AwardSchema).default([]),
  languages: z.array(LanguageEntrySchema).default([]),
  certificates: z.array(CertificateSchema).default([]),
  skills: z.array(SkillSchema).default([]),
  family: z.array(FamilyMemberSchema).default([]),
  emergencyContact: EmergencyContactSchema.prefault({}),
  referees: z.array(RefereeSchema).default([]),
  diversity: DiversitySchema.prefault({}),
  selfIntroduction: text(),
  hobbies: text(),
  attachments: AttachmentsSchema.prefault({}),
  /** How it looks on paper. Absent: the first template as it comes. */
  layout: ResumeLayoutSchema.optional(),
  customAnswers: z.array(CustomAnswerSchema).default([]),
});

export const CURRENT_SCHEMA_VERSION = 3 as const;

const templateText = () => z.string().max(4000).optional();
/** One language's long-text templates (src/answers/templates.ts); a kind left out uses the default. */
export const AnswerTemplateSetSchema = z.object({
  coverLetter: templateText(),
  whyUs: templateText(),
  strengths: templateText(),
  careerPlan: templateText(),
});
export const AnswerTemplatesSchema = z.object({ zh: AnswerTemplateSetSchema.optional(), en: AnswerTemplateSetSchema.optional() });
export type AnswerTemplates = z.infer<typeof AnswerTemplatesSchema>;

export const SettingsSchema = z.object({
  uiLanguage: z.enum(['auto', 'zh', 'en']).default('auto'),
  previewBeforeFill: z.boolean().default(false),
  mappingPresetId: z.string().optional(),
  aiLayerMode: z.enum(['bm25_only', 'auto_local', 'ollama']).optional(),
  ollamaEnabled: z.boolean().optional(),
  ollamaEndpoint: z.string().optional(),
  ollamaModel: z.string().optional(),
  vaultIdleTimeoutMinutes: z.number().int().min(1).max(240).optional(),
  /** Whether a fill writes an identity number (see sensitive.ts) or leaves it empty and says so. */
  sensitiveFields: z.enum(SENSITIVE_FIELD_MODES).default(DEFAULT_SENSITIVE_FIELD_MODE),
  /** When sensitiveFields was last chosen, so that sync keeps the newer choice. Absent: never chosen here. */
  sensitiveFieldsUpdatedAt: z.number().int().nonnegative().optional(),
  /** The applicant's own long-text templates. Absent: the defaults. */
  answerTemplates: AnswerTemplatesSchema.optional(),
  /** What an uploaded resume is called, as `{{name}}-{{school}}`. Absent: as the file is. */
  uploadFileName: z.string().max(120).optional(),
  /** Applications the applicant means to send a week. Absent: no goal. */
  weeklyGoal: z.number().int().min(1).max(200).optional(),
  /** Whether a drafted long-text answer offers a rewrite by the local AI. Absent: off. */
  longTextAiRewrite: z.boolean().optional(),
});

export const ProfileSchema = z.object({
  schemaVersion: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  resumes: z.array(ResumeSchema).default([]),
  activeResumeId: z.string().nullable().default(null),
  settings: SettingsSchema.prefault({}),
  recipes: z.array(SiteRecipeSchema).optional(),
  /** Written answers kept for use again, whichever resume is in use. */
  answerLibrary: z.array(SavedAnswerSchema).optional(),
  /** Answers to an employer's own questions, for its next form. */
  siteAnswers: z.array(SiteAnswerSchema).optional(),
  /** Short questions many employers ask, answered once for all of them. */
  commonAnswers: z.array(CommonAnswerSchema).optional(),
  /** What the applicant changed after a fill and asked to have done that way again. */
  taught: z.array(TaughtRuleSchema).optional(),
  /** Careers pages and searches to go back to. */
  watchPages: z.array(WatchPageSchema).optional(),
  /** What went well at work, written down on the day. */
  workNotes: z.array(WorkNoteSchema).optional(),
});

// ---------------------------------------------------------------- types

export type TransformPreset = (typeof TRANSFORM_PRESETS)[number];
export type VariantSection = (typeof VARIANT_SECTIONS)[number];
export type VariantMeta = z.infer<typeof VariantMetaSchema>;
export type SiteRecipeFingerprint = z.infer<typeof SiteRecipeFingerprintSchema>;
export type SiteRecipeRule = z.infer<typeof SiteRecipeRuleSchema>;
export type SiteRecipe = z.infer<typeof SiteRecipeSchema>;

export type Region = z.infer<typeof RegionSchema>;
export type Basics = z.infer<typeof BasicsSchema>;
export type WorkSample = z.infer<typeof WorkSampleSchema>;
export type Paper = z.infer<typeof PaperSchema>;
export type Training = z.infer<typeof TrainingSchema>;
export type Address = z.infer<typeof AddressSchema>;
export type Contact = z.infer<typeof ContactSchema>;
export type WorkRights = z.infer<typeof WorkRightsSchema>;
export type JobIntention = z.infer<typeof JobIntentionSchema>;
export type Education = z.infer<typeof EducationSchema>;
export type WorkEntry = z.infer<typeof WorkEntrySchema>;
export type Project = z.infer<typeof ProjectSchema>;
export type CampusEntry = z.infer<typeof CampusEntrySchema>;
export type Award = z.infer<typeof AwardSchema>;
export type LanguageEntry = z.infer<typeof LanguageEntrySchema>;
export type LanguageTest = z.infer<typeof LanguageTestSchema>;
export type LanguageTestCode = (typeof LANGUAGE_TESTS)[number];
export type Certificate = z.infer<typeof CertificateSchema>;
export type Skill = z.infer<typeof SkillSchema>;
export type FamilyMember = z.infer<typeof FamilyMemberSchema>;
export type EmergencyContact = z.infer<typeof EmergencyContactSchema>;
export type Referee = z.infer<typeof RefereeSchema>;
export type Diversity = z.infer<typeof DiversitySchema>;
export type GenderAnswer = (typeof GENDER_ANSWERS)[number];
export type Attachments = z.infer<typeof AttachmentsSchema>;
export type CustomAnswer = z.infer<typeof CustomAnswerSchema>;
export type Resume = z.infer<typeof ResumeSchema>;
/** Minimal input accepted by `ResumeSchema.parse`. */
export type ResumeInput = z.input<typeof ResumeSchema>;
export type Settings = z.infer<typeof SettingsSchema>;
export type Profile = z.infer<typeof ProfileSchema>;
export type Locale = (typeof LOCALES)[number];
