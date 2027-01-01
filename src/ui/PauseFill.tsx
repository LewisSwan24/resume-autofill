// "I have to stop here": keeps which page of the form this is and which questions are still open, for the person to come back
// to. Nothing is kept unless they press, and no answer ever is. Shared by the side panel and the phone.
import { useState } from 'react';
import type { FieldReport } from '../engine/types';
import { useT } from '../i18n';
import { pausedAt, rowsLeft } from '../tracker/paused';
import type { Paused } from '../tracker/schema';

interface Props {
  fields: readonly FieldReport[];
  url: string;
  /** Which page of the form this is, from 1. */
  page: number;
  read: (fields: readonly { frameId: number; fieldId: string }[]) => Promise<{ frameId: number; fieldId: string; value: string }[] | null>;
  /** False when it could not be saved. */
  onKeep: (paused: Paused) => Promise<boolean>;
  classes: { box: string; note: string; row: string; button: string };
  onSay: (text: string) => void;
}

export function PauseFill({ fields, url, page, read, onKeep, classes: c, onSay }: Props) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [kept, setKept] = useState<Paused | null>(null);
  const rows = rowsLeft(fields);
  if (rows.length === 0) return null;
  const keep = async () => {
    setBusy(true);
    const values = await read(rows.map((f) => ({ frameId: f.frameId ?? 0, fieldId: f.fieldId }))).catch(() => null);
    const paused = values ? pausedAt({ url, fields, values, page, now: Date.now() }) : null;
    const ok = paused !== null && (await onKeep(paused).catch(() => false));
    setBusy(false);
    if (ok) setKept(paused);
    else onSay(t(values ? 'job.failed' : 'typed.failed'));
  };
  return (
    <section className={c.box} aria-label={t('paused.title')}>
      <p className={c.note} role="status">
        {kept ? t('paused.kept', { n: kept.open.length + kept.more }) : t('paused.ask')}
      </p>
      <div className={c.row}>
        <button type="button" className={c.button} disabled={busy} onClick={() => void keep()}>
          {t(kept ? 'paused.again' : 'paused.keep')}
        </button>
      </div>
    </section>
  );
}
