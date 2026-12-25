// On Home: a word when there is much to lose and no recent file of it. Quiet for a month once told to be.
import { useMemo } from 'react';
import { BACKUP_QUIET_DAYS, NO_BACKUP, backupDue } from '../../../../src/editor/backup';
import type { Profile } from '../../../../src/schema';
import { Icon } from '../Icon';
import { useMT } from '../i18n';
import type { AppState } from '../store/appStateStore';

export interface BackupCardProps {
  profile: Profile;
  appState: AppState;
  updateAppState: (change: (s: AppState) => AppState) => Promise<boolean>;
  onBackup: () => void;
  now: () => number;
}

export function BackupCard({ profile, appState, updateAppState, onBackup, now }: BackupCardProps) {
  const t = useMT();
  const state = appState.backup ?? NO_BACKUP;
  const days = useMemo(() => backupDue(profile, state, appState.applications.reduce((last, r) => Math.max(last, r.updatedAt), 0), now()), [profile, state, appState.applications, now]);
  if (days === null) return null;
  return (
    <section className="m-card m-card--padded m-sheet-stack">
      <p>{state.savedAt === null ? t('backup.never') : t('backup.old', { n: days })}</p>
      <div className="m-library__actions">
        <button type="button" className="m-button m-button--small m-button--primary" onClick={onBackup}>
          <Icon name="download" />
          <span>{t('backup.now')}</span>
        </button>
        <button
          type="button"
          className="m-button m-button--small"
          onClick={() => void updateAppState((s) => ({ ...s, backup: { savedAt: s.backup?.savedAt ?? null, quietUntil: now() + BACKUP_QUIET_DAYS * 86_400_000 } }))}
        >
          {t('backup.later')}
        </button>
      </div>
    </section>
  );
}
