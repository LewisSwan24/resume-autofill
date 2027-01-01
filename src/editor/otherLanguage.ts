// A Chinese resume on an English form, or the other way round: which boxes were left holding the other language, and what the
// applicant's resume in the form's language says there. Never a translation of a sentence, and nothing is written. Pure.
import { termIn } from '../dictionary/terms';
import type { FieldReport } from '../engine/types';
import { materializeResume, type Resume } from '../schema';
import { MODULES, type ArrayModuleName } from './modules';
import { getByPath } from './mutations';
import { pairOf, pairUp } from './pair';
import type { TypedValue } from './typed';

type Language = 'zh' | 'en';
type Entry = Record<string, unknown>;

export interface MixedBox {
  id: string;
  field: FieldReport;
  label: string;
  now: string;
  /** What the applicant's other resume says in this place, or the usual name of a major or a city. */
  instead: string | null;
}

const HAN = /\p{Script=Han}/u;
const countOf = (text: string, re: RegExp): number => text.match(re)?.length ?? 0;
/** Too few questions say nothing about the page. */
const LABELS_MIN = 4;
const SURE = 0.8;
/** An English name or tool on a Chinese form is usual; this many words are a sentence. */
const SENTENCE = 8;
const ASKS_CHINESE = /chinese|mandarin|native|local (?:name|language|script)|original (?:name|language|script)|characters/i;
const ASKS_ENGLISH = /[a-z]{3,}|英文|英语|外文/i;
const ADDRESS = /^\S+@\S+$|^(?:https?:\/\/|www\.)\S+$/i;

/** The language the form asks in. Null for a form in both, or one with too little to tell. */
export function languageOfForm(fields: readonly FieldReport[]): Language | null {
  const labels = fields.map((f) => f.label).filter((l) => /\p{L}/u.test(l));
  if (labels.length < LABELS_MIN) return null;
  const han = labels.filter((l) => HAN.test(l)).length / labels.length;
  return han >= SURE ? 'zh' : han <= 1 - SURE ? 'en' : null;
}

/** Whether these words are the wrong ones for a box with this name. A Chinese name in brackets after the English one is not. */
function isOther(label: string, text: string, form: Language): boolean {
  if (ADDRESS.test(text)) return false;
  if (form === 'zh') return !HAN.test(text) && !ASKS_ENGLISH.test(label) && countOf(text, /[a-z][a-z'’-]*/gi) >= SENTENCE;
  const own = text.replace(/[（(][^（）()]*[）)]/g, '');
  const han = countOf(own, /\p{Script=Han}/gu);
  return !ASKS_CHINESE.test(label) && han > countOf(own, /[a-z]/gi) / 4;
}

const LISTS: ReadonlySet<string> = new Set(MODULES.filter((m) => m.container === 'array').map((m) => m.module));
const written = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

/**
 * Whether two entries are surely the same one. Pairing the two resumes for the applicant to look over may guess; words
 * offered for a form may not: one website and one other website are two websites.
 */
function surelyOne(a: Entry, b: Entry, mine: readonly Entry[], theirs: readonly Entry[]): boolean {
  const same = (x: unknown, y: unknown) => written(x) !== '' && written(x).toLowerCase() === written(y).toLowerCase();
  if (same(a.link, b.link) || same(a.schoolEn, b.schoolEn) || same(a.schoolEn, b.school) || same(a.school, b.schoolEn)) return true;
  const month = (e: Entry, key: string) => written(e[key]).slice(0, 7);
  const start = month(a, 'startDate') || month(a, 'date');
  const from = (e: Entry) => (month(e, 'startDate') || month(e, 'date')) === start;
  if (!start || !from(b) || (month(a, 'endDate') && month(b, 'endDate') && month(a, 'endDate') !== month(b, 'endDate'))) return false;
  return mine.filter(from).length === 1 && theirs.filter(from).length === 1;
}

/** The name in Latin letters: as the English resume writes it, else the pinyin the applicant gave. */
function latinName(key: FieldReport['fieldKey'], now: string, mine: Resume, theirs: Resume | null): string {
  const own = mine.basics;
  const part = (which: 'familyName' | 'givenName'): string => [written(theirs?.basics[which]), written(own[`${which}Pinyin`])].find((n) => n && !HAN.test(n)) ?? '';
  if (key === 'basics.familyName' || key === 'basics.givenName') return now === own[key === 'basics.familyName' ? 'familyName' : 'givenName'].trim() ? part(key === 'basics.familyName' ? 'familyName' : 'givenName') : '';
  if (key !== 'basics.fullName' || now !== `${own.familyName.trim()}${own.givenName.trim()}`) return '';
  const [given, family] = [part('givenName'), part('familyName')];
  return given && family ? `${given} ${family}` : '';
}

/** Another place or another wish in the other resume is another answer, not another language. */
const OWN_ANSWER = /^(?:contact|jobIntention|workRights|questions)\./;

function insteadOf(field: FieldReport, now: string, form: Language, resume: Resume | null, all: readonly Resume[]): string | null {
  const fits = (text: string): string | null => (text && text !== now && !isOther(field.label, text, form) && HAN.test(text) === (form === 'zh') ? text : null);
  const usual = termIn(form, now);
  const [, module, index, key] = /^(\w+)\[(\d+)\]\.([\w.]+)$/.exec(field.source ?? '') ?? [];
  const twin = resume ? pairOf(resume, all) : undefined;
  if (resume && form === 'en') {
    const name = fits(latinName(field.fieldKey, now, resume, twin ? materializeResume(twin, all) : null));
    if (name) return name;
  }
  if (resume && field.source && /^[\w.[\]]+$/.test(field.source)) {
    const mine = materializeResume(resume, all);
    const theirs = twin ? materializeResume(twin, all) : null;
    if (module && index && key && LISTS.has(module)) {
      const list = (r: Resume) => (r as unknown as Record<string, Entry[]>)[module] ?? [];
      const entry = list(mine)[Number(index)];
      // Only when the box still holds what the resume says there.
      if (entry && written(getByPath(entry, key)) === now) {
        if (module === 'education' && key === 'school' && form === 'en' && fits(written(entry.schoolEn))) return written(entry.schoolEn);
        const at = theirs ? pairUp(module as ArrayModuleName, list(mine), list(theirs)).get(Number(index)) : undefined;
        const other = at === undefined ? undefined : list(theirs!)[at];
        const found = other && surelyOne(entry, other, list(mine), list(theirs!)) ? fits(written(getByPath(other, key))) : null;
        if (found) return found;
      }
    } else if (!module && theirs && !OWN_ANSWER.test(field.source) && written(getByPath(mine, field.source)) === now) {
      const found = fits(written(getByPath(theirs, field.source)));
      if (found) return found;
    }
  }
  return usual ? fits(usual) : null;
}

const idOf = (f: { frameId?: number; fieldId: string }): string => `${f.frameId ?? 0}:${f.fieldId}`;
const filled = (fields: readonly FieldReport[]): FieldReport[] => fields.filter((f) => !f.fieldId.startsWith('section:') && f.outcome !== 'no_control' && Boolean((f.observed ?? f.value)?.trim()));

/** Worth reading back: rows whose words, as the fill left them, are in the other language. */
export function rowsInOther(fields: readonly FieldReport[]): FieldReport[] {
  const form = languageOfForm(fields);
  // What the resume said and what the box shows: an English answer matched to a Chinese choice is the page's own wording.
  const both = (f: FieldReport) => [f.value, f.observed].flatMap((v) => (v?.trim() ? [v.trim()] : []));
  return form ? filled(fields).filter((f) => both(f).every((text) => isOther(f.label, text, form))) : [];
}

/** A choice of the page's own list is in the page's words, so only boxes that are written in count. */
export function mixedBoxes(fields: readonly FieldReport[], values: readonly TypedValue[], resume: Resume | null, all: readonly Resume[]): MixedBox[] {
  const form = languageOfForm(fields);
  if (!form) return [];
  const read = new Map(values.map((v) => [idOf(v), v]));
  return rowsInOther(fields).flatMap((field) => {
    const box = read.get(idOf(field));
    const now = box?.value.trim() ?? '';
    if (!now || (box!.takes !== 'line' && box!.takes !== 'long') || !isOther(field.label, now, form)) return [];
    return [{ id: idOf(field), field, label: field.label.trim(), now, instead: insteadOf(field, now, form, resume, all) }];
  });
}
