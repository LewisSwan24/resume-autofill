// Data minimisation: the resume a frame receives. `buildResumeSubset` copies from the real resume only the
// leaves a frame's `FrameNeeds` imply; everything else is the schema default / empty value.
//
// Granularity (chosen on purpose):
//  - single modules (basics, contact, ...): per leaf — exactly the requested keys plus the leaves their
//    values are computed from (FIELD_DEPS);
//  - repeated sections the frame has (`needs.repeatSections`): per MODULE — every leaf of every entry, so
//    cards added during the fill (which may expose fields the first card did not) can still be filled;
//  - an array module that only appears through requested keys (no section recognised): all entries
//    (card alignment needs the count) but only the requested leaves + alignment leaves;
//  - attachments: only the file ids of the requested attachment keys.
// Never copied: title, linkedResumeId, timestamps, the resume's own customAnswers, any module nothing asked for.
import { taughtFor, taughtIn, type FormResume } from '../library/taught';
import { askKey } from '../library/askKey';
import {
  ATTACHMENT_PROP,
  ENTRY_ALIGNMENT_FIELDS,
  ENTRY_LEAF_SOURCES,
  expandFieldKeys,
  isArrayModuleName,
  isAttachmentKey,
  sectionModule,
  ARRAY_MODULE_NAMES,
  type ArrayModuleName,
  isEmptyNeeds,
  type FrameNeeds,
} from '../engine/fieldDeps';
import {
  AwardSchema,
  CampusEntrySchema,
  CertificateSchema,
  EducationSchema,
  FamilyMemberSchema,
  LanguageEntrySchema,
  PaperSchema,
  ProjectSchema,
  RefereeSchema,
  ResumeSchema,
  SkillSchema,
  TrainingSchema,
  WorkEntrySchema,
  WorkSampleSchema,
  type Resume,
  type SensitiveFieldMode,
} from '../schema';

type Bag = Record<string, unknown>;

const ENTRY_SCHEMAS: Record<ArrayModuleName, { parse(input: unknown): unknown }> = {
  education: EducationSchema,
  work: WorkEntrySchema,
  projects: ProjectSchema,
  works: WorkSampleSchema,
  papers: PaperSchema,
  training: TrainingSchema,
  campus: CampusEntrySchema,
  awards: AwardSchema,
  languages: LanguageEntrySchema,
  certificates: CertificateSchema,
  skills: SkillSchema,
  family: FamilyMemberSchema,
  referees: RefereeSchema,
};

const SINGLE_MODULES = ['basics', 'contact', 'workRights', 'jobIntention', 'questions', 'emergencyContact', 'diversity'] as const;
const MISC_FIELDS = ['selfIntroduction', 'hobbies'] as const;

/** `contact.<key>` → `contact.address.<prop>` (mirrors ADDRESS_FIELDS in engine/values.ts). */
const ADDRESS_PROP: Readonly<Record<string, string>> = {
  addressCountry: 'country',
  addressProvince: 'province',
  addressCity: 'city',
  addressDistrict: 'district',
  addressStreet: 'street',
  postcode: 'postcode',
};

const clone = <T>(v: T): T => (v === undefined ? v : structuredClone(v));

const answersAsked = (resume: Resume, needs: FrameNeeds): Resume['customAnswers'] => {
  const asked = new Set((needs.asked ?? []).map(askKey));
  return asked.size === 0 ? [] : resume.customAnswers.filter((a) => asked.has(askKey(a.question))).map((a) => ({ ...a }));
};

/** A frame that recognises nothing, and asks nothing that was answered here before, gets nothing at all. */
export const nothingFor = (resume: Resume, needs: FrameNeeds): boolean => isEmptyNeeds(needs) && answersAsked(resume, needs).length === 0;

/**
 * Minimal copy of `resume` for a frame with these needs. Schema-valid; unrequested leaves hold schema
 * defaults (the contact country code is blanked instead of the `+86` default). Entry counts of the
 * array modules in play are preserved so `ensureCards` / card alignment behave as with the full resume.
 */
export function buildResumeSubset(
  resume: Resume,
  needs: FrameNeeds,
  opts: { sensitiveFields?: SensitiveFieldMode } = {},
): Resume {
  const attachmentKeys = new Set(needs.attachmentKeys);
  const requested = expandFieldKeys(needs.fieldKeys.filter((k) => !isAttachmentKey(k)));
  for (const k of needs.fieldKeys) if (isAttachmentKey(k)) attachmentKeys.add(k);

  // `id` is opaque and the schema wants it non-empty; `locale` drives derived values and labels.
  const out = ResumeSchema.parse({
    id: resume.id,
    title: '',
    locale: resume.locale,
    createdAt: 0,
    updatedAt: 0,
    contact: { phoneCountryCode: '' },
  }) as Resume;
  const outBag = out as unknown as Bag;
  const srcBag = resume as unknown as Bag;

  const arrayLeaves = new Map<ArrayModuleName, Set<string>>();
  for (const key of requested) {
    const dot = key.indexOf('.');
    if (dot < 0) continue;
    const module = key.slice(0, dot);
    const field = key.slice(dot + 1);

    if (module === 'misc') {
      if ((MISC_FIELDS as readonly string[]).includes(field)) outBag[field] = srcBag[field];
    } else if (isArrayModuleName(module)) {
      let leaves = arrayLeaves.get(module);
      if (!leaves) arrayLeaves.set(module, (leaves = new Set()));
      leaves.add(field);
    } else if ((SINGLE_MODULES as readonly string[]).includes(module)) {
      const target = outBag[module] as Bag;
      const source = srcBag[module] as Bag;
      if (module === 'contact' && field in ADDRESS_PROP) {
        const prop = ADDRESS_PROP[field]!;
        (target.address as Bag)[prop] = (source.address as Bag)[prop];
      } else if (field in target && !(module === 'contact' && field === 'address')) {
        target[field] = clone(source[field]);
      }
    }
    // attachments.* and unknown keys: nothing to copy here
  }

  // An identity or passport number stays home unless the applicant chose to fill it and this page asks for it.
  if (opts.sensitiveFields !== 'fill') (outBag.basics as Bag).idNumber = '';

  // Not a field of its own on any page: it says how the gender field is answered.
  if (requested.has('basics.gender')) {
    (outBag.diversity as Bag).genderAnswer = (srcBag.diversity as Bag).genderAnswer;
  }

  // Array modules: whole module for a repeated section, requested leaves for a module reached by key only.
  const wholeModules = new Set<ArrayModuleName>();
  for (const section of needs.repeatSections) {
    const m = sectionModule(section);
    if (m) wholeModules.add(m);
  }
  for (const module of ARRAY_MODULE_NAMES) {
    const entries = srcBag[module] as Bag[];
    if (wholeModules.has(module)) {
      outBag[module] = entries.map((e) => clone(e));
    } else if (arrayLeaves.has(module)) {
      const asked = arrayLeaves.get(module)!;
      const sources = [...asked].flatMap((leaf) => ENTRY_LEAF_SOURCES[module]?.[leaf] ?? []);
      const leaves = new Set([...asked, ...(ENTRY_ALIGNMENT_FIELDS[module] ?? []), ...sources]);
      outBag[module] = entries.map((entry) => {
        const copy = ENTRY_SCHEMAS[module].parse({}) as Bag;
        for (const leaf of leaves) if (leaf in copy) copy[leaf] = clone(entry[leaf]);
        return copy;
      });
    }
  }

  // `resume.customAnswers` holds what was answered on this employer's site; the frame gets the ones it asks for.
  out.customAnswers = answersAsked(resume, needs);
  // The same of what was taught: only about the boxes this frame has.
  const taught = taughtFor(taughtIn(resume), new Set(needs.fieldKeys));
  if (taught.length > 0) (out as FormResume).taught = taught;

  // Attachments: file ids of the requested upload controls only.
  for (const key of attachmentKeys) {
    const prop = ATTACHMENT_PROP[key];
    const id = resume.attachments[prop];
    if (id) out.attachments[prop] = id;
  }
  return out;
}
