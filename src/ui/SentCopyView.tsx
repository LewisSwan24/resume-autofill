// The answers one employer was given, as they were kept from the page. Shared by the extension and the phone app.
import { useId, useState } from 'react';
import { useLanguage, useT } from '../i18n';
import { jobName, unlikeOthers, type Sent } from '../tracker/batch';
import type { SentCopy } from '../tracker/schema';
import { findSent, reachRows, sentText } from '../tracker/sent';

interface Props {
  copy: SentCopy;
  /** Copies kept of other applications to the same company, within days of this one. */
  others?: readonly Sent[];
  classes: { box?: string; label?: string; input: string; button: string; note?: string; row?: string; text?: string; check?: string; tick?: string };
  onSay: (text: string) => void;
  onForget: () => void;
  /** Takes the phone numbers and addresses out. */
  onClear?: () => void;
}

const SEARCH_FROM = 12;

export function SentCopyView({ copy, others = [], classes, onSay, onForget, onClear }: Props) {
  const t = useT();
  const id = useId();
  const [query, setQuery] = useState('');
  const language = useLanguage();
  const [only, setOnly] = useState(false);
  const unlike = only && others.length > 0 ? unlikeOthers(copy, others) : null;
  const rows = findSent(unlike ? unlike.rows : copy.rows, query);
  const beside = new Map(unlike?.rows.map((r) => [r.label, r.others]));
  const day = new Date(copy.updatedAt).toLocaleDateString();
  return (
    <div className={classes.box}>
      <p className={classes.note}>{t('sentCopy.kept', { n: copy.rows.length, day })}</p>
      {copy.rows.length >= SEARCH_FROM ? (
        <>
          <label className={classes.label} htmlFor={id}>
            {t('sentCopy.find')}
          </label>
          <input id={id} type="search" className={classes.input} value={query} onChange={(e) => setQuery(e.target.value)} />
        </>
      ) : null}
      {others.length > 0 ? (
        <label className={classes.check}>
          <input type="checkbox" className={classes.tick} checked={only} onChange={(e) => setOnly(e.target.checked)} />{' '}
          <span>{t('batch.only', { jobs: [...new Set(others.map(jobName))].slice(0, 3).join(language === 'zh' ? '、' : ', ') })}</span>
        </label>
      ) : null}
      {unlike ? (
        <p className={classes.note} role="status">
          {t(unlike.rows.length > 0 ? 'batch.hidden' : 'batch.none', { n: unlike.same })}
        </p>
      ) : null}
      {unlike && unlike.repeated > 0 ? <p className={classes.note}>{t('sentDiff.repeated', { n: unlike.repeated })}</p> : null}
      {rows.length === 0 && !(unlike && unlike.rows.length === 0) ? <p className={classes.note}>{t('sentCopy.none')}</p> : null}
      {rows.map((r, i) => (
        <div key={`${i}:${r.label}`}>
          <p className={classes.note}>{r.label}</p>
          <p className={classes.text} style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', margin: 0 }}>
            {r.value}
          </p>
          {(beside.get(r.label) ?? []).map((o, k) => (
            <p key={k} className={classes.note} style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
              {o.value === null ? t('batch.notAsked', { job: o.job }) : t('batch.there', { job: o.job, value: o.value })}
            </p>
          ))}
        </div>
      ))}
      <div className={classes.row}>
        <button
          type="button"
          className={classes.button}
          disabled={rows.length === 0}
          onClick={() =>
            void navigator.clipboard.writeText(sentText(rows)).then(
              () => onSay(t('library.copied')),
              () => onSay(t('library.copyFailed')),
            )
          }
        >
          {t('sentCopy.copy')}
        </button>
        {onClear && reachRows(copy).length > 0 ? (
          <button type="button" className={classes.button} onClick={onClear}>
            {t('keptPhones.clear')}
          </button>
        ) : null}
        <button type="button" className={classes.button} onClick={onForget}>
          {t('sentCopy.forget')}
        </button>
      </div>
    </div>
  );
}
