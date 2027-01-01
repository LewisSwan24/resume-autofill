// A Chinese and an English resume of one person. Their words cannot be compared, but what does not depend on the language
// can: which entries there are, and dates, degrees, grades, numbers, links. Pure; nothing is translated.
import { ResumeSchema, type Resume } from '../schema';
import { goingWith, showValue, type CompareWords } from './compare';
import { getModule, newEntry, type ArrayModuleName, type EntryOf, type FieldMeta, type ModuleName } from './modules';
import { getByPath, setByPath } from './mutations';

type Entry = Record<string, unknown>;
export type Side = 'mine' | 'theirs';

interface FieldIssue {
  field: FieldMeta;
  /** As the editor shows them; one of them is empty for a gap. */
  mine: string;
  theirs: string;
}
export type PairIssue =
  /** An entry of `from` that the other resume does not seem to have. */
  | { kind: 'entry'; module: ArrayModuleName; from: Side; index: number; title: string; dates: string }
  | ({ kind: 'field'; module: ModuleName; mineIndex?: number; theirIndex?: number; title: string } & FieldIssue);

/** The resume in the other language: the linked one either way, else the only one there is that is no variant. */
export function pairOf(resume: Resume, all: readonly Resume[]): Resume | undefined {
  const others = all.filter((r) => r.id !== resume.id && r.locale !== resume.locale);
  const linked = others.find((r) => r.id === resume.linkedResumeId) ?? others.find((r) => r.linkedResumeId === resume.id);
  if (linked) return linked;
  const whole = others.filter((r) => !r.variantOf);
  return whole.length === 1 && !resume.variantOf ? whole[0] : undefined;
}

/** Text fields that read the same in both languages. */
export const SAME_TEXT: Partial<Record<ModuleName, readonly string[]>> = {
  basics: ['idNumber'],
  contact: ['email', 'phoneCountryCode', 'phone', 'altPhone', 'altEmail', 'wechat', 'qq', 'address.postcode', 'linkedin', 'github', 'portfolio', 'website'],
  education: ['schoolEn', 'gpa', 'gpaScale', 'averageMark'],
  projects: ['link'],
  works: ['link'],
  papers: ['number', 'link'],
  languages: ['score'],
  certificates: ['number'],
};
/** What rightly differs between the two: pay and dates sought in another country, and answers for one market. */
const MAY_DIFFER: Partial<Record<ModuleName, readonly string[]>> = {
  jobIntention: ['salaryMin', 'salaryMax', 'salaryCurrency', 'salaryPeriod', 'availableFrom', 'week', 'employmentType', 'acceptAdjustment'],
};
const OBJECTS = ['basics', 'contact', 'workRights', 'jobIntention'] as const;
const LISTS = ['education', 'work', 'projects', 'works', 'papers', 'training', 'campus', 'awards', 'languages', 'certificates'] as const satisfies readonly ArrayModuleName[];
const LANGUAGE_FREE = new Set(['date', 'month', 'select', 'bool', 'number']);
const EMPTY = ResumeSchema.parse({ id: '_', title: '', locale: 'zh-CN' });

const comparable = (module: ModuleName): FieldMeta[] =>
  getModule(module).fields.filter((f) => (LANGUAGE_FREE.has(f.input) || SAME_TEXT[module]?.includes(f.key)) && !MAY_DIFFER[module]?.includes(f.key));

const TITLE: Partial<Record<ArrayModuleName, readonly string[]>> = {
  education: ['school', 'major'],
  work: ['company', 'position'],
  projects: ['name', 'role'],
  works: ['title'],
  papers: ['title'],
  training: ['name', 'organization'],
  campus: ['organization', 'role'],
  awards: ['name'],
  languages: ['language'],
  certificates: ['name'],
};
const written = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
export const titleOf = (module: ArrayModuleName, e: Entry): string => (TITLE[module] ?? []).map((k) => written(e[k])).filter(Boolean).join(' · ');
const datesOf = (e: Entry, words: CompareWords): string =>
  [written(e.startDate) || written(e.date), e.current === true ? words.present : written(e.endDate)].filter(Boolean).join(' – ');

const LANGUAGE_NAMES: readonly RegExp[] = [
  /英语|英文|english/i, /中文|汉语|普通话|国语|chinese|mandarin/i, /粤语|广东话|cantonese/i, /日语|日文|japanese/i, /韩语|韩文|korean/i, /法语|法文|french/i,
  /德语|德文|german/i, /西班牙|spanish/i, /俄语|俄文|russian/i, /葡萄牙|portuguese/i, /意大利|italian/i, /阿拉伯|arabic/i,
];
const languageOf = (text: string): number => LANGUAGE_NAMES.findIndex((re) => re.test(text));

/** How surely two entries are one: the same months, the same degree, the same name where both write it in one language. */
function likeness(module: ArrayModuleName, a: Entry, b: Entry): number {
  if (module === 'languages') {
    const [x, y] = [languageOf(written(a.language)), languageOf(written(b.language))];
    return x !== -1 && x === y ? 9 : 0;
  }
  const same = (key: string, points: number) => (written(a[key]) !== '' && written(a[key]).slice(0, 7).toLowerCase() === written(b[key]).slice(0, 7).toLowerCase() ? points : 0);
  const equal = (x: unknown, y: unknown, points: number) => (written(x) !== '' && written(x).toLowerCase() === written(y).toLowerCase() ? points : 0);
  const name = TITLE[module]?.[0] ?? 'name';
  return (
    same('startDate', 3) +
    same('date', 3) +
    (a.current === true && b.current === true ? 1 : same('endDate', 2)) +
    equal(a.degree, b.degree, 1) +
    equal(a[name], b[name], 5) +
    Math.max(equal(a.school, b.schoolEn, 5), equal(a.schoolEn, b.school, 5), equal(a.schoolEn, b.schoolEn, 5)) +
    equal(a.link, b.link, 5) +
    equal(a.number, b.number, 5)
  );
}

export function pairUp(module: ArrayModuleName, mine: readonly Entry[], theirs: readonly Entry[]): Map<number, number> {
  const all = mine.flatMap((a, i) => theirs.map((b, j) => ({ i, j, score: likeness(module, a, b) })));
  const pairs = new Map<number, number>();
  const taken = new Set<number>();
  for (const { i, j, score } of all.filter((x) => x.score >= 3).sort((a, b) => b.score - a.score || Math.abs(a.i - a.j) - Math.abs(b.i - b.j))) {
    if (pairs.has(i) || taken.has(j)) continue;
    pairs.set(i, j);
    taken.add(j);
  }
  // One left on each side is one entry whose dates differ, and that difference is what the applicant should see.
  const left = mine.flatMap((_, i) => (pairs.has(i) ? [] : [i]));
  const right = theirs.flatMap((_, j) => (taken.has(j) ? [] : [j]));
  if (module !== 'languages' && left.length === 1 && right.length === 1) pairs.set(left[0]!, right[0]!);
  return pairs;
}

const isDefault = (module: ModuleName, field: FieldMeta, value: unknown): boolean =>
  value === undefined || value === null || value === '' || (field.key === 'phoneCountryCode' && value === getByPath(EMPTY, `${module}.${field.key}`));

const samePhone = (a: Entry, b: Entry): boolean => written(a.phone).replace(/\D/g, '') === written(b.phone).replace(/\D/g, '');
const wholePhone = (e: Entry): string => [written(e.phoneCountryCode), written(e.phone)].filter(Boolean).join(' ');

function fieldIssues(module: ModuleName, a: Entry, b: Entry, words: CompareWords): FieldIssue[] {
  const phoneless = module === 'contact' && (written(a.phone) === '' || written(b.phone) === '');
  return comparable(module).flatMap((field): FieldIssue[] => {
    // A calling code says something only with its number.
    if (field.key === 'phoneCountryCode' && (phoneless || !samePhone(a, b))) return [];
    // Two numbers are told apart, and carried over, with the code they are called by.
    if (field.key === 'phone' && module === 'contact' && !phoneless && !samePhone(a, b)) return [{ field, mine: wholePhone(a), theirs: wholePhone(b) }];
    const [x, y] = [getByPath(a, field.key), getByPath(b, field.key)];
    const mine = field.currentKey || !isDefault(module, field, x) ? showValue(field, x, a, words) : '';
    const theirs = field.currentKey || !isDefault(module, field, y) ? showValue(field, y, b, words) : '';
    // The month alone and the month with its day are not a contradiction.
    if (mine === theirs || (field.input === 'month' && mine && theirs && (mine.startsWith(theirs) || theirs.startsWith(mine)))) return [];
    return [{ field, mine, theirs }];
  });
}

/** Everything the two disagree on or only one has. Both come with what they inherit already filled in. */
export function checkPair(mine: Resume, theirs: Resume, words: CompareWords): PairIssue[] {
  const issues: PairIssue[] = [];
  for (const module of OBJECTS) {
    for (const issue of fieldIssues(module, mine[module] as Entry, theirs[module] as Entry, words)) issues.push({ kind: 'field', module, title: '', ...issue });
  }
  for (const module of LISTS) {
    const a = mine[module] as Entry[];
    const b = theirs[module] as Entry[];
    const pairs = pairUp(module, a, b);
    const taken = new Set(pairs.values());
    a.forEach((entry, i) => {
      const j = pairs.get(i);
      if (j === undefined) {
        issues.push({ kind: 'entry', module, from: 'mine', index: i, title: titleOf(module, entry), dates: datesOf(entry, words) });
        return;
      }
      for (const issue of fieldIssues(module, entry, b[j]!, words)) issues.push({ kind: 'field', module, mineIndex: i, theirIndex: j, title: titleOf(module, entry), ...issue });
    });
    b.forEach((entry, j) => {
      if (!taken.has(j)) issues.push({ kind: 'entry', module, from: 'theirs', index: j, title: titleOf(module, entry), dates: datesOf(entry, words) });
    });
  }
  return issues;
}

/**
 * `target` changed as `issue` says: its value taken from `source`, or an entry begun with what does not depend on the
 * language. Names and descriptions stay empty for the applicant to write. `target` is the resume as stored, `whole`
 * with what it inherits; a variant that inherits a list gets the list as its own before it is changed.
 */
export function carryOver(target: Resume, whole: Resume, source: Resume, issue: PairIssue, to: Side): Resume {
  if (issue.kind === 'entry') {
    const from = (source[issue.module] as Entry[])[issue.index];
    if (!from) return target;
    let entry = newEntry(issue.module) as Entry;
    for (const field of comparable(issue.module)) {
      entry = setByPath(entry, field.key, getByPath(from, field.key));
      if (field.currentKey) entry = setByPath(entry, field.currentKey, from[field.currentKey]);
    }
    if (Array.isArray(from.tests)) entry = { ...entry, tests: structuredClone(from.tests) };
    const list = whole[issue.module] as Entry[];
    const at = Math.min(issue.index, list.length);
    return { ...target, [issue.module]: [...list.slice(0, at), entry as EntryOf<typeof issue.module>, ...list.slice(at)] };
  }
  const { field, module } = issue;
  const [ownIndex, otherIndex] = to === 'mine' ? [issue.mineIndex, issue.theirIndex] : [issue.theirIndex, issue.mineIndex];
  const copy = (into: Entry, from: Entry): Entry => {
    // A number without its own code would be called by the other's.
    const base = ownIndex === undefined ? `${module}.` : '';
    const next = goingWith(`${base}${field.key}`).reduce((e, path) => setByPath(e, path.slice(base.length), getByPath(from, path.slice(base.length))), into);
    return field.currentKey ? setByPath(next, field.currentKey, from[field.currentKey]) : next;
  };
  if (ownIndex === undefined || otherIndex === undefined) {
    const key = module as (typeof OBJECTS)[number];
    return { ...target, [key]: copy(target[key] as Entry, source[key] as Entry) } as Resume;
  }
  const key = module as (typeof LISTS)[number];
  const from = (source[key] as Entry[])[otherIndex];
  if (!from) return target;
  return { ...target, [key]: (whole[key] as Entry[]).map((e, i) => (i === ownIndex ? copy(e, from) : e)) } as Resume;
}
