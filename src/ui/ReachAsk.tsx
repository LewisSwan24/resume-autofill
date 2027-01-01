// "There is a phone number in this answer": asked before an answer is kept, with the words that would go. Taking them out
// is what happens unless the person says otherwise. Shared by the extension and the phone app.
import { useState, type ReactNode } from 'react';
import type { TypedRow } from '../editor/typed';
import { useT } from '../i18n';
import type { FoundInRow } from '../tracker/sent';
import { cutReach } from '../tracker/reachInText';

const short = (text: string): string => (text.length > 90 ? `${text.slice(0, 90)}…` : text);

interface AskProps {
  found: readonly FoundInRow[];
  busy: boolean;
  /** True to take them out first. */
  onChoose: (cut: boolean) => void;
  classes: { box?: string | undefined; note?: string | undefined; row?: string | undefined; button: string; primary?: string | undefined };
}

export function ReachAsk({ found, busy, onChoose, classes: c }: AskProps) {
  const t = useT();
  return (
    <div className={c.box} role="group" aria-label={t('reach.ask')}>
      <p className={c.note} role="status">
        {t('reach.ask')}
      </p>
      {found.map((f) => (
        <p key={f.label} className={c.note} style={{ overflowWrap: 'anywhere' }}>
          {t('reach.where', { label: short(f.label), said: f.gone.map(short).join(' … ') })}
        </p>
      ))}
      <div className={c.row}>
        <button type="button" className={c.primary ?? c.button} disabled={busy} onClick={() => onChoose(true)}>
          {t('reach.cut')}
        </button>
        <button type="button" className={c.button} disabled={busy} onClick={() => onChoose(false)}>
          {t('reach.whole')}
        </button>
      </div>
    </div>
  );
}

/** For answers offered to be kept for other forms: each as it will be kept, and a tick to keep it word for word. */
export function useCutRows(c: { note?: string | undefined; check?: string | undefined; tick?: string | undefined }): { view: (row: TypedRow) => TypedRow; note: (row: TypedRow) => ReactNode } {
  const t = useT();
  const [whole, setWhole] = useState<ReadonlySet<string>>(new Set());
  const cut = (row: TypedRow) => (row.destination.to === 'resume' ? null : cutReach(row.destination.answer));
  return {
    view: (row) => {
      const found = whole.has(row.id) ? null : cut(row);
      // Nothing but the number: the row is offered as it is, and without a tick.
      return found?.text && found.gone.length > 0 && row.destination.to !== 'resume' ? { ...row, destination: { ...row.destination, answer: found.text } } : row;
    },
    note: (row) => {
      const found = cut(row);
      if (!found || found.gone.length === 0) return null;
      if (!found.text) return <p className={c.note}>{t('reach.only')}</p>;
      return (
        <div>
          <p className={c.note} style={{ overflowWrap: 'anywhere', margin: 0 }}>
            {t('reach.left', { said: found.gone.map(short).join(' … ') })}
          </p>
          <label className={c.check}>
            <input
              type="checkbox"
              className={c.tick}
              checked={whole.has(row.id)}
              onChange={(e) => {
                const next = new Set(whole);
                if (e.target.checked) next.add(row.id);
                else next.delete(row.id);
                setWhole(next);
              }}
            />{' '}
            <span>{t('reach.wholeTick')}</span>
          </label>
        </div>
      );
    },
  };
}
