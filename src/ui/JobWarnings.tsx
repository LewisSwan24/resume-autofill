// What in the job's text is worth stopping at, in its own words, and what to check. Shown wherever a job's conditions are.
import { useMemo } from 'react';
import { useLanguage, useT } from '../i18n';
import { warningsOf } from '../tailor/warnings';

interface Props {
  text: string;
  classes: { box?: string; label?: string; note?: string; list?: string };
}

export function JobWarnings({ text, classes }: Props) {
  const t = useT();
  const language = useLanguage();
  const found = useMemo(() => warningsOf(text), [text]);
  if (found.length === 0) return null;
  return (
    <section className={classes.box}>
      <strong className={classes.label}>{t(found.some((w) => w.grave) ? 'jobWarning.titleGrave' : 'jobWarning.title')}</strong>
      <ul className={classes.list}>
        {found.map((w) => (
          <li key={w.id}>
            <span>{t(`jobWarning.${w.id}`)}</span>
            <div className={classes.note}>{language === 'zh' ? `「${w.said}」` : `“${w.said}”`}</div>
          </li>
        ))}
      </ul>
      <p className={classes.note}>{t(found.some((w) => w.grave) ? 'jobWarning.helpGrave' : 'jobWarning.help')}</p>
    </section>
  );
}
