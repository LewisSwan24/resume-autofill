// Which way in led to interviews, from the applications that say where the job was found. Shared by both apps.
import { useMemo } from 'react';
import { useT } from '../i18n';
import type { ApplicationRecord } from '../tracker/schema';
import { bySource } from '../tracker/via';

export function SourceStats({ records, classes }: { records: readonly ApplicationRecord[]; classes: { box?: string; title?: string; list?: string; note?: string } }) {
  const t = useT();
  const rows = useMemo(() => bySource(records), [records]);
  if (rows.length === 0) return null;
  return (
    <div className={classes.box}>
      <strong className={classes.title}>{t('via.stats')}</strong>
      <ul className={classes.list}>
        {rows.slice(0, 8).map((r) => (
          <li key={r.source} className={classes.note}>
            {t('via.stat', { source: r.source, sent: r.sent, interviews: r.interviews, offers: r.offers })}
          </li>
        ))}
      </ul>
    </div>
  );
}
