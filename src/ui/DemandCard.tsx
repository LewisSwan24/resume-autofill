// What the jobs on the list ask for most, against the resume. Worked out when it is opened, since every job text is read.
// Shared by the extension and the phone app.
import { useMemo, useState } from 'react';
import { useT } from '../i18n';
import type { Resume } from '../schema';
import { DEMAND_JOBS_MIN, demandOf } from '../tailor/demand';
import type { ApplicationRecord } from '../tracker/schema';

interface Props {
  records: readonly ApplicationRecord[];
  /** The one in use, with what it inherits. */
  resume: Resume;
  classes: { box?: string; title?: string; note?: string; list?: string; button: string };
  onOpen: (id: string) => void;
}

function Body({ records, resume, classes, onOpen }: Props) {
  const t = useT();
  const demand = useMemo(() => demandOf(records, resume), [records, resume]);
  const missing = demand.wanted.filter((w) => !w.has).slice(0, 12);
  const has = demand.wanted.filter((w) => w.has).slice(0, 12);
  const nameOf = (id: string) => {
    const r = records.find((x) => x.id === id);
    return r ? [r.company || r.host, r.position].filter(Boolean).join(' · ') : '';
  };
  const words = (list: typeof missing) => (
    <ul className={classes.list}>
      {list.map((w) => (
        <li key={w.name}>
          {w.name} <span className={classes.note}>{t('demand.jobs', { n: w.jobs })}</span>
        </li>
      ))}
    </ul>
  );
  if (demand.wanted.length === 0) return <p className={classes.note}>{t('demand.none')}</p>;
  return (
    <>
      <p className={classes.note}>{t('demand.lead', { n: demand.jobs, resume: resume.title || '—' })}</p>
      {missing.length > 0 ? (
        <>
          <p className={classes.title}>{t('demand.missing')}</p>
          {words(missing)}
          <p className={classes.note}>{t('job.onlyTrue')}</p>
        </>
      ) : null}
      {has.length > 0 ? (
        <>
          <p className={classes.title}>{t('demand.has')}</p>
          {words(has)}
        </>
      ) : null}
      {demand.open.length > 0 ? (
        <>
          <p className={classes.title}>{t('demand.open')}</p>
          <ul className={classes.list}>
            {demand.open.map((c) => (
              <li key={c.id}>
                <button type="button" className={classes.button} onClick={() => onOpen(c.id)}>
                  {nameOf(c.id)}
                </button>{' '}
                <span className={classes.note}>{t('demand.covers', { hit: c.hit, total: c.total })}</span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </>
  );
}

export function DemandCard(props: Props) {
  const t = useT();
  const [opened, setOpened] = useState(false);
  if (props.records.filter((r) => (r.job?.text.length ?? 0) > 80).length < DEMAND_JOBS_MIN) return null;
  return (
    <details className={props.classes.box} onToggle={(e) => e.currentTarget.open && setOpened(true)}>
      <summary className={props.classes.title}>{t('demand.title')}</summary>
      {opened ? <Body {...props} /> : null}
    </details>
  );
}
