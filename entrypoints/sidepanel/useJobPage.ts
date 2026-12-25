// What job the tab describes, read again when the tab loads or changes its address without loading.
import { useCallback, useEffect, useRef, useState } from 'react';
import { browser } from 'wxt/browser';
import type { FrameJobPage } from '../../src/answers/jobPage';
import { sendToBackground } from '../../src/messaging';
import { TRACKER_STORAGE_KEY, isHttpUrl, loadApplications, type ApplicationRecord } from '../../src/tracker';

/** A page that renders after it loads gets this long before it is read. */
const SETTLE_MS = 700;
/** A slow page that said nothing is read once more. */
const SECOND_LOOK_MS = 3_000;

export function useJobPage(tabId: number | null): { page: FrameJobPage | null; reread: () => void } {
  const [page, setPage] = useState<FrameJobPage | null>(null);
  const turn = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const read = useCallback(
    (delay: number, again: boolean) => {
      clearTimeout(timer.current);
      const mine = ++turn.current;
      if (tabId === null) return setPage(null);
      timer.current = setTimeout(() => {
        sendToBackground({ type: 'job:read', tabId }).then(
          (answer) => {
            if (mine !== turn.current) return;
            setPage(answer && isHttpUrl(answer.url) ? answer : null);
            if (again && !answer?.job) read(SECOND_LOOK_MS, false);
          },
          () => mine === turn.current && setPage(null),
        );
      }, delay);
    },
    [tabId],
  );

  useEffect(() => {
    setPage(null);
    read(0, true);
    if (tabId === null) return;
    const onUpdated = (id: number, change: { status?: string }) => {
      if (id === tabId && change.status === 'complete') read(SETTLE_MS, true);
    };
    const onHistory = (details: { tabId: number; frameId: number }) => {
      if (details.tabId === tabId && details.frameId === 0) read(SETTLE_MS, true);
    };
    browser.tabs.onUpdated.addListener(onUpdated);
    browser.webNavigation?.onHistoryStateUpdated?.addListener(onHistory);
    return () => {
      turn.current++;
      clearTimeout(timer.current);
      browser.tabs.onUpdated.removeListener(onUpdated);
      browser.webNavigation?.onHistoryStateUpdated?.removeListener(onHistory);
    };
  }, [tabId, read]);

  const reread = useCallback(() => read(0, false), [read]);
  return { page, reread };
}

/** The application list, live. */
export function useApplications(): readonly ApplicationRecord[] {
  const [records, setRecords] = useState<readonly ApplicationRecord[]>([]);
  useEffect(() => {
    let gone = false;
    const load = () => void loadApplications().then((list) => !gone && setRecords(list), () => undefined);
    load();
    const onChanged = (changes: Record<string, unknown>, area: string) => {
      if (area === 'local' && TRACKER_STORAGE_KEY in changes) load();
    };
    browser.storage.onChanged.addListener(onChanged);
    return () => {
      gone = true;
      browser.storage.onChanged.removeListener(onChanged);
    };
  }, []);
  return records;
}
