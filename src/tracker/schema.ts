// Shared application tracker schema (zod v4), aligned with mobile/app/src/store/appStateStore.ts.
import { z } from 'zod';

export const APPLICATIONS_MAX = 500;
export const UNTOUCHED_MAX = 30;
export const HISTORY_MAX = 20;

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const YMD = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

export function isHttpUrl(value: string): boolean {
  try {
    const { protocol } = new URL(value);
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}

function isRealDate(value: string): boolean {
  const [y, m, d] = value.split('-').map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

export const APPLICATION_STATUSES = ['wish', 'filling', 'submitted', 'interview', 'closed'] as const;
export const ApplicationStatusSchema = z.enum(APPLICATION_STATUSES);

export const APPLICATION_OUTCOMES = ['pending', 'offer', 'rejected', 'withdrawn'] as const;
export const ApplicationOutcomeSchema = z.enum(APPLICATION_OUTCOMES);

export const DeadlineSchema = z.object({
  date: z.string().regex(YMD).refine(isRealDate),
  time: z.string().regex(HHMM).optional(),
});

export const EVENTS_MAX = 30;
/** What an application has on the calendar: 笔试 or 测评, 面试, a reply an offer waits for, anything else. */
export const EVENT_KINDS = ['test', 'interview', 'offer', 'other'] as const;
export const EVENT_RESULTS = ['waiting', 'passed', 'failed'] as const;

export const ASKED_MAX = 30;
/** A question an interviewer asked, and what the applicant said or would say next time. */
export const AskedSchema = z.object({ question: z.string().min(1).max(300), note: z.string().max(4000).default('') });

export const ApplicationEventSchema = z.object({
  id: z.string().min(1).max(64),
  kind: z.enum(EVENT_KINDS),
  /** Local wall clock, as a deadline is. No time: the whole day. */
  date: z.string().regex(YMD).refine(isRealDate),
  time: z.string().regex(HHMM).optional(),
  minutes: z.number().int().min(5).max(1440).optional(),
  /** 一面, HR 面, 在线测评. */
  title: z.string().max(80).default(''),
  /** An address, a meeting link or a meeting number. */
  place: z.string().max(500).default(''),
  notes: z.string().max(4000).default(''),
  done: z.boolean().default(false),
  result: z.enum(EVENT_RESULTS).optional(),
  /** The phone tells the applicant the day before and on the day. */
  remind: z.boolean().optional(),
  asked: z.array(AskedSchema).max(ASKED_MAX).optional(),
  /** The time as it was given, on another place's clock. `date` and `time` are always this device's. */
  there: z.object({ zone: z.string().min(1).max(64), date: z.string().regex(YMD).refine(isRealDate), time: z.string().regex(HHMM) }).optional(),
});

export const JOB_TEXT_MAX = 8000;
/** What the job page said, kept because the page is often gone by the interview. */
export const JobInfoSchema = z.object({
  text: z.string().max(JOB_TEXT_MAX).default(''),
  city: z.string().max(80).default(''),
  salary: z.string().max(80).default(''),
  savedAt: z.number().int().nonnegative(),
});

export const LETTER_MAX = 12_000;
export const LetterSchema = z.object({
  text: z.string().max(LETTER_MAX),
  /** The person it is addressed to. */
  to: z.string().max(80).default(''),
  resumeId: z.string().max(64).optional(),
  updatedAt: z.number().int().nonnegative(),
});

export const OFFER_CRITERIA = ['growth', 'team', 'balance', 'place', 'stability'] as const;
const Money = z.number().min(0).max(1_000_000_000).optional();
/** What an offer gives, as the applicant noted it. The day to answer by is a date of kind "offer". */
export const OfferSchema = z.object({
  currency: z.string().regex(/^[A-Z]{3}$/),
  period: z.enum(['month', 'year']),
  base: Money,
  /** 13 薪: how many monthly pays a year has. */
  months: z.number().min(1).max(36).default(12),
  bonus: Money,
  allowance: Money,
  stock: Money,
  signOn: Money,
  startDate: z.union([z.literal(''), z.string().regex(YMD).refine(isRealDate)]).default(''),
  hours: z.string().max(200).default(''),
  notes: z.string().max(4000).default(''),
  ratings: z.partialRecord(z.enum(OFFER_CRITERIA), z.number().int().min(1).max(5)).default({}),
  /** The applicant took this one. */
  accepted: z.boolean().optional(),
  updatedAt: z.number().int().nonnegative(),
});

export const TASKS_MAX = 30;
/** Something to do or to get ready for one application, with a day it is needed by if there is one. */
export const TaskSchema = z.object({
  id: z.string().min(1).max(64),
  text: z.string().min(1).max(120),
  done: z.boolean().default(false),
  due: z.string().regex(YMD).refine(isRealDate).optional(),
});

export const CONTACTS_MAX = 6;
/** Who to talk to about one application, and which account the applicant has there. Never a password. */
export const PeopleSchema = z.object({
  contacts: z
    .array(
      z.object({
        id: z.string().min(1).max(64),
        name: z.string().max(80).default(''),
        role: z.string().max(80).default(''),
        email: z.string().max(200).default(''),
        phone: z.string().max(80).default(''),
      }),
    )
    .max(CONTACTS_MAX)
    .default([]),
  login: z.string().max(200).default(''),
  updatedAt: z.number().int().nonnegative(),
});

export const TAGS_MAX = 8;
export const TagSchema = z.string().trim().min(1).max(20);

export const STATUS_LOG_MAX = 20;
/** When an application came into each state. */
export const StatusLogSchema = z.object({ status: ApplicationStatusSchema, at: z.number().int().nonnegative() });

export const PRACTICE_MAX = 80;
/** How the applicant thought an answer went, the last time they practised it. */
export const PracticeSchema = z.object({
  question: z.string().min(1).max(300),
  level: z.enum(['again', 'close', 'good']),
  seconds: z.number().int().min(0).max(3600).default(0),
  at: z.number().int().nonnegative(),
});

export const SENT_ROWS_MAX = 200;
export const SENT_LABEL_MAX = 160;
export const SENT_VALUE_MAX = 4000;
/** All of one copy together, so that many applications still fit in the storage. */
export const SENT_TOTAL_MAX = 24_000;
/** `reach`: known for a phone number or part of an address when it was kept, whatever its label says. */
export const SentRowSchema = z.object({ label: z.string().min(1).max(SENT_LABEL_MAX), value: z.string().min(1).max(SENT_VALUE_MAX), reach: z.literal(true).optional() });
/** The answers in the form, as the applicant asked to keep them. `phones`: phone numbers and addresses too, because they said so. */
export const SentCopySchema = z.object({ rows: z.array(SentRowSchema).max(SENT_ROWS_MAX), updatedAt: z.number().int().nonnegative(), phones: z.literal(true).optional() });

export const PAUSED_DAYS = 30;
export const PAUSED_OPEN_MAX = 12;
export const PAUSED_LABEL_MAX = 80;
export const PAUSED_SECTIONS_MAX = 4;
/** Where a form was left half done: the page and the questions still open there, never an answer. */
export const PausedSchema = z.object({
  at: z.number().int().nonnegative(),
  url: z.string().max(2048).refine(isHttpUrl),
  page: z.number().int().min(1).max(99),
  /** The resume's own names of the parts this page asks for. */
  sections: z.array(z.string().max(40)).max(PAUSED_SECTIONS_MAX).default([]),
  open: z.array(z.string().min(1).max(PAUSED_LABEL_MAX)).max(PAUSED_OPEN_MAX).default([]),
  more: z.number().int().min(0).max(1000).default(0),
});

/** Where the applicant found the job, the referral code they got, and who gave it. */
export const ViaSchema = z.object({ source: z.string().max(40).default(''), code: z.string().max(40).default(''), name: z.string().max(40).default('') });

export const ENDING_STAGES = ['screen', 'test', 'interview', 'later', 'offer'] as const;
export const ENDING_REASONS = ['experience', 'skills', 'test', 'interview', 'degree', 'rights', 'pay', 'filled', 'noReply', 'betterOffer', 'place', 'work', 'process', 'other'] as const;
export const ENDING_LESSON_MAX = 1000;
/** How an application ended: how far it got, why, and what the applicant would do differently. */
export const EndingSchema = z.object({
  /** Only where the applicant said so; otherwise it is read from the dates. */
  stage: z.enum(ENDING_STAGES).optional(),
  reasons: z.array(z.enum(ENDING_REASONS)).max(ENDING_REASONS.length).default([]),
  lesson: z.string().max(ENDING_LESSON_MAX).default(''),
  updatedAt: z.number().int().nonnegative(),
});

export const FillEntrySchema = z.object({
  at: z.number().int().nonnegative(),
  resumeId: z.string().min(1).max(64).optional(),
  variantId: z.string().min(1).max(64).optional(),
  variantTitle: z.string().min(1).max(120).optional(),
  locale: z.string().max(16).optional(),
  filled: z.number().int().min(0).max(10_000),
  attention: z.number().int().min(0).max(10_000),
  skipped: z.number().int().min(0).max(10_000),
  undone: z.boolean().default(false),
});

export const ApplicationRecordSchema = z.object({
  id: z.string().min(1).max(64),
  url: z.string().max(2048).refine(isHttpUrl),
  host: z.string().min(1).max(253),
  title: z.string().max(80).optional(),
  company: z.string().max(80).default(''),
  companyGuessed: z.boolean().default(true),
  position: z.string().max(80).default(''),
  status: ApplicationStatusSchema.default('wish'),
  outcome: ApplicationOutcomeSchema.optional(),
  variantId: z.string().min(1).max(64).optional(),
  variantTitle: z.string().min(1).max(120).optional(),
  statusAt: z.number().int().nonnegative(),
  deadline: DeadlineSchema.optional(),
  remind: z.boolean().default(false),
  notes: z.string().max(1000).default(''),
  createdAt: z.number().int().nonnegative(),
  openedAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
  history: z.array(FillEntrySchema).max(HISTORY_MAX).default([]),
  events: z.array(ApplicationEventSchema).max(EVENTS_MAX).optional(),
  job: JobInfoSchema.optional(),
  letter: LetterSchema.optional(),
  offer: OfferSchema.optional(),
  sent: SentCopySchema.optional(),
  paused: PausedSchema.optional(),
  via: ViaSchema.optional(),
  ending: EndingSchema.optional(),
  tasks: z.array(TaskSchema).max(TASKS_MAX).optional(),
  people: PeopleSchema.optional(),
  practice: z.array(PracticeSchema).max(PRACTICE_MAX).optional(),
  log: z.array(StatusLogSchema).max(STATUS_LOG_MAX).optional(),
  tags: z.array(TagSchema).max(TAGS_MAX).optional(),
  star: z.literal(true).optional(),
  /** Records the applicant said are another job, though they look the same. */
  distinct: z.array(z.string().max(64)).max(20).optional(),
});

export type ApplicationStatus = z.infer<typeof ApplicationStatusSchema>;
export type ApplicationOutcome = z.infer<typeof ApplicationOutcomeSchema>;
export type Deadline = z.infer<typeof DeadlineSchema>;
export type FillEntry = z.infer<typeof FillEntrySchema>;
export type ApplicationEvent = z.infer<typeof ApplicationEventSchema>;
export type EventKind = ApplicationEvent['kind'];
export type EventResult = NonNullable<ApplicationEvent['result']>;
export type Asked = z.infer<typeof AskedSchema>;
export type Offer = z.infer<typeof OfferSchema>;
export type OfferCriterion = (typeof OFFER_CRITERIA)[number];
export type PracticeMark = z.infer<typeof PracticeSchema>;
export type PracticeLevel = PracticeMark['level'];
export type ApplicationTask = z.infer<typeof TaskSchema>;
export type People = z.infer<typeof PeopleSchema>;
export type Contact = People['contacts'][number];
export type SentRow = z.infer<typeof SentRowSchema>;
export type Paused = z.infer<typeof PausedSchema>;
export type SentCopy = z.infer<typeof SentCopySchema>;
export type Via = z.infer<typeof ViaSchema>;
export type Ending = z.infer<typeof EndingSchema>;
export type EndingStage = (typeof ENDING_STAGES)[number];
export type EndingReason = (typeof ENDING_REASONS)[number];
export type Letter = z.infer<typeof LetterSchema>;
export type JobInfo = z.infer<typeof JobInfoSchema>;
export type ApplicationRecord = z.infer<typeof ApplicationRecordSchema>;

const holderOf = (root: unknown, path: readonly PropertyKey[]): Record<PropertyKey, unknown> | undefined =>
  path.slice(0, -1).reduce<unknown>((at, key) => (at as Record<PropertyKey, unknown> | undefined)?.[key], root) as Record<PropertyKey, unknown> | undefined;

/** Where a form was left goes when the application is sent, and after thirty days. */
export function withoutOldPause(record: ApplicationRecord, now: number): ApplicationRecord {
  const { paused, ...rest } = record;
  if (!paused || ((record.status === 'wish' || record.status === 'filling') && now - paused.at < PAUSED_DAYS * 86_400_000)) return record;
  return rest;
}

/**
 * A record as the schema wants it. One part that does not fit, such as a note a little too long or a day that does not
 * exist, is shortened or left out by itself: the rest of the application is not lost with it. Null when what makes it
 * a record is missing, such as its address.
 */
export function readRecord(raw: unknown): ApplicationRecord | null {
  let at = raw;
  for (let round = 0; round < 6; round++) {
    const parsed = ApplicationRecordSchema.safeParse(at);
    if (parsed.success) return withoutOldPause(parsed.data, Date.now());
    if (typeof raw !== 'object' || raw === null) return null;
    if (at === raw) at = structuredClone(raw);
    // Later places in a list first, so that taking one out does not move the others.
    for (const issue of [...parsed.error.issues].reverse()) {
      const holder = holderOf(at, issue.path);
      const key = issue.path[issue.path.length - 1];
      if (!holder || key === undefined) return null;
      const value = holder[key];
      if (issue.code === 'too_big' && typeof value === 'string') holder[key] = value.slice(0, Number(issue.maximum)).replace(/[\uD800-\uDBFF]$/, '');
      else if (issue.code === 'too_big' && Array.isArray(value)) holder[key] = value.slice(0, Number(issue.maximum));
      else if (Array.isArray(holder)) holder.splice(Number(key), 1);
      // Something the part cannot do without: the part goes, and the application stays.
      else if (value === undefined && issue.path.length > 1) {
        const above = holderOf(at, issue.path.slice(0, -1));
        const name = issue.path[issue.path.length - 2]!;
        if (Array.isArray(above)) above.splice(Number(name), 1);
        else if (above) delete above[name];
      } else delete holder[key];
    }
  }
  return null;
}
