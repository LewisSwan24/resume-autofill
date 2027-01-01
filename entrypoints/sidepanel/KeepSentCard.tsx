// Before the applicant sends a form: keep what stands in it with the application, to read again before an interview.
// The page is read only when they press, and the copy is as private as the rest of the record.
import { useState } from 'react';
import type { FieldReport } from '../../src/engine/types';
import { useT } from '../../src/i18n';
import { sendToBackground } from '../../src/messaging';
import { addSent, recordOfPage, rowsToKeep, sentRows, updateApplication, type ApplicationRecord } from '../../src/tracker';

interface Props {
  tabId: number;
  url: string;
  fields: readonly FieldReport[];
  records: readonly ApplicationRecord[];
  onToast: (text: string) => void;
}

/** A step of a form often has an address of its own. */
const RECENT_MS = 4 * 3_600_000;

export function recordFor(url: string, records: readonly ApplicationRecord[]): ApplicationRecord | undefined {
  const own = recordOfPage(records, url);
  if (own) return own;
  if (!URL.canParse(url)) return undefined;
  const { host } = new URL(url);
  return records.filter((r) => r.host === host && r.history.length > 0 && Date.now() - r.openedAt < RECENT_MS).sort((a, b) => b.openedAt - a.openedAt)[0];
}

export function KeepSentCard({ tabId, url, fields, records, onToast }: Props) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const record = recordFor(url, records);
  const asked = rowsToKeep(fields);
  if (!record || asked.length === 0) return null;

  const keep = async () => {
    setBusy(true);
    try {
      const values = await sendToBackground({ type: 'fields:read', tabId, fields: asked.map((f) => ({ frameId: f.frameId ?? 0, fieldId: f.fieldId })) });
      const rows = Array.isArray(values) ? sentRows(fields, values) : [];
      if (rows.length === 0) return onToast(t('sentCopy.nothing'));
      await updateApplication(record.id, { sent: addSent(record.sent, rows, Date.now()) });
      onToast(t('sentCopy.saved', { n: rows.length }));
    } catch {
      onToast(t('job.failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="raf-overview" aria-label={t('sentCopy.title')}>
      <p className="raf-help">{t(record.sent ? 'sentCopy.askMore' : 'sentCopy.ask')}</p>
      <div className="raf-job-actions">
        <button type="button" className="raf-btn raf-btn-small" disabled={busy} onClick={() => void keep()}>
          {t('sentCopy.keep')}
        </button>
      </div>
    </section>
  );
}
