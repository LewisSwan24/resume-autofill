// The resume's dates in one place: those time has overtaken, each a tap from its box, then the days papers run out, with a
// calendar file of them. Shared by the extension and the phone app.
import { useMemo } from 'react';
import type { ProfileTarget } from '../editor/fieldTarget';
import { staleIn } from '../editor/stale';
import { useLanguage, useT } from '../i18n';
import type { Resume } from '../schema';
import { buildDays } from '../tracker/calendar';
import { paperDays, type PaperDay } from '../tracker/paperDays';

interface Props {
  /** With what it inherits. */
  resume: Resume;
  /** Local day, YYYY-MM-DD. */
  today: string;
  classes: { box?: string; title?: string; note?: string; row?: string; button: string };
  onJump: (target: ProfileTarget) => void;
  /** Leave out where a file cannot be saved. */
  onSave?: ((name: string, text: string) => void) | undefined;
}

export function StaleList({ resume, today, classes, onJump, onSave }: Props) {
  const t = useT();
  const language = useLanguage();
  const items = useMemo(() => staleIn(resume, today), [resume, today]);
  const papers = useMemo(() => paperDays(resume, today), [resume, today]);
  if (items.length === 0 && papers.length === 0) return null;
  const words = (p: PaperDay) => (p.kind === 'visa' ? [t('paper.visa'), p.name].filter(Boolean).join(' · ') : t(`paper.${p.kind}`, { name: p.name }));
  // One that runs out soon is among the buttons already.
  const later = papers.filter((p) => !items.some((x) => (p.kind === 'visa' && x.kind === 'visaSoon') || (p.kind === 'certificate' && x.kind === 'certificateSoon' && x.name.trim() === p.name)));
  return (
    <details className={classes.box} open={items.length > 0}>
      <summary className={classes.title}>{items.length > 0 ? t('stale.title', { n: items.length }) : t('paper.title', { n: papers.length })}</summary>
      {items.length > 0 ? (
        <>
          <p className={classes.note}>{t('stale.lead')}</p>
          <div className={classes.row}>
            {items.map((x) => (
              <button key={`${x.kind}:${x.target.module}:${x.target.entry ?? ''}:${x.name}`} type="button" className={classes.button} onClick={() => onJump(x.target)}>
                {t(`stale.${x.kind}`, { name: x.name || t('stale.unnamed'), date: x.date })}
              </button>
            ))}
          </div>
        </>
      ) : null}
      {later.map((p) => (
        <p key={p.uid} className={classes.note}>
          {t('paper.line', { what: words(p), day: p.month ? p.date.slice(0, 7) : p.date, n: p.days })}
        </p>
      ))}
      {onSave && papers.length > 0 ? (
        <>
          <button
            type="button"
            className={classes.button}
            onClick={() =>
              onSave(
                `papers-${today}.ics`,
                buildDays(
                  papers.map((p) => ({ uid: p.uid, date: p.date, summary: words(p), description: p.month ? t('paper.monthOnly') : '' })),
                  { language },
                ),
              )
            }
          >
            {t('paper.save')}
          </button>
          <p className={classes.note}>{t('paper.note')}</p>
        </>
      ) : null}
    </details>
  );
}
