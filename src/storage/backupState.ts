// When the applicant last saved a backup file from this browser. Only a time, never what was in it.
import { browser } from 'wxt/browser';
import { readBackupState, type BackupState } from '../editor/backup';

export const BACKUP_STORAGE_KEY = 'backupState';

export async function loadBackupState(): Promise<BackupState> {
  return readBackupState((await browser.storage.local.get(BACKUP_STORAGE_KEY))[BACKUP_STORAGE_KEY]);
}

export async function changeBackupState(change: Partial<BackupState>): Promise<void> {
  await browser.storage.local.set({ [BACKUP_STORAGE_KEY]: { ...(await loadBackupState()), ...change } });
}

export const markBackedUp = (): Promise<void> => changeBackupState({ savedAt: Date.now(), quietUntil: 0 }).catch(() => undefined);
