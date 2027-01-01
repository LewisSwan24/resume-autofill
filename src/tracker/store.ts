// Extension-side application tracker persistence in `chrome.storage.local` + pure merge/filter helpers.
import { browser } from 'wxt/browser';
import { z } from 'zod';
import { VaultLockedError, decryptProfileWithVault, encryptProfileWithVault, getVaultMeta, getVaultStatus, isEncryptedVaultBlob } from '../storage/vault';
import { withTableRow } from './csv';
import { joined, mergeDuplicate } from './join';
import { pageKey } from './pageKey';
import { withShared } from './recordCode';
import { withStatusLog } from './pace';
import { guessCompany, cleanTitle } from './guessCompany';
import {
  APPLICATIONS_MAX,
  ApplicationRecordSchema,
  HISTORY_MAX,
  JOB_TEXT_MAX,
  PAUSED_DAYS,
  isHttpUrl,
  readRecord,
  type ApplicationRecord,
  type ApplicationStatus,
  type Deadline,
  type FillEntry,
} from './schema';
import { TRACKER_PRIVATE_KEY, joinRecord, splitAll, type PrivateParts } from './sealed';

export const TRACKER_STORAGE_KEY = 'extensionTracker';

const TrackerListSchema = z.array(ApplicationRecordSchema).max(APPLICATIONS_MAX);

export const recordKey = pageKey;

function cut(value: string, max: number): string {
  if (value.length <= max) return value;
  let t = value.slice(0, max);
  const last = t.charCodeAt(t.length - 1);
  if (last >= 0xd800 && last <= 0xdbff) t = t.slice(0, -1);
  return t;
}

const randomId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

let queue: Promise<unknown> = Promise.resolve();
function exclusive<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task, task);
  queue = run.catch(() => undefined);
  return run;
}

type Dek = Uint8Array<ArrayBuffer>;

function isPastPause(raw: unknown): boolean {
  const at = (raw as { paused?: { at?: unknown } } | null)?.paused?.at;
  return typeof at === 'number' && Date.now() - at >= PAUSED_DAYS * 86_400_000;
}

function parseRecords(raw: unknown): ApplicationRecord[] {
  // One record at a time: a single bad one must not empty the list, which the next save would then make final.
  return Array.isArray(raw)
    ? raw.flatMap((r) => {
        const read = readRecord(r);
        return read ? [read] : [];
      }).slice(0, APPLICATIONS_MAX)
    : [];
}

interface Opened {
  records: ApplicationRecord[];
  /** The private parts: not kept apart, kept apart and read, or kept apart and out of reach because the vault is locked. */
  own: 'none' | 'read' | 'locked';
  /** Somewhere a sealed place where a form was left is no longer wanted. */
  past?: boolean;
}

async function open(rawDek?: Dek): Promise<Opened> {
  const stored = await browser.storage.local.get([TRACKER_STORAGE_KEY, TRACKER_PRIVATE_KEY]);
  const records = parseRecords(stored[TRACKER_STORAGE_KEY]);
  const sealed: unknown = stored[TRACKER_PRIVATE_KEY];
  if (!isEncryptedVaultBlob(sealed)) return { records, own: 'none' };
  try {
    const own = (await decryptProfileWithVault(sealed, { touchSession: false, ...(rawDek ? { rawDekOverride: rawDek } : {}) })) as PrivateParts;
    // Checked again once whole: what was sealed may be from an older version.
    const whole = records.map((r) => readRecord(joinRecord(r, own[r.id])) ?? r);
    return { records: whole, own: 'read', past: whole.some((r) => own[r.id]?.paused && !r.paused) };
  } catch (error) {
    if (error instanceof VaultLockedError) return { records, own: 'locked' };
    throw error;
  }
}

/** The records. While the vault is locked they come without the letters and notes, which it keeps. */
export async function loadApplications(): Promise<ApplicationRecord[]> {
  const stored = (await browser.storage.local.get(TRACKER_STORAGE_KEY))[TRACKER_STORAGE_KEY];
  // Reading leaves out where a form was left more than thirty days ago; writing the list again takes it off the disk as well.
  if (Array.isArray(stored) && stored.some((r: unknown) => isPastPause(r))) await exclusive(async () => write(await openToChange())).catch(() => undefined);
  const got = await open();
  if (got.past) await exclusive(async () => write(await openToChange())).catch(() => undefined);
  return got.records;
}

/**
 * What the running change read. Changes run one at a time, so the write that ends one knows whether the private parts
 * were in what it read; if they were not, they are left as they are.
 */
let reading: Opened = { records: [], own: 'none' };
async function openToChange(): Promise<ApplicationRecord[]> {
  reading = await open();
  return reading.records;
}

async function write(changed: readonly ApplicationRecord[], rawDek?: Dek): Promise<void> {
  // Checked here as well as on reading: what does not fit would be gone the next time the list is opened.
  const records = changed.map((r) => readRecord(withStatusLog(r)) ?? r);
  const vault = rawDek !== undefined || (await getVaultMeta()) !== null;
  if (!vault) {
    await browser.storage.local.set({ [TRACKER_STORAGE_KEY]: records });
    return;
  }
  const { open: plain, own } = splitAll(records);
  if (rawDek === undefined && (reading.own === 'locked' || !(await getVaultStatus()).unlocked)) {
    // Read a moment ago and locked since: what was read must not go back in the open.
    if (reading.own === 'read') throw new VaultLockedError('locked');
    // The same for new writing. Notes from before the vault kept them apart stay as they are until it is unlocked.
    const before = splitAll(reading.records).own;
    for (const [id, part] of Object.entries(own)) if (JSON.stringify(part) !== JSON.stringify(before[id])) throw new VaultLockedError('locked');
    await browser.storage.local.set({ [TRACKER_STORAGE_KEY]: records });
    return;
  }
  if (Object.keys(own).length === 0) {
    await browser.storage.local.set({ [TRACKER_STORAGE_KEY]: plain });
    await browser.storage.local.remove(TRACKER_PRIVATE_KEY);
    return;
  }
  await browser.storage.local.set({ [TRACKER_STORAGE_KEY]: plain, [TRACKER_PRIVATE_KEY]: await encryptProfileWithVault(JSON.stringify(own), rawDek) });
}

export function saveApplications(records: ApplicationRecord[]): Promise<ApplicationRecord[]> {
  return exclusive(async () => {
    await openToChange();
    if (reading.own === 'locked') throw new VaultLockedError('locked');
    const parsed = TrackerListSchema.parse(records.slice(0, APPLICATIONS_MAX));
    await write(parsed);
    return parsed;
  });
}

/** Read the whole list with a given key: what the vault's own steps need while the session key is changing. */
export const openApplications = async (rawDek?: Dek): Promise<ApplicationRecord[]> => (await open(rawDek)).records;

/** The vault was just turned on (with its key) or off: the private parts are sealed, or put back in the records. */
export function resealApplications(records: readonly ApplicationRecord[], rawDek?: Dek): Promise<void> {
  return exclusive(async () => {
    reading = { records: [], own: 'none' };
    if (rawDek) return write(records, rawDek);
    await browser.storage.local.set({ [TRACKER_STORAGE_KEY]: records });
    await browser.storage.local.remove(TRACKER_PRIVATE_KEY);
  });
}

/** The vault was just unlocked: letters and notes still in the open, from a version before it kept them apart, are sealed now. */
export function sealOpenNotes(): Promise<void> {
  return exclusive(async () => {
    const raw = parseRecords((await browser.storage.local.get(TRACKER_STORAGE_KEY))[TRACKER_STORAGE_KEY]);
    if (Object.keys(splitAll(raw).own).length === 0) return;
    const records = await openToChange();
    if (reading.own !== 'locked') await write(records);
  });
}

/** The passphrase is lost and the vault deleted: what it had sealed cannot be read again. */
export const forgetSealedApplications = (): Promise<void> => browser.storage.local.remove(TRACKER_PRIVATE_KEY);

export interface RecordFillInput {
  url: string;
  title?: string;
  filled: number;
  attention: number;
  skipped: number;
  resumeId?: string;
  variantId?: string;
  variantTitle?: string;
  locale?: string;
  now?: number;
}

/** Create or update an application record from a completed fill report. */
export function recordFillApplication(input: RecordFillInput): Promise<ApplicationRecord | null> {
  if (!isHttpUrl(input.url)) return Promise.resolve(null);
  return exclusive(async () => {
    const now = input.now ?? Date.now();
    const list = await openToChange();
    const key = recordKey(input.url);
    const parsedUrl = new URL(input.url);
    const host = parsedUrl.host;
    const entry: FillEntry = {
      at: now,
      ...(input.resumeId ? { resumeId: input.resumeId } : {}),
      ...(input.variantId ? { variantId: input.variantId } : {}),
      ...(input.variantTitle ? { variantTitle: cut(input.variantTitle, 120) } : {}),
      ...(input.locale ? { locale: input.locale } : {}),
      filled: Math.max(0, Math.floor(input.filled)),
      attention: Math.max(0, Math.floor(input.attention)),
      skipped: Math.max(0, Math.floor(input.skipped)),
      undone: false,
    };

    const idx = list.findIndex((r) => recordKey(r.url) === key);
    let record: ApplicationRecord;
    if (idx >= 0) {
      const existing = list[idx]!;
      const title = input.title ? cleanTitle(input.title) || existing.title : existing.title;
      record = {
        ...existing,
        url: input.url,
        host,
        ...(title ? { title } : {}),
        ...(input.variantId ? { variantId: input.variantId } : {}),
        ...(input.variantTitle ? { variantTitle: cut(input.variantTitle, 120) } : {}),
        company: existing.companyGuessed ? guessCompany(title, input.url) : existing.company,
        status: existing.status === 'wish' ? 'filling' : existing.status,
        statusAt: existing.status === 'wish' ? now : existing.statusAt,
        openedAt: now,
        updatedAt: now,
        history: [entry, ...existing.history].slice(0, HISTORY_MAX),
      };
      const next = [record, ...list.filter((_, i) => i !== idx)].slice(0, APPLICATIONS_MAX);
      await write(next);
      return record;
    }

    const title = input.title ? cleanTitle(input.title) || undefined : undefined;
    record = ApplicationRecordSchema.parse({
      id: randomId(),
      url: input.url,
      host,
      ...(title ? { title } : {}),
      ...(input.variantId ? { variantId: input.variantId } : {}),
      ...(input.variantTitle ? { variantTitle: cut(input.variantTitle, 120) } : {}),
      company: guessCompany(title, input.url),
      companyGuessed: true,
      position: '',
      status: 'filling',
      statusAt: now,
      remind: false,
      notes: '',
      createdAt: now,
      openedAt: now,
      updatedAt: now,
      history: [entry],
    });
    const next = [record, ...list].slice(0, APPLICATIONS_MAX);
    await write(next);
    return record;
  });
}

export function addManualApplication(input: {
  url: string;
  company: string;
  position: string;
  deadline?: Deadline;
  now?: number;
}): Promise<ApplicationRecord | null> {
  if (!isHttpUrl(input.url)) return Promise.resolve(null);
  return exclusive(async () => {
    const now = input.now ?? Date.now();
    const list = await openToChange();
    const key = recordKey(input.url);
    const existing = list.find((r) => recordKey(r.url) === key);
    if (existing) return existing;
    const host = new URL(input.url).host;
    const company = cut(input.company.trim(), 80);
    const record = ApplicationRecordSchema.parse({
      id: randomId(),
      url: input.url,
      host,
      company: company || guessCompany(undefined, input.url),
      companyGuessed: company === '',
      position: cut(input.position.trim(), 80),
      status: 'wish',
      statusAt: now,
      ...(input.deadline ? { deadline: input.deadline } : {}),
      remind: false,
      notes: '',
      createdAt: now,
      openedAt: now,
      updatedAt: now,
      history: [],
    });
    const next = [record, ...list].slice(0, APPLICATIONS_MAX);
    await write(next);
    return record;
  });
}

export interface JobInput {
  url: string;
  title?: string;
  company: string;
  position: string;
  city: string;
  salary: string;
  text: string;
  deadline?: Deadline;
  now?: number;
}

/** Keep the job a page describes: a new record on the wish list, or the page's own record with its gaps filled in. */
export function saveJobApplication(input: JobInput): Promise<{ record: ApplicationRecord; added: boolean } | null> {
  if (!isHttpUrl(input.url)) return Promise.resolve(null);
  return exclusive(async () => {
    const now = input.now ?? Date.now();
    const list = await openToChange();
    const key = recordKey(input.url);
    const mine = list.find((r) => recordKey(r.url) === key);
    const title = (input.title ? cleanTitle(input.title) : '') || undefined;
    const host = new URL(input.url).host;
    const company = cut(input.company.trim(), 80);
    const position = cut(input.position.trim(), 80);
    const fields = { text: cut(input.text.trim(), JOB_TEXT_MAX), city: cut(input.city.trim(), 80), salary: cut(input.salary.trim(), 80) };
    const job = fields.text || fields.city || fields.salary ? { ...fields, savedAt: now } : undefined;
    const record: ApplicationRecord = mine
      ? {
          ...mine,
          ...(mine.companyGuessed && company ? { company, companyGuessed: false } : {}),
          ...(mine.position === '' ? { position } : {}),
          ...(!mine.deadline && input.deadline ? { deadline: input.deadline } : {}),
          ...(job ? { job } : {}),
          updatedAt: now,
        }
      : ApplicationRecordSchema.parse({
          id: randomId(),
          url: input.url,
          host,
          ...(title ? { title } : {}),
          company: company || guessCompany(title, input.url),
          companyGuessed: company === '',
          position,
          status: 'wish',
          statusAt: now,
          ...(input.deadline ? { deadline: input.deadline } : {}),
          remind: false,
          notes: '',
          createdAt: now,
          openedAt: now,
          updatedAt: now,
          history: [],
          ...(job ? { job } : {}),
        });
    const next = (mine ? list.map((r) => (r.id === record.id ? record : r)) : [record, ...list]).slice(0, APPLICATIONS_MAX);
    await write(next);
    return { record, added: !mine };
  });
}

export type ApplicationPatch = Partial<Pick<ApplicationRecord, 'company' | 'position' | 'notes' | 'status' | 'outcome' | 'deadline' | 'events' | 'job' | 'letter' | 'offer' | 'sent' | 'paused' | 'via' | 'ending' | 'tasks' | 'people' | 'practice' | 'tags' | 'distinct' | 'variantId' | 'variantTitle'>> & { star?: boolean };

/** Change several records at once: the whole selection of a list, or a board column. */
export function updateApplications(ids: readonly string[], patch: Pick<ApplicationPatch, 'status' | 'outcome'>, now = Date.now()): Promise<ApplicationRecord[]> {
  const chosen = new Set(ids);
  return exclusive(async () => {
    const next = (await openToChange()).map((r) => {
      if (!chosen.has(r.id)) return r;
      const moved = patch.status !== undefined && patch.status !== r.status;
      return { ...r, ...(moved ? { status: patch.status!, statusAt: now } : {}), ...(patch.outcome ? { outcome: patch.outcome } : {}), updatedAt: now };
    });
    await write(next);
    return next;
  });
}

export function deleteApplications(ids: readonly string[]): Promise<ApplicationRecord[]> {
  const chosen = new Set(ids);
  return exclusive(async () => {
    const next = (await openToChange()).filter((r) => !chosen.has(r.id));
    await write(next);
    return next;
  });
}

/** Two records of one job become the first one. The list comes back as it was before, for an undo. */
export function mergeApplications(keptId: string, otherId: string): Promise<{ records: ApplicationRecord[]; before: ApplicationRecord[] }> {
  return exclusive(async () => {
    const list = await openToChange();
    const kept = list.find((r) => r.id === keptId);
    const other = list.find((r) => r.id === otherId);
    if (!kept || !other) return { records: list, before: list };
    const one = mergeDuplicate(kept, other, Date.now());
    const next = list.filter((r) => r.id !== otherId).map((r) => (r.id === keptId ? one : r));
    await write(next);
    return { records: next, before: list };
  });
}

/** An application from another device: a new record, or added to the one of the same page. */
export function takeSharedApplication(got: ApplicationRecord): Promise<{ records: ApplicationRecord[]; id: string; added: boolean }> {
  return exclusive(async () => {
    const list = await openToChange();
    const mine = list.find((r) => recordKey(r.url) === recordKey(got.url));
    const next = mine ? list.map((r) => (r === mine ? withShared(mine, got, Date.now()) : r)) : [got, ...list].slice(0, APPLICATIONS_MAX);
    await write(next);
    return { records: next, id: mine?.id ?? got.id, added: !mine };
  });
}

/** Put back what was just deleted. A record made since for the same page stays as it is. */
export function restoreApplications(gone: readonly ApplicationRecord[]): Promise<ApplicationRecord[]> {
  return exclusive(async () => {
    const list = await openToChange();
    const keys = new Set(list.map((r) => recordKey(r.url)));
    const next = [...list, ...gone.filter((r) => !keys.has(recordKey(r.url)))].sort((a, b) => b.openedAt - a.openedAt).slice(0, APPLICATIONS_MAX);
    await write(next);
    return next;
  });
}

/** Rows from a table: a page already listed keeps its record, and only what that lacked is filled in. */
export function importApplications(rows: readonly ApplicationRecord[]): Promise<{ records: ApplicationRecord[]; added: number; updated: number }> {
  return exclusive(async () => {
    const list = await openToChange();
    const byKey = new Map(list.map((r) => [recordKey(r.url), r]));
    let added = 0;
    let updated = 0;
    for (const row of rows) {
      const key = recordKey(row.url);
      const mine = byKey.get(key);
      if (!mine) {
        byKey.set(key, row);
        added++;
        continue;
      }
      const next = withTableRow(mine, row);
      if (next === mine) continue;
      byKey.set(key, next);
      updated++;
    }
    const records = [...byKey.values()].sort((a, b) => b.openedAt - a.openedAt).slice(0, APPLICATIONS_MAX);
    await write(records);
    return { records, added, updated };
  });
}

export function updateApplication(
  id: string,
  patch: ApplicationPatch,
  now = Date.now(),
): Promise<ApplicationRecord[]> {
  return exclusive(async () => {
    const list = await openToChange();
    const next = list.map((r) => {
      if (r.id !== id) return r;
      const updated: ApplicationRecord = { ...r, updatedAt: now };
      if (patch.company !== undefined) {
        updated.company = cut(patch.company.trim(), 80);
        updated.companyGuessed = false;
      }
      if (patch.position !== undefined) updated.position = cut(patch.position.trim(), 80);
      if (patch.notes !== undefined) updated.notes = cut(patch.notes.trim(), 1000);
      if (patch.status !== undefined && patch.status !== r.status) {
        updated.status = patch.status;
        updated.statusAt = now;
      }
      if (patch.outcome !== undefined && patch.outcome !== r.outcome) {
        updated.outcome = patch.outcome;
      }
      if (patch.variantId !== undefined) updated.variantId = patch.variantId;
      if (patch.variantTitle !== undefined) updated.variantTitle = cut(patch.variantTitle, 120);
      if (patch.events !== undefined) updated.events = patch.events;
      if ('job' in patch) {
        if (patch.job) updated.job = patch.job;
        else delete updated.job;
      }
      if ('letter' in patch) {
        if (patch.letter) updated.letter = patch.letter;
        else delete updated.letter;
      }
      if ('offer' in patch) {
        if (patch.offer) updated.offer = patch.offer;
        else delete updated.offer;
      }
      if ('sent' in patch) {
        if (patch.sent) updated.sent = patch.sent;
        else delete updated.sent;
      }
      if ('paused' in patch) {
        if (patch.paused) updated.paused = patch.paused;
        else delete updated.paused;
      }
      if ('via' in patch) {
        if (patch.via) updated.via = patch.via;
        else delete updated.via;
      }
      if ('ending' in patch) {
        if (patch.ending) updated.ending = patch.ending;
        else delete updated.ending;
      }
      if (patch.tasks !== undefined) updated.tasks = patch.tasks;
      if (patch.people !== undefined) updated.people = patch.people;
      if (patch.practice !== undefined) updated.practice = patch.practice;
      if (patch.tags !== undefined) updated.tags = patch.tags;
      if (patch.distinct !== undefined) updated.distinct = patch.distinct;
      if (patch.star === true) updated.star = true;
      else if (patch.star === false) delete updated.star;
      if ('deadline' in patch) {
        if (patch.deadline) updated.deadline = patch.deadline;
        else delete updated.deadline;
      }
      return updated;
    });
    await write(next);
    return next;
  });
}

export function deleteApplication(id: string): Promise<ApplicationRecord[]> {
  return exclusive(async () => {
    const next = (await openToChange()).filter((r) => r.id !== id);
    await write(next);
    return next;
  });
}

/** Merge two record arrays by URL key, keeping the newer `updatedAt` record and unioning fill history. */
export function mergeTrackerRecords(
  existing: readonly ApplicationRecord[],
  incoming: readonly ApplicationRecord[],
): ApplicationRecord[] {
  const byKey = new Map<string, ApplicationRecord>();
  for (const r of existing) byKey.set(recordKey(r.url), r);
  for (const r of incoming) {
    const k = recordKey(r.url);
    const prev = byKey.get(k);
    byKey.set(k, prev ? joined(...(r.updatedAt > prev.updatedAt ? ([r, prev] as const) : ([prev, r] as const))) : r);
  }
  return [...byKey.values()]
    .sort((a, b) => b.openedAt - a.openedAt)
    .slice(0, APPLICATIONS_MAX);
}

export function filterApplications(
  records: readonly ApplicationRecord[],
  filter: 'all' | ApplicationStatus,
  query: string,
): ApplicationRecord[] {
  const terms = query.normalize('NFKC').toLowerCase().split(/\s+/).filter(Boolean);
  return records
    .filter((r) => {
      if (filter !== 'all' && r.status !== filter) return false;
      if (terms.length === 0) return true;
      const hay = [r.company, r.position, r.host, r.title ?? '', r.notes, ...(r.tags ?? [])].map((s) => s.normalize('NFKC').toLowerCase());
      return terms.every((t) => hay.some((h) => h.includes(t)));
    })
    .sort((a, b) => b.openedAt - a.openedAt);
}
