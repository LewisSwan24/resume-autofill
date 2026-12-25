// Earlier versions of the resumes, kept on this device only: what a resume held before a round of edits, and resumes
// that were deleted. With the vault on they are encrypted under its key, like the profile itself.
import { browser } from 'wxt/browser';
import type { Profile } from '../schema';
import { decryptProfileWithVault, encryptProfileWithVault, getVaultMeta, isEncryptedVaultBlob } from './vault';
import { parseVersions, versionsAfter, type ResumeVersion } from './versions';

export { versionsAfter, type ResumeVersion };

export const HISTORY_STORAGE_KEY = 'resumeHistory';

/** The versions, newest first. Throws VaultLockedError while the vault is locked. */
export async function loadHistory(options: { rawDek?: Uint8Array<ArrayBuffer> } = {}): Promise<ResumeVersion[]> {
  const raw: unknown = (await browser.storage.local.get(HISTORY_STORAGE_KEY))[HISTORY_STORAGE_KEY];
  if (!isEncryptedVaultBlob(raw)) return parseVersions(raw);
  return parseVersions(await decryptProfileWithVault(raw, { touchSession: false, ...(options.rawDek ? { rawDekOverride: options.rawDek } : {}) }));
}

async function store(versions: readonly ResumeVersion[], rawDek?: Uint8Array<ArrayBuffer>): Promise<void> {
  const sealed = rawDek !== undefined || (await getVaultMeta()) !== null;
  await browser.storage.local.set({ [HISTORY_STORAGE_KEY]: sealed ? await encryptProfileWithVault(JSON.stringify(versions), rawDek) : versions });
}

/** Called with every save, after it. History is a help, so a failure here never fails the save. */
export async function rememberVersions(previous: Profile, next: Profile, rawDek?: Uint8Array<ArrayBuffer>): Promise<void> {
  try {
    const versions = await loadHistory();
    const after = versionsAfter(versions, previous, next, Date.now());
    if (after !== versions) await store(after, rawDek);
  } catch {
    /* the profile itself is saved */
  }
}

/** The vault was just turned on or off: the versions follow, so no plain copy stays behind a passphrase. */
export async function resealHistory(versions: readonly ResumeVersion[], rawDek?: Uint8Array<ArrayBuffer>): Promise<void> {
  if (versions.length === 0) await clearHistory();
  else if (rawDek) await store(versions, rawDek);
  else await browser.storage.local.set({ [HISTORY_STORAGE_KEY]: versions });
}

export async function clearHistory(): Promise<void> {
  await browser.storage.local.remove(HISTORY_STORAGE_KEY);
}

export async function forgetVersion(id: string): Promise<void> {
  await store((await loadHistory()).filter((v) => v.id !== id));
}
