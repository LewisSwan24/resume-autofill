// A word when there is much to lose and no recent file of it. Quiet for a month once told to be.
import { useEffect, useMemo, useState } from 'react';
import { browser } from 'wxt/browser';
import { BACKUP_QUIET_DAYS, backupDue, readBackupState, type BackupState } from '../../src/editor';
import { useT } from '../../src/i18n';
import type { Profile } from '../../src/schema';
import { BACKUP_STORAGE_KEY, changeBackupState, loadBackupState } from '../../src/storage';
import { loadApplications } from '../../src/tracker';
import { Button, Notice } from './ui/controls';

export function useBackupState(): BackupState | null {
  const [state, setState] = useState<BackupState | null>(null);
  useEffect(() => {
    void loadBackupState().then(setState, () => undefined);
    const onChanged = (changes: Record<string, { newValue?: unknown }>, area: string) => {
      const change = area === 'local' ? changes[BACKUP_STORAGE_KEY] : undefined;
      if (change) setState(readBackupState(change.newValue));
    };
    browser.storage.onChanged.addListener(onChanged);
    return () => browser.storage.onChanged.removeListener(onChanged);
  }, []);
  return state;
}

export function BackupNotice({ profile, onOpen }: { profile: Profile; onOpen: () => void }) {
  const t = useT();
  const state = useBackupState();
  const [recordsAt, setRecordsAt] = useState(0);
  useEffect(() => {
    void loadApplications().then(
      (records) => setRecordsAt(records.reduce((last, r) => Math.max(last, r.updatedAt), 0)),
      () => undefined,
    );
  }, []);
  const days = useMemo(() => (state ? backupDue(profile, state, recordsAt, Date.now()) : null), [profile, state, recordsAt]);
  if (days === null || !state) return null;
  return (
    <div className="raf-notices">
      <Notice
        tone="info"
        action={
          <>
            <Button onClick={onOpen}>{t('backup.now')}</Button>
            <Button onClick={() => void changeBackupState({ quietUntil: Date.now() + BACKUP_QUIET_DAYS * 86_400_000 })}>{t('backup.later')}</Button>
          </>
        }
      >
        {state.savedAt === null ? t('backup.never') : t('backup.old', { n: days })}
      </Notice>
    </div>
  );
}
