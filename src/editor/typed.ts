// What the applicant typed into a page by hand, and where it could be kept: an empty place in the resume, or the answer
// library. Nothing is kept until they say so, and nothing written in the resume is ever changed by it. Pure.
import { isNeverFill, resolveCode } from '../dictionary';
import type { BoxTakes } from '../content/handlers';
import type { FieldReport } from '../engine/types';
import { isWrittenQuestion } from '../library/openQuestions';
import { matchAnswers } from '../library/match';
import { askKey } from '../library/askKey';
import { canBeCommon, keepCommon, keepCommonAuto, saidInBook } from '../library/commonAnswers';
import { SITE_ANSWER_MAX, canRemember, siteOf, withSiteAnswer } from '../library/siteAnswers';
import { oneOfAKind } from '../engine/ownAnswers';
import { teach } from '../library/taught';
import { keepAnswer } from '../library/edit';
import type { SavedAnswer } from '../library/schema';
import type { Profile, Resume } from '../schema';
import { isReachable } from '../tracker/reach';
import { cutReach } from '../tracker/reachInText';
import { isSensitiveFieldKey } from '../schema/sensitive';
import { enumLabel } from './enumLabels';
import { MODULES, type FieldMeta, type ModuleMeta, type ModuleName } from './modules';
import { getByPath, setByPath, updateResume } from './mutations';

export interface TypedValue {
  fieldId: string;
  frameId: number;
  value: string;
  /** When asked for: what the box takes, and its list. */
  takes?: BoxTakes;
  options?: string[];
}

export type Destination =
  | { to: 'resume'; path: string; value: string | number | boolean; shown: string; labelKey: string }
  | { to: 'library'; question: string; answer: string }
  /** An employer's own short question: kept for its next form only. */
  | { to: 'site'; site: string; question: string; answer: string }
  /** For every employer that asks it; `auto`: written in by the fill where the words are the same. */
  | { to: 'common'; site: string | null; question: string; answer: string; auto: boolean }
  /** A box filled and then changed: this way on every form that has it. Null: left empty. */
  | { to: 'taught'; question: string; key: string; was: string; answer: string | null }
  /** The same, but the resume itself is what gets the new words. */
  | { to: 'change'; path: string; was: string | number | boolean; value: string | number | boolean; shown: string; labelKey: string };

/** Asked for equal-opportunity counts, or a file: never offered. */
const NOT_KEPT = /^(?:diversity|attachments|answers|customAnswers)\./;

const isText = (label: string): boolean => /[\p{L}]/u.test(label);

/** The rows worth reading back: the fill left them to the applicant. */
export const rowsToRead = (fields: readonly FieldReport[]): FieldReport[] =>
  fields.filter(
    (f) =>
      (f.outcome === 'no_data' || f.outcome === 'unmatched' || f.outcome === 'needs_review') &&
      f.note !== 'answer_held' && f.note !== 'sensitive_held' && f.note !== 'entry_held' && f.note !== 'same_file_held' &&
      !f.fieldId.startsWith('section:') && isText(f.label) && !isNeverFill(f.label) &&
      !isSensitiveFieldKey(f.fieldKey) && !(f.fieldKey && NOT_KEPT.test(f.fieldKey)),
  );

const ADDRESS: Readonly<Record<string, string>> = {
  addressCountry: 'address.country', addressProvince: 'address.province', addressCity: 'address.city',
  addressDistrict: 'address.district', addressStreet: 'address.street', postcode: 'address.postcode',
};

function dayOf(text: string, meta: FieldMeta): string | null {
  const m = /(\d{4})\s*[-/.年]\s*(\d{1,2})(?:\s*[-/.月]\s*(\d{1,2}))?/.exec(text);
  if (!m || +m[2]! < 1 || +m[2]! > 12) return null;
  const month = `${m[1]}-${m[2]!.padStart(2, '0')}`;
  return meta.input === 'month' || !m[3] ? month : `${month}-${m[3].padStart(2, '0')}`;
}

function valueFor(meta: FieldMeta, text: string): string | number | boolean | null {
  switch (meta.input) {
    case 'text':
    case 'textarea':
      return text;
    case 'number': {
      const n = Number(/^\s*(\d+(?:\.\d+)?)\s*(?:cm|kg|分|天|个月|小时|元)?\s*$/i.exec(text.replace(/,/g, ''))?.[1] ?? NaN);
      return Number.isFinite(n) ? n : null;
    }
    case 'bool': {
      const code = resolveCode('yesNo', text);
      return code === 'yes' ? true : code === 'no' ? false : null;
    }
    case 'select':
      return resolveCode(meta.enumDomain ?? null, text) ?? null;
    case 'date':
    case 'month':
      return dayOf(text, meta);
    default:
      return null;
  }
}

/** The editor's own field of a key; null for one that is worked out from others. */
function editorField(fieldKey: string): { meta: ModuleMeta; own: FieldMeta; key: string } | null {
  const [head = '', ...tail] = fieldKey.split('.');
  const name = head === 'misc' ? 'about' : head;
  const key = head === 'contact' ? (ADDRESS[tail.join('.')] ?? tail.join('.')) : tail.join('.');
  const meta = MODULES.find((m) => m.module === (name as ModuleName));
  const own = meta?.fields.find((f) => f.key === key);
  return meta && own ? { meta, own, key } : null;
}

/** How a field reads what stands in a box, and shows what it read. */
export function ownFieldOf(fieldKey: string): { labelKey: string; read: (text: string) => string | number | boolean | null; show: (value: string | number | boolean, text: string) => string } | null {
  const found = NOT_KEPT.test(fieldKey) ? null : editorField(fieldKey);
  return found && { labelKey: found.own.labelKey, read: (text) => valueFor(found.own, text.trim()), show: (value, text) => (found.own.input === 'bool' ? text : String(value)) };
}

/** Null for a field of a list, which needs to know which entry. */
const pathOf = (meta: ModuleMeta, key: string): string | null => (meta.container === 'root' ? key : meta.container === 'object' ? `${meta.module}.${key}` : null);

/** Where a key that a resume has once is kept. */
export function placeOf(fieldKey: string): { module: ModuleName; field: FieldMeta; path: string } | null {
  const found = NOT_KEPT.test(fieldKey) ? null : editorField(fieldKey);
  const path = found && pathOf(found.meta, found.key);
  return found && path ? { module: found.meta.module, field: found.own, path } : null;
}

const isEmpty = (v: unknown): boolean => v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);

/** `resume` is the one that would be written to: facts about a person belong to the resume a version was made from. */
export function destinationOf(field: FieldReport, raw: string, resume: Resume, library: readonly SavedAnswer[], language: 'zh' | 'en', site: string | null = null): Destination | null {
  const text = raw.trim();
  if (!text || text === field.value?.trim() || [...text].length > 8000) return null;
  if (!field.fieldKey) {
    const question = field.label.replace(/\s+/g, ' ').replace(/^[*＊\s]+|[*＊\s]+$/g, '').trim();
    if (!isWrittenQuestion(question) || [...text].length < 6) return canRemember(site, question) && text.length <= SITE_ANSWER_MAX ? { to: 'site', site, question, answer: text } : null;
    if (matchAnswers(question, library, { limit: 3 }).some((m) => m.answer.answer.trim() === text)) return null;
    return { to: 'library', question, answer: text };
  }
  const found = editorField(field.fieldKey);
  if (!found) return null;
  const { meta, own, key } = found;
  let path = pathOf(meta, key);
  if (path === null) {
    // A row of an entry says which one through its number; jobs and internships are counted apart, so those are left out.
    if (meta.module === 'work' || field.entry === undefined || resume.variantOf) return null;
    if (!(resume as unknown as Record<string, unknown[]>)[meta.module]?.[field.entry]) return null;
    path = `${meta.module}.${field.entry}.${key}`;
  }
  if (!isEmpty(getByPath(resume, path))) return null;
  const value = valueFor(own, text);
  if (value === null || value === '') return null;
  const shown = own.input === 'select' && own.enumDomain ? enumLabel(own.enumDomain, String(value), language) : own.input === 'bool' ? text : String(value);
  return { to: 'resume', path, value, shown, labelKey: own.labelKey };
}

export interface TypedRow {
  id: string;
  label: string;
  destination: Destination;
  /** Other things that could be done with it instead. */
  others?: Destination[];
  /** For a box the fill had written: what it wrote, and what is there now. */
  changed?: { was: string; now: string };
}

/** Offered without a tick: a phone number or an address belongs in the resume, not among answers used again elsewhere. */
export const notTicked = (rows: readonly TypedRow[]): Set<string> => new Set(rows.filter(({ label, destination: d }) => d.to === 'taught' || d.to === 'change' || d.to !== 'resume' && (isReachable({ label }, d.answer) || cutReach(d.answer).text === '')).map((r) => r.id));

/** The resume facts are written to: the one a version was made from, else the active one itself. */
export function resumeToKeep(profile: Profile, resumeId: string | null): Resume | undefined {
  const active = profile.resumes.find((r) => r.id === resumeId);
  return profile.resumes.find((r) => r.id === active?.variantOf) ?? active;
}

/** On an address many employers share, with no name of this one: a short answer can only be kept for all of them. */
function forAll(field: FieldReport, raw: string): Destination | null {
  const answer = raw.trim();
  const question = field.label.replace(/\s+/g, ' ').replace(/^[*＊\s]+|[*＊\s]+$/g, '').trim();
  return !field.fieldKey && answer && answer.length <= SITE_ANSWER_MAX && canBeCommon(question) ? { to: 'common', site: null, question, answer, auto: false } : null;
}

/** The boxes read back that have somewhere to go, each place once. */
export function typedRows(fields: readonly FieldReport[], values: readonly TypedValue[], profile: Profile, resumeId: string | null, language: 'zh' | 'en', pageUrl = ''): TypedRow[] {
  const resume = resumeToKeep(profile, resumeId);
  if (!resume) return [];
  const site = siteOf(pageUrl);
  // The same question twice on one form: nothing would say which of the two an answer belongs to.
  const once = oneOfAKind(fields.map((f) => f.label));
  const seen = new Set<string>();
  return rowsToRead(fields).flatMap((field) => {
    const frameId = field.frameId ?? 0;
    const typed = values.find((v) => v.fieldId === field.fieldId && v.frameId === frameId);
    const mine = once.has(askKey(field.label));
    const destination = typed ? (destinationOf(field, typed.value, resume, profile.answerLibrary ?? [], language, mine ? site : null) ?? (mine && site === null && /^https?:/i.test(pageUrl) ? forAll(field, typed.value) : null)) : null;
    const key = destination && ('path' in destination ? destination.path : destination.question);
    if (!destination || !key || seen.has(key)) return [];
    if ((destination.to === 'site' || destination.to === 'common') && saidInBook(profile.commonAnswers, destination.question, destination.answer)) return [];
    seen.add(key);
    return [{ id: `${frameId}:${field.fieldId}`, label: field.label, destination }];
  });
}

/** Write the ticked rows. A place filled in the meantime is left as it is. */
export function keepTyped(profile: Profile, rows: readonly TypedRow[], resumeId: string | null, company: string): Profile {
  const id = resumeToKeep(profile, resumeId)?.id;
  let next = profile;
  let answers = profile.answerLibrary ?? [];
  let siteAnswers = profile.siteAnswers;
  let commonAnswers = profile.commonAnswers;
  let taught = profile.taught;
  for (const { destination: d } of rows) {
    if (d.to === 'library') answers = keepAnswer(answers, { question: d.question, answer: d.answer, company: company && d.answer.toLowerCase().includes(company.toLowerCase()) ? company : '' });
    else if (d.to === 'site') siteAnswers = withSiteAnswer(siteAnswers, { site: d.site, question: d.question, answer: d.answer }, Date.now());
    else if (d.to === 'taught') taught = teach(taught, { question: d.question, key: d.key, was: d.was, to: d.answer }, Date.now(), `t-${crypto.randomUUID()}`);
    else if (d.to === 'change') {
      if (resumeId) next = updateResume(next, resumeId, (r) => (getByPath(r, d.path) === d.was ? setByPath(r, d.path, d.value) : r));
    } else if (d.to === 'common') {
      commonAnswers = (d.auto ? keepCommonAuto : keepCommon)(commonAnswers, d, Date.now(), `c-${crypto.randomUUID()}`);
      // What was kept for this one site would still come first there.
      siteAnswers = siteAnswers?.filter((a) => a.site !== d.site || askKey(a.question) !== askKey(d.question));
    } else if (id) next = updateResume(next, id, (r) => (isEmpty(getByPath(r, d.path)) ? setByPath(r, d.path, d.value) : r));
  }
  if (siteAnswers !== profile.siteAnswers) next = { ...next, siteAnswers };
  if (commonAnswers !== profile.commonAnswers) next = { ...next, commonAnswers };
  if (taught !== profile.taught) next = { ...next, taught: taught ?? [] };
  return answers === (profile.answerLibrary ?? []) || answers.length === 0 ? next : { ...next, answerLibrary: answers };
}
