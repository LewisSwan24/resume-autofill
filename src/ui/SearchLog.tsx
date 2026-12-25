// A record of the job search between two days, to print or save. Shared by the extension and the phone app.
import { useId, useMemo, useState } from 'react';
import { translate, useLanguage, useT } from '../i18n';
import { shiftDate } from '../tracker/events';
import type { ApplicationRecord } from '../tracker/schema';
import { renderSearchLog, searchLogLines } from '../tracker/searchLog';

interface Props {
  records: readonly ApplicationRecord[];
  /** As it stands at the top of the page; may be empty. */
  name: string;
  today: string;
  classes: { box: string; field: string; label: string; input: string; button: string; note: string; row: string; pair: string };
  onPrint: (html: string, fileName: string) => void;
  onSave?: ((html: string, fileName: string) => void) | undefined;
}

export function SearchLog({ records, name, today, classes: c, onPrint, onSave }: Props) {
  const t = useT();
  const language = useLanguage();
  const id = useId();
  const [from, setFrom] = useState(() => shiftDate(today, -30));
  const [to, setTo] = useState(today);
  const [withName, setWithName] = useState(true);
  const say = useMemo(() => (key: Parameters<typeof translate>[1], params?: Parameters<typeof translate>[2]) => translate(language, key, params), [language]);
  const lines = useMemo(() => (from && to && from <= to ? searchLogLines(records, from, to, today, say) : []), [records, from, to, today, say]);
  const html = () => renderSearchLog(lines, { name: withName ? name : '', from, to, language, t: say });
  const file = `job-search-${from}-${to}`;
  return (
    <details>
      <summary>{t('log.title')}</summary>
      <div className={c.box}>
        <p className={c.note}>{t('log.lead')}</p>
        <div className={c.pair}>
          <div className={c.field}>
            <label className={c.label} htmlFor={`${id}-from`}>
              {t('log.from')}
            </label>
            <input id={`${id}-from`} type="date" className={c.input} value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div className={c.field}>
            <label className={c.label} htmlFor={`${id}-to`}>
              {t('log.to')}
            </label>
            <input id={`${id}-to`} type="date" className={c.input} value={to} max={today} onChange={(e) => setTo(e.target.value)} />
          </div>
        </div>
        {name ? (
          <label>
            <input type="checkbox" checked={withName} onChange={(e) => setWithName(e.target.checked)} /> {t('log.withName', { name })}
          </label>
        ) : null}
        <p className={c.note} role="status">
          {lines.length === 0 ? t('log.none') : t('log.count', { n: lines.length })}
        </p>
        <div className={c.row}>
          <button type="button" className={c.button} disabled={lines.length === 0} onClick={() => onPrint(html(), file)}>
            {t('page.print')}
          </button>
          {onSave ? (
            <button type="button" className={c.button} disabled={lines.length === 0} onClick={() => onSave(html(), file)}>
              {t('page.save')}
            </button>
          ) : null}
        </div>
      </div>
    </details>
  );
}
