// "I have just sent three of these": of a form to a company applied to within days, only what is not as on the others.
// Read when asked; a box is changed only when the person says so. Shared by the side panel and the phone.
import { useState } from 'react';
import type { FieldReport } from '../engine/types';
import { useLanguage, useT } from '../i18n';
import { compareBatch, jobName, type BatchComparison, type BatchRow, type Sent } from '../tracker/batch';
import { rowsToKeep } from '../tracker/sent';

interface Props {
  fields: readonly FieldReport[];
  batch: readonly Sent[];
  company: string;
  /** This job, as the page or its record names it; empty when neither does. */
  position: string;
  /** What the applicant has worked as. */
  titles: readonly string[];
  /** The boxes as they are now, the empty ones too. */
  read: (fields: readonly { frameId: number; fieldId: string }[]) => Promise<{ frameId: number; fieldId: string; value: string }[] | null>;
  fill: (field: FieldReport, text: string) => Promise<boolean>;
  show?: ((field: FieldReport) => void) | undefined;
  classes: { box: string; note: string; row: string; button: string; list: string; link: string };
  onSay: (text: string) => void;
}

export function SameBatch({ fields, batch, company, position, titles, read, fill, show, classes: c, onSay }: Props) {
  const t = useT();
  const language = useLanguage();
  const [found, setFound] = useState<BatchComparison | null>(null);
  const [changed, setChanged] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const asked = rowsToKeep(fields, true);
  if (asked.length === 0) return null;
  const jobs = [...new Set(batch.map(jobName))];
  const names = jobs.slice(0, 3).join(language === 'zh' ? '、' : ', ') + (jobs.length > 3 ? '…' : '');

  const look = async () => {
    setBusy(true);
    const values = await read(asked.map((f) => ({ frameId: f.frameId ?? 0, fieldId: f.fieldId }))).catch(() => null);
    setBusy(false);
    if (!values) return onSay(t('typed.failed'));
    setFound(compareBatch(fields, values, batch, { position, titles }));
    setChanged(new Set());
  };
  const swap = async (d: BatchComparison['differs'][number]) => {
    setBusy(true);
    const back = changed.has(d.id);
    const ok = await fill(d.field, back ? d.now : d.before).catch(() => false);
    setBusy(false);
    if (!ok) return onSay(t('askOnce.refused'));
    const next = new Set(changed);
    if (back) next.delete(d.id);
    else next.add(d.id);
    setChanged(next);
  };
  const place = (r: BatchRow) =>
    show ? (
      <button type="button" className={c.link} aria-label={`${t('askOnce.show')} ${r.label}`} onClick={() => show(r.field)}>
        {t('askOnce.show')}
      </button>
    ) : null;
  const nothing = found && found.fresh.length + found.differs.length + found.carried.length === 0;

  return (
    <section className={c.box} aria-label={t('batch.title')}>
      <p className={c.note}>{t('batch.ask', { company, jobs: names })}</p>
      {found ? (
        <div role="status">
          <p className={c.note}>{t(nothing ? 'batch.none' : 'batch.same', { n: found.same })}</p>
          {found.longer > 0 ? <p className={c.note}>{t('batch.longer', { n: found.longer })}</p> : null}
          {found.repeated > 0 ? <p className={c.note}>{t('sentDiff.repeated', { n: found.repeated })}</p> : null}
        </div>
      ) : null}
      {found && found.carried.length > 0 ? (
        <>
          <strong>{t('batch.carried')}</strong>
          <ul className={c.list}>
            {found.carried.map((r) => (
              <li key={r.id}>
                <strong>{r.label}</strong>
                <div style={{ overflowWrap: 'anywhere' }}>{t('batch.names', { job: r.job })}</div>
                <div className={c.row}>{place(r)}</div>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {found && found.fresh.length > 0 ? (
        <>
          <strong>{t('batch.fresh', { n: found.fresh.length })}</strong>
          <ul className={c.list}>
            {found.fresh.map((r) => (
              <li key={r.id}>
                <strong>{r.label}</strong>
                <div style={{ overflowWrap: 'anywhere' }}>{r.now ? (r.now.length > 120 ? `${r.now.slice(0, 120)}…` : r.now) : t('batch.empty')}</div>
                <div className={c.row}>{place(r)}</div>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {found && found.differs.length > 0 ? (
        <>
          <strong>{t('batch.differs', { n: found.differs.length })}</strong>
          <ul className={c.list}>
            {found.differs.map((d) => (
              <li key={d.id}>
                <strong>{d.label}</strong>
                <div style={{ overflowWrap: 'anywhere' }}>{t('batch.here', { value: (changed.has(d.id) ? d.before : d.now) || t('batch.empty') })}</div>
                <div style={{ overflowWrap: 'anywhere' }}>{t('batch.there', { job: d.job, value: d.before })}</div>
                <div className={c.row}>
                  <button type="button" className={c.button} disabled={busy} aria-label={`${t(changed.has(d.id) ? 'sentDiff.back' : 'batch.use')} ${d.label}`} onClick={() => void swap(d)}>
                    {t(changed.has(d.id) ? 'sentDiff.back' : 'batch.use')}
                  </button>
                  {place(d)}
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <div className={c.row}>
        <button type="button" className={c.button} disabled={busy} onClick={() => void look()}>
          {t(found ? 'batch.again' : 'batch.look')}
        </button>
      </div>
    </section>
  );
}
