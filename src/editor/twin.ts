// A resume begun in the other language from the one there is. What reads the same in both comes along, and so do names with
// one usual translation (majors, cities, common jobs). Everything else stays empty and is listed for the applicant to
// write, with the words of the first resume beside it. Pure; no sentence is translated.
import { termIn } from '../dictionary/terms';
import type { Locale, Resume } from '../schema';
import { getModule, newEntry, type ArrayModuleName, type FieldMeta, type ModuleName } from './modules';
import { createResume, getByPath, newResumeId, setByPath } from './mutations';
import { SAME_TEXT, pairUp, titleOf } from './pair';

type Entry = Record<string, unknown>;
type Language = 'zh' | 'en';

const languageOf = (r: Resume): Language => (r.locale.startsWith('zh') ? 'zh' : 'en');
const HAN = /\p{Script=Han}/u;
const written = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

const OBJECTS = ['basics', 'contact', 'workRights', 'jobIntention', 'emergencyContact'] as const;
const LISTS = [
  'education', 'work', 'projects', 'works', 'papers', 'training', 'campus', 'awards', 'languages', 'certificates', 'skills', 'family', 'referees',
] as const satisfies readonly ArrayModuleName[];

/** Beside SAME_TEXT: what reads the same in the parts the check of the two leaves out. */
const SAME_MORE: Partial<Record<ModuleName, readonly string[]>> = {
  basics: ['familyNamePinyin', 'givenNamePinyin'],
  emergencyContact: ['phone', 'email'],
  family: ['phone'],
  referees: ['email', 'phone'],
  work: ['referencePhone'],
};
/** Sought or answered for one market: never carried to the other. */
const NOT_CARRIED: Partial<Record<ModuleName, readonly string[]>> = {
  jobIntention: ['salaryMin', 'salaryMax', 'salaryCurrency', 'salaryPeriod', 'availableFrom', 'noticePeriod', 'howDidYouHear', 'acceptAdjustment', 'acceptRelocation'],
  work: ['salary', 'mayContact'],
  contact: ['phoneCountryCode'],
};
/** Words no list of things to write should ask for: a name in the other script, or a detail few would repeat. */
const NOT_ASKED: Partial<Record<ModuleName, readonly string[]>> = {
  basics: ['preferredName', 'middleName', 'englishName', 'pronouns', 'ethnicity', 'nationality'],
  education: ['schoolEn'],
};

/** A value in the other language: the same when it has no language, its usual translation, or null. */
function carried(value: unknown, to: Language): unknown {
  if (typeof value === 'string') {
    if (!value.trim()) return null;
    return HAN.test(value) || /\p{L}/u.test(value) ? termIn(to, value) : value;
  }
  if (Array.isArray(value)) {
    // A choice out of three left out would move the others up: all of them or none.
    const all = value.map((v) => carried(v, to));
    return all.length > 0 && all.every((v) => v !== null) ? all : null;
  }
  if (value && typeof value === 'object') {
    // A place: its parts down to the first one that is not known.
    const out: Entry = {};
    for (const [key, part] of Object.entries(value)) {
      const next = typeof part === 'string' ? carried(part, to) : part;
      out[key] = next ?? '';
    }
    return out;
  }
  return value ?? null;
}

function carryFields(module: ModuleName, from: Entry, into: Entry, to: Language): Entry {
  let next = into;
  const same = [...(SAME_TEXT[module] ?? []), ...(SAME_MORE[module] ?? [])];
  for (const field of getModule(module).fields) {
    if (NOT_CARRIED[module]?.includes(field.key)) continue;
    const value = getByPath(from, field.key);
    const words = field.input === 'text' || field.input === 'textarea' || field.input === 'list' || field.input === 'region';
    const result = words && !same.includes(field.key) ? carried(value, to) : value;
    if (result !== null && result !== undefined && result !== '') next = setByPath(next, field.key, structuredClone(result));
    if (field.currentKey) next = setByPath(next, field.currentKey, from[field.currentKey]);
  }
  return next;
}

/** `source` with what it inherits already filled in. The new resume is linked to it. */
export function twinOf(source: Resume, input: { title: string; locale: Locale; id?: string; now?: number }): Resume {
  const id = input.id ?? newResumeId();
  const fresh = createResume({ title: input.title, locale: input.locale, id, ...(input.now === undefined ? {} : { now: input.now }) });
  const to = languageOf(fresh);
  let twin: Resume = { ...fresh, linkedResumeId: source.id };
  for (const module of OBJECTS) twin = { ...twin, [module]: carryFields(module, source[module] as Entry, twin[module] as Entry, to) };
  // The number is dialled from where it was given, so its calling code comes with it.
  if (written(source.contact.phone)) twin = { ...twin, contact: { ...twin.contact, phoneCountryCode: source.contact.phoneCountryCode } };

  const b = source.basics;
  if (to === 'en') {
    // An English form asks for the name as on the passport.
    const latin = (own: string, pinyin: string) => pinyin.trim() || (HAN.test(own) ? '' : own.trim());
    twin = { ...twin, basics: { ...twin.basics, familyName: latin(b.familyName, b.familyNamePinyin), givenName: latin(b.givenName, b.givenNamePinyin) } };
  }

  for (const module of LISTS) {
    const list = (source[module] as Entry[]).map((from) => {
      const entry = carryFields(module, from, newEntry(module) as Entry, to);
      if (Array.isArray(from.tests)) entry.tests = structuredClone(from.tests);
      if (module === 'education') {
        const [school, schoolEn] = [written(from.school), written(from.schoolEn)];
        if (to === 'en' && schoolEn) entry.school = schoolEn;
        if (to === 'zh' && !schoolEn && school && !HAN.test(school)) entry.schoolEn = school;
      }
      // A tool's name is the same in both: Python, Figma.
      if (module === 'skills' && !HAN.test(written(from.name))) entry.name = from.name;
      return entry;
    });
    twin = { ...twin, [module]: list } as Resume;
  }
  const photo = source.attachments.photoFileId;
  return photo ? { ...twin, attachments: { ...twin.attachments, photoFileId: photo } } : twin;
}

export interface Unwritten {
  module: ModuleName;
  /** The entry, in the resume where the words are missing. */
  index?: number;
  field: FieldMeta;
  /** What the other resume calls the entry. */
  title: string;
  /** The other resume's words. */
  words: string;
  /** The usual translation, where there is one. */
  usual: string | null;
}

const asWords = (value: unknown): string => (Array.isArray(value) ? value.filter((v) => typeof v === 'string' && v.trim()).join(', ') : written(value));

/** Words `other` has and `resume` lacks, entry by entry. Both with what they inherit filled in. */
export function unwritten(resume: Resume, other: Resume): Unwritten[] {
  const to = languageOf(resume);
  const out: Unwritten[] = [];
  const look = (module: ModuleName, mine: Entry, theirs: Entry, title: string, index?: number) => {
    const skip = [...(SAME_TEXT[module] ?? []), ...(SAME_MORE[module] ?? []), ...(NOT_CARRIED[module] ?? []), ...(NOT_ASKED[module] ?? [])];
    for (const field of getModule(module).fields) {
      if (!['text', 'textarea', 'list'].includes(field.input) || skip.includes(field.key)) continue;
      const words = asWords(getByPath(theirs, field.key));
      if (!words || asWords(getByPath(mine, field.key))) continue;
      const usual = carried(getByPath(theirs, field.key), to);
      out.push({ module, ...(index === undefined ? {} : { index }), field, title, words, usual: usual === null ? null : asWords(usual) });
    }
  };
  for (const module of ['basics', 'contact', 'jobIntention'] as const) look(module, resume[module] as Entry, other[module] as Entry, '');
  for (const module of LISTS) {
    if (module === 'family' || module === 'referees') continue;
    const [mine, theirs] = [resume[module] as Entry[], other[module] as Entry[]];
    for (const [i, j] of pairUp(module, mine, theirs)) look(module, mine[i]!, theirs[j]!, titleOf(module, theirs[j]!), i);
  }
  look('about', resume as unknown as Entry, other as unknown as Entry, '');
  return out;
}

/** The words written into `target`, the resume as stored; `whole` is it with what it inherits. */
export function writeWords(target: Resume, whole: Resume, at: Unwritten, words: string): Resume {
  const value = at.field.input === 'list' ? words.split(/[,，、;；\n]/).map((w) => w.trim()).filter(Boolean) : words.trim();
  if (at.module === 'about') return setByPath(target as unknown as Entry, at.field.key, value) as unknown as Resume;
  if (at.index === undefined) {
    const key = at.module as (typeof OBJECTS)[number];
    return { ...target, [key]: setByPath(target[key] as Entry, at.field.key, value) } as Resume;
  }
  const key = at.module as (typeof LISTS)[number];
  return { ...target, [key]: (whole[key] as Entry[]).map((e, i) => (i === at.index ? setByPath(e, at.field.key, value) : e)) } as Resume;
}
