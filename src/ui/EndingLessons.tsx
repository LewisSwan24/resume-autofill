// What the applicant wrote down after other applications ended, in front of the next interview: the nearest job first.
// Shared by both apps.
import { useMemo } from 'react';
import { useT } from '../i18n';
import { lessonsFor } from '../tracker/ending';
import type { ApplicationRecord } from '../tracker/schema';

export function EndingLessons({ record, records, classes }: { record: ApplicationRecord; records: readonly ApplicationRecord[]; classes: { box?: string; title?: string; list?: string; note?: string } }) {
  const t = useT();
  const lessons = useMemo(() => lessonsFor(record, records), [record, records]);
  if (lessons.length === 0) return null;
  return (
    <div className={classes.box}>
      <strong className={classes.title}>{t('ending.before')}</strong>
      <ul className={classes.list}>
        {lessons.map((l) => (
          <li key={l.id}>
            {l.text} <span className={classes.note}>{[l.company, l.position].filter(Boolean).join(' · ')}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
