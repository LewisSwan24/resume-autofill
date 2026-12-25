// When to say that a backup file is due: there is something worth losing, it changed since the last file, and that was a
// while ago. Nothing is counted but the days. Pure.
import type { Profile } from '../schema';

export interface BackupState {
  /** The last file the applicant saved from here; null: never. */
  savedAt: number | null;
  /** 以后再说: quiet until this moment. */
  quietUntil: number;
}

export const NO_BACKUP: BackupState = { savedAt: null, quietUntil: 0 };

const DAY = 86_400_000;
/** Changes older than this without a file are worth a word. */
export const BACKUP_AFTER_DAYS = 14;
export const BACKUP_QUIET_DAYS = 30;

export function readBackupState(raw: unknown): BackupState {
  const from = (typeof raw === 'object' && raw !== null ? raw : {}) as Partial<Record<keyof BackupState, unknown>>;
  const time = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);
  return { savedAt: time(from.savedAt), quietUntil: time(from.quietUntil) ?? 0 };
}

const written = (p: Profile): boolean => p.resumes.some((r) => r.education.length + r.work.length + r.projects.length > 0);

/**
 * Days since the last file, or since the first change without one; null when nothing need be said.
 * `recordsAt`: when an application was last changed, 0 without any.
 */
export function backupDue(profile: Profile, state: BackupState, recordsAt: number, now: number): number | null {
  if (!written(profile) || now < state.quietUntil) return null;
  const changed = Math.max(recordsAt, ...profile.resumes.map((r) => r.updatedAt), ...(profile.answerLibrary ?? []).map((a) => a.updatedAt));
  if (state.savedAt !== null) {
    const days = Math.floor((now - state.savedAt) / DAY);
    return changed > state.savedAt && days >= BACKUP_AFTER_DAYS ? days : null;
  }
  const oldest = Math.min(...profile.resumes.map((r) => r.updatedAt));
  const days = Math.floor((now - oldest) / DAY);
  return days >= BACKUP_AFTER_DAYS ? days : null;
}
