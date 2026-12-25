// The kept versions of the resumes, live. Empty while the vault is locked.
import { useEffect, useState } from 'react';
import { browser } from 'wxt/browser';
import { HISTORY_STORAGE_KEY, loadHistory, type ResumeVersion } from '../../src/storage';

export function useHistory(enabled: boolean): readonly ResumeVersion[] {
  const [versions, setVersions] = useState<readonly ResumeVersion[]>([]);
  useEffect(() => {
    if (!enabled) return setVersions([]);
    let gone = false;
    const load = () => void loadHistory().then((v) => !gone && setVersions(v), () => !gone && setVersions([]));
    load();
    const onChanged = (changes: Record<string, unknown>, area: string) => {
      if (area === 'local' && HISTORY_STORAGE_KEY in changes) load();
    };
    browser.storage.onChanged.addListener(onChanged);
    return () => {
      gone = true;
      browser.storage.onChanged.removeListener(onChanged);
    };
  }, [enabled]);
  return versions;
}
