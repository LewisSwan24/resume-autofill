// Earlier versions of the resumes on the phone: one more encrypted file beside the attachments, under a name of its own.
// Never exported and never synced. In the browser preview it is a localStorage entry.
import { parseVersions, versionsAfter, type ResumeVersion } from '../../../../src/storage/versions';
import { fromBase64, toBase64, type FileStore, type FileVaultPlugin } from './fileStore';
import { FORM_DRAFT_IDS } from './formDraftStore';
import type { ProfileStore } from './profileStore';

export interface HistoryStore {
  /** Newest first; empty when there is none or it cannot be read. */
  load(): Promise<ResumeVersion[]>;
  save(versions: readonly ResumeVersion[]): Promise<void>;
  clear(): Promise<void>;
  /** Told after each change. */
  subscribe(listener: () => void): () => void;
}

const HISTORY_FILE_ID = 'resume-history';
const HISTORY_KEY = 'raf.resumeHistory';
const OWN_FILES: ReadonlySet<string> = new Set([HISTORY_FILE_ID, ...FORM_DRAFT_IDS]);

function historyOver(read: () => Promise<string | null>, write: (text: string) => Promise<void>, clear: () => Promise<void>): HistoryStore {
  const listeners = new Set<() => void>();
  const tell = () => listeners.forEach((l) => l());
  return {
    async load() {
      try {
        const text = await read();
        return text ? parseVersions(JSON.parse(text)) : [];
      } catch {
        return [];
      }
    },
    async save(versions) {
      await write(JSON.stringify(versions));
      tell();
    },
    async clear() {
      await clear();
      tell();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export const createVaultHistoryStore = (vault: FileVaultPlugin): HistoryStore =>
  historyOver(
    async () => {
      const { data } = await vault.readFile({ id: HISTORY_FILE_ID });
      return data === null ? null : new TextDecoder().decode(fromBase64(data));
    },
    (text) => vault.writeFile({ id: HISTORY_FILE_ID, meta: '{}', data: toBase64(new TextEncoder().encode(text)) }),
    () => vault.deleteFile({ id: HISTORY_FILE_ID }),
  );

export const createLocalStorageHistoryStore = (storage: Storage): HistoryStore =>
  historyOver(
    async () => storage.getItem(HISTORY_KEY),
    async (text) => storage.setItem(HISTORY_KEY, text),
    async () => storage.removeItem(HISTORY_KEY),
  );

/** The attachments without the history file and the form half filled in: a sweep, a sync or an import must not see them. */
export const withoutHistoryFile = (files: FileStore): FileStore => ({ ...files, list: async () => (await files.list()).filter((id) => !OWN_FILES.has(id)) });

/** Every save first puts aside what it replaces. History is a help: a failure here never fails the save. */
export function withHistory(store: ProfileStore, history: HistoryStore): ProfileStore {
  let queue: Promise<unknown> = Promise.resolve();
  return {
    ...store,
    save(profile) {
      const run = queue.then(async () => {
        const before = await store.load().catch(() => null);
        const saved = await store.save(profile);
        if (before) {
          try {
            const versions = await history.load();
            const after = versionsAfter(versions, before, saved, Date.now());
            if (after !== versions) await history.save(after);
          } catch {
            /* the profile itself is saved */
          }
        }
        return saved;
      });
      queue = run.catch(() => undefined);
      return run;
    },
  };
}
