// Under the report: keep what stands in the form with the application, to read again before an interview. The page is
// read only when the person presses.
import { useState } from 'react';
import type { TypedValue } from '../../../../src/editor/typed';
import type { FieldReport } from '../../../../src/engine/types';
import type { SentRow } from '../../../../src/tracker/schema';
import { cutRows, foundInRows, isReachable, rowsToKeep, sentRows } from '../../../../src/tracker/sent';
import { ReachAsk } from '../../../../src/ui/ReachAsk';
import { useMT } from '../i18n';

export interface KeepSentProps {
  fields: readonly FieldReport[];
  read: (fields: readonly { frameId: number; fieldId: string }[]) => Promise<TypedValue[] | null>;
  /** False when it could not be saved. */
  onKeep: (rows: readonly SentRow[], withPhones: boolean) => Promise<boolean>;
  onSay: (text: string) => void;
}

export function KeepSent({ fields, read, onKeep, onSay }: KeepSentProps) {
  const t = useMT();
  const [busy, setBusy] = useState(false);
  const [withPhones, setWithPhones] = useState(false);
  const [asking, setAsking] = useState<SentRow[] | null>(null);
  const asked = rowsToKeep(fields, withPhones);
  const reachable = fields.some((f) => isReachable(f));
  if (asked.length === 0 && !reachable) return null;
  const save = async (rows: readonly SentRow[], whole: boolean): Promise<boolean> => {
    const saved = await onKeep(rows, whole).catch(() => false);
    onSay(saved ? t('sentCopy.saved', { n: rows.length }) : t('m.saveStateFailed'));
    return saved;
  };
  const keep = async () => {
    setBusy(true);
    const values = await read(asked.map((f) => ({ frameId: f.frameId ?? 0, fieldId: f.fieldId }))).catch(() => null);
    const rows = values ? sentRows(fields, values, withPhones) : [];
    if (!withPhones && foundInRows(rows).length > 0) setAsking(rows);
    else if (rows.length === 0) onSay(t(values ? 'sentCopy.nothing' : 'typed.failed'));
    else await save(rows, withPhones);
    setBusy(false);
  };
  const choose = async (cut: boolean) => {
    if (!asking) return;
    const rows = cut ? cutRows(asking) : asking;
    setBusy(true);
    if (rows.length === 0) onSay(t('sentCopy.nothing'));
    if (rows.length === 0 || (await save(rows, !cut))) setAsking(null);
    setBusy(false);
  };
  if (asking) {
    return <ReachAsk found={foundInRows(asking)} busy={busy} onChoose={(cut) => void choose(cut)} classes={{ box: 'm-br-cta', note: 'm-help', row: 'm-row-actions', button: 'm-button m-button--small', primary: 'm-button m-button--primary m-button--small' }} />;
  }
  return (
    <div className="m-br-cta">
      <button type="button" className="m-button m-button--wide" disabled={busy} onClick={() => void keep()}>
        {t('sentCopy.keep')}
      </button>
      <p className="m-help">{t('sentCopy.ask')}</p>
      {reachable ? (
        <label className="m-check">
          <input type="checkbox" checked={withPhones} onChange={(e) => setWithPhones(e.target.checked)} />
          <span>{t('sentCopy.withPhones')}</span>
        </label>
      ) : null}
    </div>
  );
}
