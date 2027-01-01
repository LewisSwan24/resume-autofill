// "Is this what I told them last time?": the answers on this page beside the copy kept from an earlier application to the
// same company. Read when asked; a box is changed only when the person says so, and can be changed back. Shared by the side
// panel and the phone.
import { useState } from 'react';
import type { FieldReport } from '../engine/types';
import { useLanguage, useT } from '../i18n';
import { batchOf } from '../tracker/batch';
import { compareSent, lastSent, type SentComparison, type SentDifference } from '../tracker/compare';
import { recordOfPage } from '../tracker/related';
import type { ApplicationRecord } from '../tracker/schema';
import { rowsToKeep } from '../tracker/sent';
import { SameBatch } from './SameBatch';

interface Props {
  fields: readonly FieldReport[];
  url: string;
  /** As the page names it; the page's own record knows better. */
  company: string;
  /** The job, where the page names it; its own record knows better. */
  position?: string | undefined;
  /** What the applicant has worked as. */
  titles?: readonly string[];
  records: readonly ApplicationRecord[];
  /** `blank`: the empty boxes too. */
  read: (fields: readonly { frameId: number; fieldId: string }[], blank?: boolean) => Promise<{ frameId: number; fieldId: string; value: string }[] | null>;
  /** True when the box took it. */
  fill: (field: FieldReport, text: string) => Promise<boolean>;
  show?: (field: FieldReport) => void;
  classes: { box: string; note: string; row: string; button: string; list: string; link: string };
  onSay: (text: string) => void;
}

export function CompareSent({ fields, url, company, position = '', titles = [], records, read, fill, show, classes: c, onSay }: Props) {
  const t = useT();
  const language = useLanguage();
  const [found, setFound] = useState<SentComparison | null>(null);
  const [changed, setChanged] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const own = recordOfPage(records, url);
  // Several jobs there within days have a view of their own.
  const batch = batchOf(records, own?.company || company, Date.now(), own?.id);
  const last = lastSent(records, own?.company || company, own?.id);
  const asked = rowsToKeep(fields, true);
  if (!last || asked.length === 0) return null;
  if (batch.length > 0)
    return (
      <SameBatch
        fields={fields}
        batch={batch}
        company={own?.company || company}
        position={own?.position || position}
        titles={titles}
        read={(which) => read(which, true)}
        fill={fill}
        show={show}
        classes={c}
        onSay={onSay}
      />
    );
  const about = { name: [last.company, last.position].filter(Boolean).join(' · '), day: new Date(last.sent.updatedAt).toLocaleDateString(language === 'zh' ? 'zh-CN' : 'en-AU') };

  const look = async () => {
    setBusy(true);
    const values = await read(asked.map((f) => ({ frameId: f.frameId ?? 0, fieldId: f.fieldId }))).catch(() => null);
    setBusy(false);
    if (!values) return onSay(t('typed.failed'));
    setFound(compareSent(fields, values, last.sent));
    setChanged(new Set());
  };
  const swap = async (d: SentDifference) => {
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

  return (
    <section className={c.box} aria-label={t('sentDiff.title')}>
      <p className={c.note}>{t('sentDiff.ask', about)}</p>
      {found ? (
        <div role="status">
          <p className={c.note}>
            {found.compared === 0
              ? t('sentDiff.nothing')
              : found.differences.length === 0
                ? t('sentDiff.same', { n: found.compared })
                : t('sentDiff.found', { n: found.compared, m: found.differences.length })}
          </p>
          {found.longer > 0 ? <p className={c.note}>{t('sentDiff.longer', { n: found.longer })}</p> : null}
          {found.repeated > 0 ? <p className={c.note}>{t('sentDiff.repeated', { n: found.repeated })}</p> : null}
        </div>
      ) : null}
      {found && found.differences.length > 0 ? (
        <ul className={c.list}>
          {found.differences.map((d) => (
            <li key={d.id}>
              <strong>{d.label}</strong>
              <div style={{ overflowWrap: 'anywhere' }}>{t('sentDiff.now', { value: changed.has(d.id) ? d.before : d.now })}</div>
              <div style={{ overflowWrap: 'anywhere' }}>{t('sentDiff.before', { value: d.before })}</div>
              <div className={c.row}>
                <button type="button" className={c.button} disabled={busy} aria-label={`${t(changed.has(d.id) ? 'sentDiff.back' : 'sentDiff.use')} ${d.label}`} onClick={() => void swap(d)}>
                  {t(changed.has(d.id) ? 'sentDiff.back' : 'sentDiff.use')}
                </button>
                {show ? (
                  <button type="button" className={c.link} aria-label={`${t('askOnce.show')} ${d.label}`} onClick={() => show(d.field)}>
                    {t('askOnce.show')}
                  </button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      ) : null}
      <div className={c.row}>
        <button type="button" className={c.button} disabled={busy} onClick={() => void look()}>
          {t(found ? 'sentDiff.again' : 'sentDiff.look')}
        </button>
      </div>
    </section>
  );
}
