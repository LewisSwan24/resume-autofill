// Before the applicant sends a form: keep what stands in it with the application, to read again before an interview.
// The page is read only when they press, and the copy is as private as the rest of the record.
import { useState } from 'react';
import type { FieldReport } from '../../src/engine/types';
import { useT } from '../../src/i18n';
import { sendToBackground } from '../../src/messaging';
import { addSent, isReachable, recordOfPage, rowsToKeep, sentRows, updateApplication, type ApplicationRecord } from '../../src/tracker';
import type { SentRow } from '../../src/tracker/schema';
import { cutRows, foundInRows } from '../../src/tracker/sent';
import { ReachAsk } from '../../src/ui/ReachAsk';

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
  const [withPhones, setWithPhones] = useState(false);
  const [held, setAsking] = useState<{ of: string; rows: SentRow[] } | null>(null);
  const record = recordFor(url, records);
  // Another application came up meanwhile: what was read is none of its answers.
  const asking = held && held.of === record?.id ? held.rows : null;
  const asked = rowsToKeep(fields, withPhones);
  const reachable = fields.some((f) => isReachable(f));
  if (!record || (asked.length === 0 && !reachable)) return null;

  const save = async (rows: readonly SentRow[], whole: boolean) => {
    await updateApplication(record.id, { sent: addSent(record.sent, rows, Date.now(), whole) });
    onToast(t('sentCopy.saved', { n: rows.length }));
  };
  const choose = async (cut: boolean) => {
    if (!asking) return;
    const rows = cut ? cutRows(asking) : asking;
    setBusy(true);
    try {
      if (rows.length === 0) onToast(t('sentCopy.nothing'));
      else await save(rows, !cut);
      setAsking(null);
    } catch {
      onToast(t('job.failed'));
    } finally {
      setBusy(false);
    }
  };
  const keep = async () => {
    setBusy(true);
    try {
      const values = await sendToBackground({ type: 'fields:read', tabId, fields: asked.map((f) => ({ frameId: f.frameId ?? 0, fieldId: f.fieldId })) });
      const rows = Array.isArray(values) ? sentRows(fields, values, withPhones) : [];
      if (rows.length === 0) return onToast(t('sentCopy.nothing'));
      if (!withPhones && foundInRows(rows).length > 0) return setAsking({ of: record.id, rows });
      await save(rows, withPhones);
    } catch {
      onToast(t('job.failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="raf-overview" aria-label={t('sentCopy.title')}>
      <p className="raf-help">{t(record.sent ? 'sentCopy.askMore' : 'sentCopy.ask')}</p>
      {reachable ? (
        <label className="raf-help">
          <input type="checkbox" checked={withPhones} onChange={(e) => setWithPhones(e.target.checked)} /> {t('sentCopy.withPhones')}
        </label>
      ) : null}
      {asking ? (
        <ReachAsk found={foundInRows(asking)} busy={busy} onChoose={(cut) => void choose(cut)} classes={{ note: 'raf-help', row: 'raf-job-actions', button: 'raf-btn raf-btn-small', primary: 'raf-btn raf-btn-primary raf-btn-small' }} />
      ) : (
      <div className="raf-job-actions">
        <button type="button" className="raf-btn raf-btn-small" disabled={busy} onClick={() => void keep()}>
          {t('sentCopy.keep')}
        </button>
      </div>
      )}
    </section>
  );
}
