// Application records (网申记录): the pure reducers. `applications` stays ordered by openedAt, newest
// first. Status is the person's: the only automatic move is 想投 → 填写中 on the first fill.
import { withoutOldPause, type Ending, type Paused, type SentCopy, type Via } from '../../../../../src/tracker/schema';
import { DEMO_ORIGIN } from '../../browser/model/constants';
import { cleanTitle, sameSite } from '../../browser/model/recentTitle';
import {
  APPLICATIONS_MAX,
  HISTORY_MAX,
  UNTOUCHED_MAX,
  type AppState,
  type ApplicationRecord,
  type ApplicationStatus,
  type Deadline,
  type FillEntry,
} from '../../store/appStateStore';
import { recentKey } from '../../store/recentPages';
import { mergeEvents } from '../../../../../src/tracker/events';
import { mergeDuplicate } from '../../../../../src/tracker/join';
import { withTableRow } from '../../../../../src/tracker/csv';
import { withShared } from '../../../../../src/tracker/recordCode';
import { mergeLogs } from '../../../../../src/tracker/pace';
import { mergePractice, mergeTasks } from '../../../../../src/tracker/tasks';
import { JOB_TEXT_MAX, TAGS_MAX, type ApplicationEvent, type JobInfo, type Letter, type ApplicationTask, type Offer, type People, type PracticeMark } from '../../../../../src/tracker/schema';
import { guessCompany } from './guessCompany';

/** The link without its #fragment: two hash routes of one page are one record. */
export const recordKey = (url: string): string => recentKey(url);

export const displayName = (r: ApplicationRecord): string => r.company || r.host;

/** What Android accepts as a record id (IncomingIntents.validRecordId): reminders and shortcuts carry it. */
const NATIVE_RECORD_ID = /^[A-Za-z0-9-]{1,64}$/;

/** The id can travel to native code. One that cannot (hand-edited or foreign export) would make the plugin reject
 *  the whole reminder or shortcut sync, so callers leave such a record out and import gives it a new id. */
export function nativeSafeId(id: string): boolean {
  return NATIVE_RECORD_ID.test(id);
}

const randomId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

/** Nobody worked on it: 想投, no fill, no deadline, no notes, company still guessed, no position. */
export function isUntouched(r: ApplicationRecord): boolean {
  return r.status === 'wish' && r.history.length === 0 && !r.deadline && r.notes === '' && r.companyGuessed && r.position === '' && !r.events?.length && !r.job;
}

function recordable(url: string): boolean {
  try {
    const u = new URL(url);
    return (u.protocol === 'http:' || u.protocol === 'https:') && u.origin !== DEMO_ORIGIN;
  } catch {
    return false;
  }
}

const byOpenedDesc = (a: ApplicationRecord, b: ApplicationRecord) => b.openedAt - a.openedAt;

function oldest(records: readonly ApplicationRecord[], which: (r: ApplicationRecord) => boolean): ApplicationRecord | undefined {
  let found: ApplicationRecord | undefined;
  for (const r of records) if (which(r) && (found === undefined || r.openedAt < found.openedAt)) found = r;
  return found;
}

/** At most 30 untouched records (oldest out) and 500 in all (oldest 结束 first, then the oldest). */
export function prune(state: AppState): AppState {
  let list = state.applications;
  let untouched = list.filter(isUntouched).length;
  while (untouched > UNTOUCHED_MAX) {
    const drop = oldest(list, isUntouched);
    list = list.filter((r) => r !== drop);
    untouched -= 1;
  }
  while (list.length > APPLICATIONS_MAX) {
    const drop = oldest(list, (r) => r.status === 'closed') ?? oldest(list, () => true);
    list = list.filter((r) => r !== drop);
  }
  return list === state.applications ? state : { ...state, applications: list };
}

/** Cut to `max` UTF-16 units without splitting a surrogate pair. */
function cut(value: string, max: number): string {
  if (value.length <= max) return value;
  let t = value.slice(0, max);
  const last = t.charCodeAt(t.length - 1);
  if (last >= 0xd800 && last <= 0xdbff) t = t.slice(0, -1);
  return t;
}

/** A given title, cleaned; nothing when absent or blank. */
const titleOf = (title: string | undefined) => (title === undefined ? undefined : cleanTitle(title) || undefined);

function newRecord(id: string, page: { url: string; host: string; title?: string }, now: number): ApplicationRecord {
  return {
    id,
    url: page.url,
    host: page.host,
    ...(titleOf(page.title) !== undefined ? { title: titleOf(page.title) } : {}),
    company: guessCompany(page.title, page.host),
    companyGuessed: true,
    position: '',
    status: 'wish',
    statusAt: now,
    remind: false,
    notes: '',
    createdAt: now,
    openedAt: now,
    updatedAt: now,
    history: [],
  };
}

/** Every non-demo http(s) page the person opens creates or bumps a record (on top). */
export function upsertOnOpen(
  state: AppState,
  page: { url: string; host: string; title?: string },
  now: number,
  newId: () => string = randomId,
): { state: AppState; id: string | null } {
  if (!recordable(page.url)) return { state, id: null };
  const key = recordKey(page.url);
  const existing = state.applications.find((r) => recordKey(r.url) === key);
  let record: ApplicationRecord;
  if (existing) {
    const title = titleOf(page.title) ?? existing.title;
    record = {
      ...existing,
      url: page.url,
      host: page.host,
      ...(title !== undefined ? { title } : {}),
      company: existing.companyGuessed ? guessCompany(title, page.host) : existing.company,
      openedAt: now,
      updatedAt: now,
    };
  } else {
    record = newRecord(newId(), page, now);
  }
  const rest = state.applications.filter((r) => r !== existing);
  return { state: prune({ ...state, applications: [record, ...rest] }), id: record.id };
}

/** Add by hand (3.14). A listed link returns that record unchanged. */
export function addManual(
  state: AppState,
  page: { url: string; host: string; company: string; position: string },
  now: number,
  newId: () => string = randomId,
): { state: AppState; id: string; existed: boolean } {
  const key = recordKey(page.url);
  const existing = state.applications.find((r) => recordKey(r.url) === key);
  if (existing) return { state, id: existing.id, existed: true };
  const company = cut(page.company.trim(), 80);
  const record: ApplicationRecord = {
    ...newRecord(newId(), { url: page.url, host: page.host }, now),
    company,
    companyGuessed: company === '',
    position: cut(page.position.trim(), 80),
  };
  return { state: prune({ ...state, applications: [record, ...state.applications] }), id: record.id, existed: false };
}

function patchRecord(state: AppState, id: string, change: (r: ApplicationRecord) => ApplicationRecord): AppState {
  const index = state.applications.findIndex((r) => r.id === id);
  if (index === -1) return state;
  const before = state.applications[index]!;
  const after = change(before);
  if (after === before) return state;
  const applications = state.applications.slice();
  applications[index] = withoutOldPause(after, after.updatedAt);
  return { ...state, applications };
}

/** The page's title once it loads (same rules as updateRecentTitle); refreshes a guessed company. */
export function updateRecordTitle(state: AppState, id: string, title: string, pageHost: string): AppState {
  return patchRecord(state, id, (r) => {
    if (!sameSite(r.host, pageHost)) return r;
    const clean = cleanTitle(title);
    if (!clean || clean === 'about:blank' || clean === r.host || clean === pageHost || clean === r.url) return r;
    if (clean === r.title) return r;
    return { ...r, title: clean, company: r.companyGuessed ? guessCompany(clean, r.host) : r.company };
  });
}

const FIELD_MAX = { company: 80, position: 80, notes: 1000 } as const;

export function editRecord(
  state: AppState,
  id: string,
  patch: Partial<Pick<ApplicationRecord, 'company' | 'position' | 'notes'>>,
  now: number,
): AppState {
  return patchRecord(state, id, (r) => {
    const next = { ...r };
    let changed = false;
    for (const field of ['company', 'position', 'notes'] as const) {
      const value = patch[field];
      if (value === undefined) continue;
      const clean = cut(value.trim(), FIELD_MAX[field]);
      if (clean === r[field]) continue;
      next[field] = clean;
      changed = true;
      if (field === 'company') next.companyGuessed = false;
    }
    if (!changed) return r;
    next.updatedAt = now;
    return next;
  });
}

export function setStatus(state: AppState, id: string, status: ApplicationStatus, now: number): AppState {
  return patchRecord(state, id, (r) => (r.status === status ? r : { ...r, status, statusAt: now, updatedAt: now }));
}

/** One state for several records, or a tag more on each. */
export function changeMany(state: AppState, ids: ReadonlySet<string>, change: { status: ApplicationStatus } | { tag: string }, now: number): AppState {
  let next = state;
  for (const r of state.applications) {
    if (!ids.has(r.id)) continue;
    next = 'status' in change ? setStatus(next, r.id, change.status, now) : r.tags?.includes(change.tag.trim()) ? next : setTags(next, r.id, [...(r.tags ?? []), change.tag], now);
  }
  return next;
}

const sameDeadline = (a: Deadline | undefined, b: Deadline | null) =>
  (a === undefined && b === null) || (a !== undefined && b !== null && a.date === b.date && a.time === b.time);

/** null removes the deadline and the reminder; a first deadline takes reminders.defaultOn. */
export function setDeadline(state: AppState, id: string, deadline: Deadline | null, now: number): AppState {
  return patchRecord(state, id, (r) => {
    if (sameDeadline(r.deadline, deadline)) return r;
    if (deadline === null) {
      const { deadline: _gone, ...rest } = r;
      return { ...rest, remind: false, updatedAt: now };
    }
    const clean: Deadline = { date: deadline.date, ...(deadline.time ? { time: deadline.time } : {}) };
    return { ...r, deadline: clean, remind: r.deadline ? r.remind : state.reminders.defaultOn, updatedAt: now };
  });
}

export function setEvents(state: AppState, id: string, change: (events: ApplicationEvent[] | undefined) => ApplicationEvent[], now: number): AppState {
  return patchRecord(state, id, (r) => ({ ...r, events: change(r.events), updatedAt: now }));
}

/** null deletes the letter. */
/** The answers kept from a page; null takes the copy away. */
export function setSent(state: AppState, id: string, change: (before: SentCopy | undefined) => SentCopy | null, now: number): AppState {
  return patchRecord(state, id, ({ sent: before, ...r }) => {
    const sent = change(before);
    return { ...r, ...(sent ? { sent } : {}), updatedAt: now };
  });
}

export function setPaused(state: AppState, id: string, paused: Paused | undefined, now: number): AppState {
  return patchRecord(state, id, ({ paused: _was, ...r }) => ({ ...r, ...(paused ? { paused, status: 'filling' as const } : {}), updatedAt: now }));
}

export function setVia(state: AppState, id: string, via: Via | undefined, now: number): AppState {
  return patchRecord(state, id, ({ via: _was, ...r }) => ({ ...r, ...(via ? { via } : {}), updatedAt: now }));
}

export function setEnding(state: AppState, id: string, ending: Ending | undefined, now: number): AppState {
  return patchRecord(state, id, ({ ending: _was, ...r }) => ({ ...r, ...(ending ? { ending } : {}), updatedAt: now }));
}

export function setLetter(state: AppState, id: string, letter: Letter | null, now: number): AppState {
  return patchRecord(state, id, (r) => {
    if (letter) return { ...r, letter, updatedAt: now };
    if (!r.letter) return r;
    const { letter: _gone, ...rest } = r;
    return { ...rest, updatedAt: now };
  });
}

/** null deletes what was noted of an offer. */
export function setOffer(state: AppState, id: string, offer: Offer | null, now: number): AppState {
  return patchRecord(state, id, (r) => {
    if (offer) return { ...r, offer, updatedAt: now };
    if (!r.offer) return r;
    const { offer: _gone, ...rest } = r;
    return { ...rest, updatedAt: now };
  });
}

export function setTasks(state: AppState, id: string, change: (tasks: ApplicationTask[] | undefined) => ApplicationTask[], now: number): AppState {
  return patchRecord(state, id, (r) => ({ ...r, tasks: change(r.tasks), updatedAt: now }));
}

export function setTags(state: AppState, id: string, tags: readonly string[], now: number): AppState {
  const clean = [...new Set(tags.map((x) => x.trim().slice(0, 20)).filter(Boolean))].slice(0, TAGS_MAX);
  return patchRecord(state, id, (r) => ({ ...r, tags: clean, updatedAt: now }));
}

export function setStar(state: AppState, id: string, on: boolean, now: number): AppState {
  return patchRecord(state, id, ({ star: _was, ...r }) => ({ ...r, ...(on ? { star: true as const } : {}), updatedAt: now }));
}

/** Two records of one job become the first one. */
export function mergeRecords(state: AppState, keptId: string, otherId: string, now: number): AppState {
  const kept = state.applications.find((r) => r.id === keptId);
  const other = state.applications.find((r) => r.id === otherId);
  if (!kept || !other) return state;
  const one = mergeDuplicate(kept, other, now);
  return { ...state, applications: state.applications.filter((r) => r.id !== otherId).map((r) => (r.id === keptId ? one : r)) };
}

/** An application from another device: a new record, or added to the one of the same page. */
export function takeShared(state: AppState, got: ApplicationRecord, now: number): AppState {
  const mine = state.applications.find((r) => recordKey(r.url) === recordKey(got.url));
  const applications = mine ? state.applications.map((r) => (r === mine ? withShared(mine, got, now) : r)) : [got, ...state.applications];
  return prune({ ...state, applications: applications.sort(byOpenedDesc) });
}

/** The rows of a table: new pages are added, and a page already here gets what it lacks. */
export function importRows(state: AppState, rows: readonly ApplicationRecord[]): { state: AppState; added: number; updated: number } {
  const list = state.applications.slice();
  let added = 0;
  let updated = 0;
  for (const row of rows) {
    const at = list.findIndex((r) => recordKey(r.url) === recordKey(row.url));
    if (at < 0) {
      list.push(row);
      added += 1;
      continue;
    }
    const next = withTableRow(list[at]!, row);
    if (next === list[at]) continue;
    list[at] = next;
    updated += 1;
  }
  return { state: prune({ ...state, applications: list.sort(byOpenedDesc) }), added, updated };
}

/** They look the same and are not. */
export const setDistinct = (state: AppState, id: string, other: string, now: number): AppState =>
  patchRecord(state, id, (r) => ({ ...r, distinct: [...(r.distinct ?? []), other].slice(-20), updatedAt: now }));

export function setPractice(state: AppState, id: string, change: (marks: PracticeMark[] | undefined) => PracticeMark[], now: number): AppState {
  return patchRecord(state, id, (r) => ({ ...r, practice: change(r.practice), updatedAt: now }));
}

export function setPeople(state: AppState, id: string, change: (people: People) => People, now: number): AppState {
  return patchRecord(state, id, (r) => ({ ...r, people: { ...change(r.people ?? { contacts: [], login: '', updatedAt: now }), updatedAt: now }, updatedAt: now }));
}

/** null forgets the job text. */
export function setJob(state: AppState, id: string, job: JobInfo | null, now: number): AppState {
  return patchRecord(state, id, (r) => {
    if (job) return { ...r, job, updatedAt: now };
    if (!r.job) return r;
    const { job: _gone, ...rest } = r;
    return { ...rest, updatedAt: now };
  });
}

/** A job read from a page, as the browser's job sheet hands it over. */
export interface JobInput {
  url: string;
  title?: string;
  company: string;
  position: string;
  city: string;
  salary: string;
  deadline?: Deadline;
  text: string;
}

/** Keep the job a page describes: the page's own record with its gaps filled in, or a new one on the wish list. */
export function keepJob(
  state: AppState,
  input: JobInput,
  now: number,
  newId: () => string = randomId,
): { state: AppState; id: string | null; added: boolean } {
  if (!recordable(input.url)) return { state, id: null, added: false };
  const key = recordKey(input.url);
  const mine = state.applications.find((r) => recordKey(r.url) === key);
  const before = mine ?? newRecord(newId(), { url: input.url, host: new URL(input.url).host, ...(input.title ? { title: input.title } : {}) }, now);
  const company = cut(input.company.trim(), 80);
  const fields = { text: cut(input.text.trim(), JOB_TEXT_MAX), city: cut(input.city.trim(), 80), salary: cut(input.salary.trim(), 80) };
  const record: ApplicationRecord = {
    ...before,
    ...(before.companyGuessed && company ? { company, companyGuessed: false } : {}),
    ...(before.position === '' ? { position: cut(input.position.trim(), 80) } : {}),
    ...(!before.deadline && input.deadline ? { deadline: input.deadline, remind: state.reminders.defaultOn } : {}),
    ...(fields.text || fields.city || fields.salary ? { job: { ...fields, savedAt: now } } : {}),
    updatedAt: now,
  };
  const applications = mine ? state.applications.map((r) => (r === mine ? record : r)) : [record, ...state.applications];
  return { state: prune({ ...state, applications }), id: record.id, added: !mine };
}

/** The resume version made for this application. */
export function setVariant(state: AppState, id: string, variant: { id: string; title: string }, now: number): AppState {
  return patchRecord(state, id, (r) => ({ ...r, variantId: variant.id, variantTitle: cut(variant.title, 120), updatedAt: now }));
}

export function setOutcome(state: AppState, id: string, outcome: ApplicationRecord['outcome'], now: number): AppState {
  return patchRecord(state, id, (r) => (r.outcome === outcome ? r : { ...r, outcome, updatedAt: now }));
}

export function setRemind(state: AppState, id: string, on: boolean, now: number): AppState {
  return patchRecord(state, id, (r) => (r.remind === on ? r : { ...r, remind: on, updatedAt: now }));
}

export function deleteRecord(
  state: AppState,
  id: string,
): { state: AppState; removed: { record: ApplicationRecord; index: number } | null } {
  const index = state.applications.findIndex((r) => r.id === id);
  if (index === -1) return { state, removed: null };
  const record = state.applications[index]!;
  return { state: { ...state, applications: state.applications.filter((r) => r !== record) }, removed: { record, index } };
}

/** Undo a delete. A record for the same link opened since wins and the old one stays gone. */
export function restoreRecord(state: AppState, removed: { record: ApplicationRecord; index: number }): AppState {
  const key = recordKey(removed.record.url);
  if (state.applications.some((r) => recordKey(r.url) === key || r.id === removed.record.id)) return state;
  const applications = state.applications.slice();
  applications.splice(Math.min(removed.index, applications.length), 0, removed.record);
  applications.sort(byOpenedDesc); // stable
  return prune({ ...state, applications });
}

/** A finished fill: newest first, at most 20; 想投 becomes 填写中. */
export function recordFill(state: AppState, id: string, entry: FillEntry, now: number): AppState {
  return patchRecord(state, id, (r) => ({
    ...r,
    history: [entry, ...r.history].slice(0, HISTORY_MAX),
    ...(r.status === 'wish' ? { status: 'filling' as const, statusAt: now } : {}),
    updatedAt: now,
  }));
}

export function markFillUndone(state: AppState, id: string, at: number): AppState {
  return patchRecord(state, id, (r) => {
    if (!r.history.some((h) => h.at === at && !h.undone)) return r;
    return { ...r, history: r.history.map((h) => (h.at === at ? { ...h, undone: true } : h)) };
  });
}

function mergeHistories(primary: readonly FillEntry[], secondary: readonly FillEntry[]): FillEntry[] {
  const seen = new Set<number>();
  const all: FillEntry[] = [];
  for (const h of [...primary, ...secondary]) {
    if (seen.has(h.at)) continue;
    seen.add(h.at);
    all.push(h);
  }
  return all.sort((a, b) => b.at - a.at).slice(0, HISTORY_MAX);
}

/** Of two versions of one part, the one written last. */
const laterOf = <T extends { updatedAt: number }>(a: T | undefined, b: T | undefined): T | undefined => (!b || (a && a.updatedAt >= b.updatedAt) ? a : b);

/** Import (5.8): replace, or merge by link where the newer edit wins, my id is kept and histories are joined. */
export function mergeImported(
  state: AppState,
  incoming: readonly ApplicationRecord[],
  mode: 'merge' | 'replace',
  newId: () => string = randomId,
): { state: AppState; added: number; updated: number } {
  if (mode === 'replace') {
    const applications = incoming.map((r) => (nativeSafeId(r.id) ? r : { ...r, id: newId() })).sort(byOpenedDesc);
    return { state: prune({ ...state, applications }), added: incoming.length, updated: 0 };
  }
  const list = state.applications.slice();
  let added = 0;
  let updated = 0;
  for (const theirs of incoming) {
    const key = recordKey(theirs.url);
    const index = list.findIndex((r) => recordKey(r.url) === key);
    if (index === -1) {
      const taken = !nativeSafeId(theirs.id) || list.some((r) => r.id === theirs.id);
      list.push(taken ? { ...theirs, id: newId() } : theirs);
      added += 1;
      continue;
    }
    const mine = list[index]!;
    const newer = theirs.updatedAt > mine.updatedAt;
    const history = newer ? mergeHistories(theirs.history, mine.history) : mergeHistories(mine.history, theirs.history);
    const base = newer ? { ...theirs, id: mine.id } : mine;
    const events = newer ? mergeEvents(theirs.events, mine.events) : mergeEvents(mine.events, theirs.events);
    const job = base.job ?? mine.job ?? theirs.job;
    const letter = laterOf(base.letter, newer ? mine.letter : theirs.letter);
    const offer = laterOf(base.offer, newer ? mine.offer : theirs.offer);
    const people = laterOf(base.people, newer ? mine.people : theirs.people);
    const sent = laterOf(base.sent, newer ? mine.sent : theirs.sent);
    const via = base.via ?? mine.via ?? theirs.via;
    const ending = laterOf(base.ending, newer ? mine.ending : theirs.ending);
    const tasks = newer ? mergeTasks(theirs.tasks, mine.tasks) : mergeTasks(mine.tasks, theirs.tasks);
    const practice = mergePractice(mine.practice, theirs.practice);
    const log = mergeLogs(mine.log, theirs.log);
    const joinedMore =
      (practice?.length ?? 0) > (mine.practice?.length ?? 0) ||
      people !== mine.people ||
      sent !== mine.sent ||
      (!mine.via && !!via) ||
      ending !== mine.ending ||
      (tasks?.length ?? 0) > (mine.tasks?.length ?? 0) ||
      letter !== mine.letter ||
      offer !== mine.offer ||
      history.length !== mine.history.length || history.some((h, i) => h !== mine.history[i]) || (events?.length ?? 0) > (mine.events?.length ?? 0) || (!mine.job && !!job);
    if (!newer && !joinedMore) continue;
    list[index] = { ...base, history, ...(events ? { events } : {}), ...(job ? { job } : {}), ...(letter ? { letter } : {}), ...(offer ? { offer } : {}), ...(people ? { people } : {}), ...(sent ? { sent } : {}), ...(via ? { via } : {}), ...(ending ? { ending } : {}), ...(tasks ? { tasks } : {}), ...(practice ? { practice } : {}), ...(log ? { log } : {}) };
    updated += 1;
  }
  list.sort(byOpenedDesc);
  return { state: prune({ ...state, applications: list }), added, updated };
}
