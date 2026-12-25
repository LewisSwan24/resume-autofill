// Under the report: keep what stands in the form with the application, to read again before an interview. The page is
// read only when the person presses.
import { useState } from 'react';
import type { TypedValue } from '../../../../src/editor/typed';
import type { FieldReport } from '../../../../src/engine/types';
import type { SentRow } from '../../../../src/tracker/schema';
import { rowsToKeep, sentRows } from '../../../../src/tracker/sent';
import { useMT } from '../i18n';

export interface KeepSentProps {
  fields: readonly FieldReport[];
  read: (fields: readonly { frameId: number; fieldId: string }[]) => Promise<TypedValue[] | null>;
  /** False when it could not be saved. */
  onKeep: (rows: readonly SentRow[]) => Promise<boolean>;
  onSay: (text: string) => void;
}

export function KeepSent({ fields, read, onKeep, onSay }: KeepSentProps) {
  const t = useMT();
  const [busy, setBusy] = useState(false);
  const asked = rowsToKeep(fields);
  if (asked.length === 0) return null;
  const keep = async () => {
    setBusy(true);
    const values = await read(asked.map((f) => ({ frameId: f.frameId ?? 0, fieldId: f.fieldId }))).catch(() => null);
    const rows = values ? sentRows(fields, values) : [];
    const saved = rows.length > 0 && (await onKeep(rows).catch(() => false));
    setBusy(false);
    onSay(rows.length === 0 ? t(values ? 'sentCopy.nothing' : 'typed.failed') : saved ? t('sentCopy.saved', { n: rows.length }) : t('m.saveStateFailed'));
  };
  return (
    <div className="m-br-cta">
      <button type="button" className="m-button m-button--wide" disabled={busy} onClick={() => void keep()}>
        {t('sentCopy.keep')}
      </button>
      <p className="m-help">{t('sentCopy.ask')}</p>
    </div>
  );
}
