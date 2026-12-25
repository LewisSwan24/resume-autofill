// The answers one employer was given, as they were kept from the page. Shared by the extension and the phone app.
import { useId, useState } from 'react';
import { useT } from '../i18n';
import type { SentCopy } from '../tracker/schema';
import { findSent, sentText } from '../tracker/sent';

interface Props {
  copy: SentCopy;
  classes: { box?: string; label?: string; input: string; button: string; note?: string; row?: string; text?: string };
  onSay: (text: string) => void;
  onForget: () => void;
}

const SEARCH_FROM = 12;

export function SentCopyView({ copy, classes, onSay, onForget }: Props) {
  const t = useT();
  const id = useId();
  const [query, setQuery] = useState('');
  const rows = findSent(copy.rows, query);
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
      {rows.length === 0 ? <p className={classes.note}>{t('sentCopy.none')}</p> : null}
      {rows.map((r, i) => (
        <div key={`${i}:${r.label}`}>
          <p className={classes.note}>{r.label}</p>
          <p className={classes.text} style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', margin: 0 }}>
            {r.value}
          </p>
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
        <button type="button" className={classes.button} onClick={onForget}>
          {t('sentCopy.forget')}
        </button>
      </div>
    </div>
  );
}
