// What differs between two resumes, part by part, in the editor's own words, and taking one difference over. Pure.
import type { Language } from '../i18n';
import { ENUM_VALUES, type Region, type Resume } from '../schema';
import { enumLabel } from './enumLabels';
import { MODULES, type ArrayModuleName, type FieldMeta, type ModuleMeta, type ModuleName } from './modules';
import { getByPath, setByPath } from './mutations';

export interface FieldChange {
  key: string;
  labelKey: string;
  /** As the editor shows them; empty when nothing is written. */
  mine: string;
  theirs: string;
}

export type Change =
  /** One field of a part that has no entries. */
  | { kind: 'field'; module: ModuleName; path: string; field: FieldChange }
  /** An entry only one side has: `added` is on theirs, `removed` on mine. */
  | { kind: 'added' | 'removed'; module: ArrayModuleName; index: number; title: string; detail: string }
  | { kind: 'changed'; module: ArrayModuleName; index: number; theirIndex: number; title: string; fields: FieldChange[] }
  /** The same entries in another order. */
  | { kind: 'order'; module: ArrayModuleName; mine: string; theirs: string };

export interface CompareWords {
  language: Language;
  yes: string;
  no: string;
  present: string;
}

type Entry = Record<string, unknown>;

const isRegion = (v: unknown): v is Region => typeof v === 'object' && v !== null && !Array.isArray(v);

export function showValue(field: FieldMeta, value: unknown, entry: Entry | null, words: CompareWords): string {
  if (field.currentKey && entry && entry[field.currentKey] === true) return words.present;
  if (value === undefined || value === null || value === '') return '';
  if (typeof value === 'boolean') return value ? words.yes : words.no;
  if (Array.isArray(value)) return value.map(String).join(words.language === 'zh' ? '、' : ', ');
  if (isRegion(value)) return [value.country, value.province, value.city, value.district].filter(Boolean).join(' ');
  if (field.input === 'select' && field.enumDomain && (ENUM_VALUES[field.enumDomain] || field.enumDomain === 'languageTest')) return enumLabel(field.enumDomain, String(value), words.language);
  return String(value);
}

/** The fields that tell one entry of a list from another, the most telling first. */
const IDENTITY: Record<ArrayModuleName, readonly string[]> = {
  education: ['school', 'degree', 'major'],
  work: ['company', 'position', 'startDate'],
  projects: ['name', 'role', 'startDate'],
  works: ['title', 'link'],
  papers: ['title', 'date'],
  training: ['name', 'organization', 'startDate'],
  campus: ['organization', 'role', 'startDate'],
  awards: ['name', 'date'],
  languages: ['language'],
  certificates: ['name', 'date'],
  skills: ['name'],
  family: ['name', 'relationship'],
  referees: ['name', 'company'],
  customAnswers: ['question'],
};

const plain = (v: unknown): string => (typeof v === 'string' ? v.normalize('NFKC').trim().toLowerCase() : '');

/** 0 when they are two different entries; more, the surer it is one entry in two versions. */
function likeness(module: ArrayModuleName, a: Entry, b: Entry): number {
  if (typeof a.id === 'string' && a.id !== '' && a.id === b.id) return 100;
  const [first, ...rest] = IDENTITY[module];
  const x = plain(a[first!]);
  if (!x || x !== plain(b[first!])) return 0;
  return 10 + rest.filter((k) => plain(a[k]) !== '' && plain(a[k]) === plain(b[k])).length;
}

/** Pairs of positions, each entry at most once, the surest pairs first. */
function pairUp(module: ArrayModuleName, mine: readonly Entry[], theirs: readonly Entry[]): Map<number, number> {
  const candidates: { i: number; j: number; score: number }[] = [];
  mine.forEach((a, i) => theirs.forEach((b, j) => {
    const score = likeness(module, a, b);
    if (score > 0) candidates.push({ i, j, score: score - Math.abs(i - j) / 1000 });
  }));
  candidates.sort((a, b) => b.score - a.score);
  const pairs = new Map<number, number>();
  const taken = new Set<number>();
  for (const { i, j } of candidates) {
    if (pairs.has(i) || taken.has(j)) continue;
    pairs.set(i, j);
    taken.add(j);
  }
  return pairs;
}

const titleOf = (module: ArrayModuleName, entry: Entry): string => {
  const names = IDENTITY[module].slice(0, 2).map((k) => entry[k]).filter((v): v is string => typeof v === 'string' && v.trim() !== '');
  return names.join(' · ');
};

function fieldChanges(meta: ModuleMeta, mine: Entry, theirs: Entry, words: CompareWords): FieldChange[] {
  const changes = meta.fields.flatMap((f): FieldChange[] => {
    const a = showValue(f, getByPath(mine, f.key), mine, words);
    const b = showValue(f, getByPath(theirs, f.key), theirs, words);
    return a === b ? [] : [{ key: f.key, labelKey: f.labelKey, mine: a, theirs: b }];
  });
  for (const sub of meta.subLists ?? []) {
    const list = (entry: Entry) =>
      ((entry[sub.key] as Entry[] | undefined) ?? []).map((item) => sub.fields.map((f) => showValue(f, item[f.key], item, words)).filter(Boolean).join(' ')).join('\n');
    if (list(mine) !== list(theirs)) changes.push({ key: sub.key, labelKey: sub.labelKey, mine: list(mine), theirs: list(theirs) });
  }
  return changes;
}

const detailOf = (meta: ModuleMeta, entry: Entry, words: CompareWords): string =>
  meta.fields
    .filter((f) => f.input !== 'file')
    .map((f) => showValue(f, getByPath(entry, f.key), entry, words))
    .filter(Boolean)
    .join(' · ');

/** Everything that differs. Both resumes come with what they inherit already filled in. */
export function compareResumes(mine: Resume, theirs: Resume, words: CompareWords): Change[] {
  const changes: Change[] = [];
  for (const meta of MODULES) {
    if (meta.container === 'attachments') continue;
    if (meta.container !== 'array') {
      const base = meta.container === 'root' ? '' : `${meta.module}.`;
      for (const f of meta.fields) {
        const path = `${base}${f.key}`;
        const a = showValue(f, getByPath(mine, path), null, words);
        const b = showValue(f, getByPath(theirs, path), null, words);
        if (a !== b) changes.push({ kind: 'field', module: meta.module, path, field: { key: f.key, labelKey: f.labelKey, mine: a, theirs: b } });
      }
      // The week has a form of its own, and goes back with an earlier version like everything else.
      const [a, b] = [mine.jobIntention.week.join(' / '), theirs.jobIntention.week.join(' / ')];
      if (meta.module === 'jobIntention' && a !== b) changes.push({ kind: 'field', module: meta.module, path: 'jobIntention.week', field: { key: 'week', labelKey: 'week.title', mine: a, theirs: b } });
      continue;
    }
    const module = meta.module as ArrayModuleName;
    const a = mine[module] as unknown as Entry[];
    const b = theirs[module] as unknown as Entry[];
    const pairs = pairUp(module, a, b);
    const paired = new Set(pairs.values());
    a.forEach((entry, i) => {
      const j = pairs.get(i);
      if (j === undefined) changes.push({ kind: 'removed', module, index: i, title: titleOf(module, entry), detail: detailOf(meta, entry, words) });
      else {
        const fields = fieldChanges(meta, entry, b[j]!, words);
        if (fields.length > 0) changes.push({ kind: 'changed', module, index: i, theirIndex: j, title: titleOf(module, entry), fields });
      }
    });
    b.forEach((entry, j) => {
      if (!paired.has(j)) changes.push({ kind: 'added', module, index: j, title: titleOf(module, entry), detail: detailOf(meta, entry, words) });
    });
    const order = [...pairs.entries()].sort((x, y) => x[0] - y[0]).map(([, j]) => j);
    if (order.some((j, k) => k > 0 && j < order[k - 1]!)) {
      const names = (list: Entry[], at: number[]) => at.map((k) => titleOf(module, list[k]!)).filter(Boolean).join(' → ');
      changes.push({ kind: 'order', module, mine: names(a, [...pairs.keys()].sort((x, y) => x - y)), theirs: names(b, [...order].sort((x, y) => x - y)) });
    }
  }
  return changes;
}

/** Values that say something wrong when only one of them moves: a number under another country's code, pay in another currency. */
const TOGETHER: readonly (readonly string[])[] = [
  ['contact.phoneCountryCode', 'contact.phone'],
  ['jobIntention.salaryMin', 'jobIntention.salaryMax', 'jobIntention.salaryCurrency', 'jobIntention.salaryPeriod'],
  ['basics.idType', 'basics.idNumber'],
  ['gpa', 'gpaScale'],
];
/** `key` and whatever has to go with it. */
export const goingWith = (key: string): readonly string[] => TOGETHER.find((g) => g.includes(key)) ?? [key];

/**
 * Take one difference over from `theirs`. `own` is the stored resume that is edited; `mine` is the same with what it
 * inherits. A list the version only inherits becomes its own first, so its base stays as it is.
 */
export function takeOver(own: Resume, mine: Resume, theirs: Resume, change: Change): Resume {
  if (change.kind === 'field') return goingWith(change.path).reduce((next, path) => setByPath(next, path, structuredClone(getByPath(theirs, path))), own);
  const { module } = change;
  const list = structuredClone(mine[module]) as unknown as Entry[];
  const source = theirs[module] as unknown as Entry[];
  const put = (next: Entry[]): Resume => ({ ...own, [module]: next }) as Resume;
  switch (change.kind) {
    case 'added':
      list.splice(Math.min(change.index, list.length), 0, structuredClone(source[change.index]!));
      return put(list);
    case 'removed':
      return put(list.filter((_, i) => i !== change.index));
    case 'changed': {
      const kept = list[change.index]!;
      // It stays the same entry: whatever hides or follows it by id keeps working.
      list[change.index] = { ...structuredClone(source[change.theirIndex]!), ...(kept.id !== undefined ? { id: kept.id } : {}) };
      return put(list);
    }
    case 'order': {
      const pairs = pairUp(module, list, source);
      const place = (i: number) => pairs.get(i) ?? i + 0.5;
      return put(list.map((entry, i) => ({ entry, at: place(i) })).sort((a, b) => a.at - b.at).map((x) => x.entry));
    }
  }
}

// ---- words of two texts ----------------------------------------------------------------------------------------------

export interface TextPiece {
  kind: 'same' | 'mine' | 'theirs';
  text: string;
}

const PIECES = /\p{Script=Han}|[\p{L}\p{N}_'’.+#-]+|\s+|[^\p{L}\p{N}\s]/gu;
const MAX_CELLS = 1_500_000;

/** The two texts as one, with the words only one side has marked. Very long texts are shown whole, one after the other. */
export function textPieces(mine: string, theirs: string): TextPiece[] {
  const a = mine.match(PIECES) ?? [];
  const b = theirs.match(PIECES) ?? [];
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head++;
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  const x = a.slice(head, a.length - tail);
  const y = b.slice(head, b.length - tail);
  const out: TextPiece[] = [];
  const add = (kind: TextPiece['kind'], text: string) => {
    if (!text) return;
    const last = out[out.length - 1];
    if (last && last.kind === kind) last.text += text;
    else out.push({ kind, text });
  };
  add('same', a.slice(0, head).join(''));
  if (x.length * y.length > MAX_CELLS) {
    add('mine', x.join(''));
    add('theirs', y.join(''));
  } else {
    const width = y.length + 1;
    const best = new Uint32Array((x.length + 1) * width);
    for (let i = x.length - 1; i >= 0; i--)
      for (let j = y.length - 1; j >= 0; j--)
        best[i * width + j] = x[i] === y[j] ? best[(i + 1) * width + j + 1]! + 1 : Math.max(best[(i + 1) * width + j]!, best[i * width + j + 1]!);
    let i = 0;
    let j = 0;
    while (i < x.length || j < y.length) {
      if (i < x.length && j < y.length && x[i] === y[j]) {
        add('same', x[i]!);
        i++;
        j++;
      } else if (j >= y.length || (i < x.length && best[(i + 1) * width + j]! >= best[i * width + j + 1]!)) add('mine', x[i++]!);
      else add('theirs', y[j++]!);
    }
  }
  add('same', a.slice(a.length - tail).join(''));
  return out;
}
