// Where applications ended, why, and what the applicant wrote down to do differently. Shared by both apps.
import { useMemo } from 'react';
import { useT } from '../i18n';
import { endingStats } from '../tracker/ending';
import type { ApplicationRecord } from '../tracker/schema';

export function EndingStats({ records, classes }: { records: readonly ApplicationRecord[]; classes: { box?: string; title?: string; list?: string; note?: string } }) {
  const t = useT();
  const stats = useMemo(() => endingStats(records), [records]);
  if (stats.total === 0 && stats.reasons.length === 0 && stats.lessons.length === 0) return null;
  return (
    <div className={classes.box}>
      {stats.stages.length > 0 ? (
        <>
          <strong className={classes.title}>{t('ending.stats')}</strong>
          <ul className={classes.list}>
            {stats.stages.map((s) => (
              <li key={s.stage} className={classes.note}>
                {t('ending.stat', { what: t(`ending.stage.${s.stage}`), n: s.count })}
              </li>
            ))}
          </ul>
          {stats.most ? <p className={classes.note}>{t(`ending.advice.${stats.most}`)}</p> : null}
        </>
      ) : null}
      {stats.reasons.length > 0 ? (
        <>
          <strong className={classes.title}>{t('ending.reasons')}</strong>
          <ul className={classes.list}>
            {stats.reasons.slice(0, 5).map((r) => (
              <li key={r.reason} className={classes.note}>
                {t('ending.stat', { what: t(`ending.reason.${r.reason}`), n: r.count })}
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {stats.lessons.length > 0 ? (
        <>
          <strong className={classes.title}>{t('ending.lessons')}</strong>
          <ul className={classes.list}>
            {stats.lessons.slice(0, 6).map((l) => (
              <li key={l.id} className={classes.note}>
                {l.text} ({[l.company, l.position].filter(Boolean).join(' · ')})
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
}
