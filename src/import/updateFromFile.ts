// A newer file put into a resume that is already there. What the file says replaces what was there, and what it does
// not say stays: identity details, answers, a referee it leaves out, and whatever was typed by hand into an entry the file still has.
import { getByPath, setByPath } from '../editor/mutations';
import { ResumeSchema, type Resume } from '../schema';
import { isMonthOf } from '../schema/optionalDay';
import { draftToResume, keptFields } from './draft';
import type { Draft } from './parse';

type Entry = Record<string, unknown>;

const isEmpty = (v: unknown): boolean => v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);
const plain = (v: unknown): string => String(v ?? '').toLowerCase().replace(/[\s\p{P}]/gu, '');
/** "纸船" and "纸船 用一张图记录河流": one name, with more said after it once. */
const sameStart = (a: unknown, b: unknown): boolean => {
  const [x, y] = [plain(a), plain(b)];
  return x !== '' && y !== '' && (x === y || (Math.min(x.length, y.length) >= 4 && (x.startsWith(y) || y.startsWith(x))) || startsAsWord(a, b) || startsAsWord(b, a));
};
/** A short name counts too when a space ends it. */
const startsAsWord = (long: unknown, short: unknown): boolean => String(long ?? '').toLowerCase().startsWith(`${String(short ?? '').trim().toLowerCase()} `);
/** "虚构大学" inside "虚构大学 Fictional University". */
const holds = (a: unknown, b: unknown): boolean => {
  const [x, y] = [plain(a), plain(b)];
  return x !== '' && y !== '' && (x.includes(y) || y.includes(x));
};

/** How well an entry there matches one in the file. 0: another entry. */
type Match = (old: Entry, now: Entry) => number;
const also = (old: Entry, now: Entry, ...keys: string[]): number => keys.filter((k) => !isEmpty(old[k]) && plain(old[k]) === plain(now[k])).length;

const REPLACED: Record<'education' | 'work' | 'projects' | 'skills', Match> = {
  education: (old, now) => {
    // Two degrees at one school are two entries.
    const otherDegree = !isEmpty(old.degree) && !isEmpty(now.degree) && old.degree !== now.degree;
    return holds(old.school, now.school) && !otherDegree ? 1 + also(old, now, 'degree', 'major', 'startDate') : 0;
  },
  work: (old, now) => (holds(old.company, now.company) ? also(old, now, 'position', 'startDate') : 0),
  projects: (old, now) => (sameStart(old.name, now.name) ? 1 + also(old, now, 'name', 'startDate') : 0),
  skills: (old, now) => (String(old.name).trim().toLowerCase() === String(now.name).trim().toLowerCase() ? 1 : 0),
};

const DATES = ['startDate', 'endDate', 'current'];

/** One entry of the file, with what only the old one has. */
function carried(old: Entry, now: Entry): Entry {
  const out: Entry = { ...now };
  // Dates go together: an end taken from one and "present" from the other would say neither.
  const dated = DATES.some((k) => !isEmpty(now[k]) && now[k] !== false);
  for (const [key, value] of Object.entries(old)) {
    if (DATES.includes(key) ? !dated : isEmpty(now[key])) out[key] = value;
  }
  // The month of a day already known says nothing new.
  if (isMonthOf(now.endDate, old.endDate)) out.endDate = old.endDate;
  // A resume gives a small project one line and no dates. What was written out for it elsewhere is the better text.
  if (!dated && typeof old.description === 'string' && typeof now.description === 'string' && old.description.length > now.description.length) {
    out.description = old.description;
  }
  // A section's heading says internship. One that does not say leaves the kind that was chosen.
  if (now.kind === 'full_time' && old.kind) out.kind = old.kind;
  return out;
}

/** The entries of the file, in its order, each with the best match not yet taken. */
function replaced(before: Entry[], file: Entry[], match: Match): Entry[] {
  const left = new Set(before);
  return file.map((now) => {
    let best: Entry | null = null;
    let score = 0;
    for (const old of left) {
      const s = match(old, now);
      if (s > score) [best, score] = [old, s];
    }
    if (!best) return now;
    left.delete(best);
    return carried(best, now);
  });
}

/** What a resume often leaves out for room: entries of the file are put in, and none already there goes. */
const ADDED: Record<'papers' | 'training' | 'campus' | 'awards' | 'certificates' | 'referees', Match> = {
  papers: (old, now) => (sameStart(old.title, now.title) ? 1 : 0),
  training: (old, now) => (sameStart(old.name, now.name) ? 1 + also(old, now, 'startDate') : 0),
  campus: (old, now) => (sameStart(old.organization, now.organization) ? 1 + also(old, now, 'role', 'startDate') : 0),
  awards: (old, now) => (sameStart(old.name, now.name) && (isEmpty(old.date) || isEmpty(now.date) || old.date === now.date) ? 1 : 0),
  certificates: (old, now) => (sameStart(old.name, now.name) ? 1 : 0),
  referees: (old, now) => (sameStart(old.name, now.name) ? 1 : 0),
};
function added(before: Entry[], file: Entry[], match: Match): Entry[] {
  const out = [...before];
  const taken = new Set<number>();
  for (const now of file) {
    const scores = before.map((old, i) => (taken.has(i) ? 0 : match(old, now)));
    const at = scores.indexOf(Math.max(0, ...scores));
    if (at === -1 || scores[at] === 0) out.push(now);
    else {
      taken.add(at);
      out[at] = carried(before[at]!, now);
    }
  }
  return out;
}

const languageName = (v: unknown): string => plain(v).replace(/[语文]$/u, '');

/** Languages are added to: a resume names two of them, and a form may want the third. */
function withLanguages(before: Resume['languages'], file: Resume['languages']): Resume['languages'] {
  const out = before.slice();
  for (const now of file) {
    const at = out.findIndex((old) => languageName(old.language) === languageName(now.language));
    if (at < 0) {
      out.push(now);
      continue;
    }
    const old = out[at]!;
    const tests = old.tests.map((x) => {
      const newer = now.tests.find((y) => y.test === x.test);
      return newer ? (carried(x, newer) as typeof x) : x;
    });
    tests.push(...now.tests.filter((y) => !old.tests.some((x) => x.test === y.test)));
    out[at] = { ...(carried(old, now) as typeof old), tests };
  }
  return out;
}

/** An address with a street is one place. The town a resume mentions is put in only where it fits. */
function townFits(before: Resume, town: string): boolean {
  const { city, ...rest } = before.contact.address;
  return !city || city === town || Object.values(rest).every(isEmpty);
}

export function updateFromFile(before: Resume, draft: Draft): Resume {
  const file = draftToResume(draft, { id: before.id, title: before.title });
  const said = new Set(keptFields(draft).filter((f) => f.value.trim()).map((f) => f.path));
  let out = structuredClone(before);

  for (const path of said) {
    if (/\.\d+(?:\.|$)/.test(path)) continue;
    const value = getByPath(file, path);
    if (isEmpty(value)) continue;
    if (path === 'contact.address.city' && !townFits(before, String(value))) continue;
    out = setByPath(out, path, value);
  }
  // A new number with no code in the file takes the one that goes with its language, as a new resume does.
  if (said.has('contact.phone') && !said.has('contact.phoneCountryCode') && plain(file.contact.phone) !== plain(before.contact.phone)) {
    out = setByPath(out, 'contact.phoneCountryCode', file.contact.phoneCountryCode);
  }

  for (const section of Object.keys(REPLACED) as (keyof typeof REPLACED)[]) {
    if (file[section].length > 0) out = setByPath(out, section, replaced(before[section], file[section], REPLACED[section]));
  }
  for (const section of Object.keys(ADDED) as (keyof typeof ADDED)[]) {
    if (file[section].length > 0) out = setByPath(out, section, added(before[section], file[section], ADDED[section]));
  }
  out = { ...out, languages: withLanguages(before.languages, file.languages) };
  return ResumeSchema.parse(out);
}
