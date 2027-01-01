// Where the extension keeps the form file half filled in: this computer's storage, sealed while the vault is on. Never in
// the profile, a backup or sync.
import { browser } from 'wxt/browser';
import { isTooOld, type FormKeeper, type KeptForm } from '../wordForm/kept';
import { VaultLockedError, decryptProfileWithVault, encryptProfileWithVault, getVaultMeta, isEncryptedVaultBlob } from './vault';

export const FORM_DRAFT_KEY = 'formDraft';
/** Apart from the answers, which are written at every pause in the typing. */
export const FORM_DRAFT_FILE_KEY = 'formDraftFile';

const toText = (bytes: Uint8Array): string => {
  let out = '';
  for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(out);
};
const toBytes = (text: string): Uint8Array => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

let queue: Promise<unknown> = Promise.resolve();
function exclusive<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task, task);
  queue = run.catch(() => undefined);
  return run;
}

const seal = async (value: unknown): Promise<unknown> => ((await getVaultMeta()) ? encryptProfileWithVault(JSON.stringify(value)) : value);
const unseal = async (value: unknown): Promise<unknown> => (isEncryptedVaultBlob(value) ? decryptProfileWithVault(value, { touchSession: false }) : value);

const remove = (): Promise<void> => browser.storage.local.remove([FORM_DRAFT_KEY, FORM_DRAFT_FILE_KEY]);
export const clearFormDraft = (): Promise<void> => exclusive(remove);

type Answers = Omit<KeptForm, 'bytes'>;
const isAnswers = (v: unknown): v is Answers => {
  const a = v as Partial<Answers> | null;
  return typeof a === 'object' && a !== null && typeof a.name === 'string' && typeof a.at === 'number' && Array.isArray(a.labels) && Array.isArray(a.typed) && a.typed.every((t) => Array.isArray(t) && typeof t[0] === 'string' && typeof t[1] === 'string');
};

/** Off the disk after a week, whether or not anybody opens the page it is shown on. */
export const forgetOldFormDraft = (): Promise<void> =>
  exclusive(async () => {
    const stored = (await browser.storage.local.get(FORM_DRAFT_KEY))[FORM_DRAFT_KEY] as { at?: unknown } | undefined;
    if (stored && (typeof stored.at !== 'number' || isTooOld(stored.at, Date.now()))) await remove();
  });

export const formDraftKeeper: FormKeeper = {
  async load() {
    await forgetOldFormDraft();
    const got = await browser.storage.local.get([FORM_DRAFT_KEY, FORM_DRAFT_FILE_KEY]);
    const stored = got[FORM_DRAFT_KEY] as { data?: unknown } | undefined;
    if (!stored) return null;
    try {
      const [answers, file] = [await unseal(stored.data), await unseal(got[FORM_DRAFT_FILE_KEY])];
      const data = (file as { data?: unknown } | undefined)?.data;
      return isAnswers(answers) && typeof data === 'string' ? { ...answers, resumeId: answers.resumeId ?? null, bytes: toBytes(data) } : null;
    } catch (error) {
      if (error instanceof VaultLockedError) return null;
      // Sealed with a key that is gone: nobody can read it any more.
      await clearFormDraft();
      return null;
    }
  },
  save: ({ bytes, ...answers }, sameFile) =>
    exclusive(async () => {
      try {
        const file = sameFile ? {} : { [FORM_DRAFT_FILE_KEY]: await seal({ data: toText(bytes) }) };
        await browser.storage.local.set({ ...file, [FORM_DRAFT_KEY]: { at: answers.at, data: await seal(answers) } });
        return true;
      } catch {
        return false;
      }
    }),
  clear: clearFormDraft,
};
