// The jobs not applied for yet, together: days left, conditions the resume does not meet, papers to get. Shared by both apps.
import { useMemo, useState } from 'react';
import { useLanguage, useT } from '../i18n';
import type { Profile } from '../schema';
import { compareToApply, type Compared } from '../tailor/compare';
import type { ApplicationRecord } from '../tracker/schema';
import { askedText } from './conditionText';

interface Props {
  records: readonly ApplicationRecord[];
  profile: Profile;
  classes: { box?: string; title?: string; note?: string; list?: string; item?: string; button?: string };
  onOpen: (id: string) => void;
}

const FIRST = 6;

export function ToApplyCard({ records, profile, classes, onOpen }: Props) {
  const t = useT();
  const language = useLanguage();
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState(false);
  const waiting = records.filter((r) => r.status === 'wish' || r.status === 'filling').length;
  // Reading every job's text again is only worth it while the card is open.
  const rows = useMemo(() => (open ? compareToApply(records, profile) : []), [open, records, profile]);
  if (waiting < 2) return null;
  const comma = language === 'zh' ? '、' : ', ';
  const left = (days: number | null): string => (days === null ? t('unsent.noDeadline') : days <= 0 ? t('unsent.today') : t(days === 1 ? 'unsent.day' : 'unsent.days', { n: days }));
  const lines = (c: Compared): string[] =>
    c.noText
      ? [t('unsent.noText')]
      : [
          c.short.length > 0 ? t('unsent.short', { list: c.short.map((x) => askedText(x, t, language)).join(comma) }) : '',
          c.unsaid.length > 0 ? t('unsent.unsaid', { list: c.unsaid.map((x) => askedText(x, t, language)).join(comma) }) : '',
          c.papers.length > 0 ? t('unsent.papers', { list: c.papers.map((id) => t(`asks.paper.${id}`)).join(comma) }) : '',
          c.short.length === 0 && c.unsaid.length === 0 ? t(c.met > 0 ? 'unsent.allMet' : 'unsent.nothingAsked') : '',
        ].filter(Boolean);
  return (
    <details className={classes.box} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className={classes.title}>{t('unsent.title')}</summary>
      {rows.length === 0 && open ? <p className={classes.note}>{t('unsent.none')}</p> : null}
      <ul className={classes.list}>
        {(all ? rows : rows.slice(0, FIRST)).map((c) => (
          <li key={c.record.id} className={classes.item}>
            <button type="button" className={classes.button} onClick={() => onOpen(c.record.id)}>
              {[c.record.company || c.record.host, c.record.position].filter(Boolean).join(' · ')}
            </button>{' '}
            <span className={classes.note}>{left(c.days)}</span>
            {lines(c).map((l) => (
              <p key={l} className={classes.note}>
                {l}
              </p>
            ))}
          </li>
        ))}
      </ul>
      {rows.length > FIRST ? (
        <button type="button" className={classes.button} aria-expanded={all} onClick={() => setAll(!all)}>
          {t(all ? 'library.less' : 'unsent.more', { n: rows.length - FIRST })}
        </button>
      ) : null}
      {rows.length > 0 ? <p className={classes.note}>{t('unsent.note')}</p> : null}
    </details>
  );
}
