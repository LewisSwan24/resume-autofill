// A message with several jobs in it, shared from a chat or pasted: looked over as a list, then added in one go.
import { TableImport } from '../../../../src/ui/TableImport';
import type { ApplicationRecord } from '../../../../src/tracker/schema';
import { useMT } from '../i18n';
import type { AppState } from '../store/appStateStore';
import { Sheet, type ToastMessage } from '../ui';
import { importRows, recordKey } from './model/records';

export interface JobListSheetProps {
  /** The message; null while there is none. */
  text: string | null;
  appState: AppState;
  updateAppState: (change: (s: AppState) => AppState) => Promise<boolean>;
  showToast: (toast: Omit<ToastMessage, 'id'>) => void;
  onClose: () => void;
}

const newId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `r-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`);

export function JobListSheet({ text, appState, updateAppState, showToast, onClose }: JobListSheetProps) {
  const t = useMT();
  const take = async (rows: ApplicationRecord[]) => {
    let counts = { added: 0, updated: 0 };
    const ok = await updateAppState((s) => {
      const next = importRows(s, rows);
      counts = { added: next.added, updated: next.updated };
      return next.state;
    });
    if (!ok) return showToast({ text: t('m.saveStateFailed') });
    onClose();
    showToast({ text: t('tracker.csv.done', counts) });
  };
  return (
    <Sheet open={text !== null} title={t('several.title')} onClose={onClose}>
      {text !== null ? (
        <TableImport
          key={text}
          start={text}
          has={(url) => appState.applications.some((r) => recordKey(r.url) === recordKey(url))}
          newId={newId}
          classes={{ box: 'm-sheet-stack', button: 'm-button m-button--wide', primary: 'm-button m-button--primary m-button--wide', input: 'm-input', area: 'm-textarea', note: 'm-help', list: 'm-help', row: 'm-sheet-stack' }}
          onTake={(rows) => void take(rows)}
          onClose={onClose}
        />
      ) : null}
    </Sheet>
  );
}
