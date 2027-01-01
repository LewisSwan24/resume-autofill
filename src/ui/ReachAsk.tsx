// "There is a phone number in this answer": asked before an answer is kept, with the words that would go. Taking them out
// is what happens unless the person says otherwise. Shared by the extension and the phone app.
import { useState, type ReactNode } from 'react';
import type { TypedRow } from '../editor/typed';
import { useT } from '../i18n';
import type { FoundInRow } from '../tracker/sent';
import { cutReach } from '../tracker/reachInText';
import { canBeCommon } from '../library/commonAnswers';
import { keptWhere } from './keptWords';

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
export function useCutRows(c: { note?: string | undefined; check?: string | undefined; tick?: string | undefined; input?: string | undefined }): { view: (row: TypedRow) => TypedRow; note: (row: TypedRow) => ReactNode } {
  const t = useT();
  const [whole, setWhole] = useState<ReadonlySet<string>>(new Set());
  /** Said so for this row: for every employer that asks it in these words, not for this one alone. */
  const [everywhere, setEverywhere] = useState<ReadonlySet<string>>(new Set());
  const flip = (was: ReadonlySet<string>, id: string, on: boolean) => {
    const next = new Set(was);
    if (on) next.add(id);
    else next.delete(id);
    return next;
  };
  const wide = (row: TypedRow): TypedRow => ((row.destination.to === 'site' || row.destination.to === 'common') && everywhere.has(row.id) ? { ...row, destination: { ...row.destination, to: 'common', auto: true } } : row);
  const cut = (row: TypedRow) => (row.changed || !('answer' in row.destination) || !row.destination.answer ? null : cutReach(row.destination.answer));
  /** Which of the things that could be done with a changed box, by its place among them. */
  const [picked, setPicked] = useState<Readonly<Record<string, number>>>({});
  const pick = (row: TypedRow): TypedRow => ({ ...row, destination: [row.destination, ...(row.others ?? [])][picked[row.id] ?? 0] ?? row.destination });
  return {
    view: (row) => {
      if (row.changed) return pick(row);
      const found = whole.has(row.id) ? null : cut(row);
      // Nothing but the number: the row is offered as it is, and without a tick.
      return wide(found?.text && found.gone.length > 0 && 'answer' in row.destination ? { ...row, destination: { ...row.destination, answer: found.text } } : row);
    },
    note: (row) => {
      if (row.changed) {
        if (!row.others?.length) return null;
        return (
          <select className={c.input} aria-label={t('taught.how', { label: row.label })} value={picked[row.id] ?? 0} onChange={(e) => setPicked({ ...picked, [row.id]: Number(e.target.value) })}>
            {[row.destination, ...row.others].map((d, i) => (
              <option key={i} value={i}>
                {keptWhere({ ...row, destination: d }, t)}
              </option>
            ))}
          </select>
        );
      }
      const found = cut(row);
      if (!found || found.gone.length === 0) {
        if ((row.destination.to !== 'site' && row.destination.to !== 'common') || !canBeCommon(row.destination.question)) return null;
        return (
          <label className={c.check}>
            <input type="checkbox" className={c.tick} checked={everywhere.has(row.id)} onChange={(e) => setEverywhere(flip(everywhere, row.id, e.target.checked))} /> <span>{t('typed.everywhere')}</span>
          </label>
        );
      }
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
              onChange={(e) => setWhole(flip(whole, row.id, e.target.checked))}
            />{' '}
            <span>{t('reach.wholeTick')}</span>
          </label>
        </div>
      );
    },
  };
}
