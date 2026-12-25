// The applications out of the phone: dates for any calendar app, or the whole list as a table; and a table back in.
import { useState } from 'react';
import { useLanguage } from '../../../../src/i18n';
import { buildCalendar, countCalendarEntries } from '../../../../src/tracker/calendar';
import { buildCsv } from '../../../../src/tracker/csv';
import type { ApplicationRecord } from '../../../../src/tracker/schema';
import { SearchLog } from '../../../../src/ui/SearchLog';
import { TableImport } from '../../../../src/ui/TableImport';
import { Icon } from '../Icon';
import { useMT } from '../i18n';
import { printResumeOffline } from '../native/printBridge';
import type { SaveDocument } from '../settings/ExportSheet';
import type { AppState } from '../store/appStateStore';
import { Sheet, type ToastMessage } from '../ui';
import { localDate } from './model/dates';
import { importRows, recordKey } from './model/records';

export interface ListExportSheetProps {
  open: boolean;
  onClose: () => void;
  appState: AppState;
  /** The applicant's name, for the job search record. */
  name?: string;
  updateAppState: (change: (s: AppState) => AppState) => Promise<boolean>;
  saveDocument?: SaveDocument;
  showToast: (toast: Omit<ToastMessage, 'id'>) => void;
  now: () => number;
  timeZone: string;
}

const newId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `r-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`);

export function ListExportSheet({ open, onClose, appState, name = '', updateAppState, saveDocument, showToast, now, timeZone }: ListExportSheetProps) {
  const t = useMT();
  const language = useLanguage();
  const [busy, setBusy] = useState(false);
  const [tabling, setTabling] = useState(false);
  const today = localDate(now(), timeZone);
  const dates = countCalendarEntries(appState.applications, today);

  const save = async (name: string, mimeType: string, text: string, done: string) => {
    if (!saveDocument) return;
    setBusy(true);
    try {
      if ((await saveDocument({ name, mimeType, bytes: new TextEncoder().encode(text) })) !== 'saved') return;
      onClose();
      showToast({ text: done });
    } catch {
      showToast({ text: t('m.list.saveFailed') });
    } finally {
      setBusy(false);
    }
  };

  const takeTable = async (rows: ApplicationRecord[]) => {
    let counts = { added: 0, updated: 0 };
    const ok = await updateAppState((s) => {
      const next = importRows(s, rows);
      counts = { added: next.added, updated: next.updated };
      return next.state;
    });
    if (!ok) return showToast({ text: t('m.saveStateFailed') });
    setTabling(false);
    onClose();
    showToast({ text: t('tracker.csv.done', counts) });
  };

  return (
    <Sheet open={open} title={t('m.list.title')} onClose={onClose}>
      <div className="m-sheet-stack">
        <button
          type="button"
          className="m-button m-button--primary m-button--wide"
          disabled={busy || !saveDocument || dates === 0}
          onClick={() => void save(`applications-${today}.ics`, 'text/calendar', buildCalendar(appState.applications, { language, now: now(), from: today }), t('tracker.calendar.done', { n: dates }))}
        >
          <Icon name="calendar-event" />
          <span>{t('tracker.calendar.export')}</span>
        </button>
        <p className="m-help">{dates === 0 ? t('tracker.calendar.none') : t('m.list.calendarHint', { n: dates })}</p>
        <button
          type="button"
          className="m-button m-button--wide"
          disabled={busy || !saveDocument || appState.applications.length === 0}
          onClick={() => void save(`applications-${today}.csv`, 'text/csv', buildCsv(appState.applications, language), t('m.export.done'))}
        >
          <Icon name="download" />
          <span>{t('tracker.csv.export')}</span>
        </button>
        <button type="button" className="m-button m-button--wide" disabled={busy} aria-expanded={tabling} onClick={() => setTabling((v) => !v)}>
          <Icon name="upload" />
          <span>{t('tracker.csv.import')}</span>
        </button>
        {tabling ? (
          <TableImport
            has={(url) => appState.applications.some((r) => recordKey(r.url) === recordKey(url))}
            newId={newId}
            classes={{ box: 'm-sheet-stack', button: 'm-button m-button--wide', primary: 'm-button m-button--primary m-button--wide', input: 'm-input', area: 'm-textarea', note: 'm-help', list: 'm-help', row: 'm-sheet-stack' }}
            onTake={(rows) => void takeTable(rows)}
            onClose={() => setTabling(false)}
          />
        ) : null}
        <SearchLog
          records={appState.applications}
          name={name}
          today={today}
          classes={{ box: 'm-sheet-stack', field: 'm-field', label: 'm-label', input: 'm-input', button: 'm-button m-button--wide', note: 'm-help', row: 'm-sheet-stack', pair: 'm-sheet-stack' }}
          onPrint={(html, file) =>
            void printResumeOffline(html, file).then(
              (ok) => (ok ? undefined : showToast({ text: t('m.tpl.printUnsupported') })),
              () => showToast({ text: t('m.export.failed') }),
            )
          }
          onSave={saveDocument ? (html, file) => void save(`${file}.html`, 'text/html', html, t('m.export.done')) : undefined}
        />
      </div>
    </Sheet>
  );
}
