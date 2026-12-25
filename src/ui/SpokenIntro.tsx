// Under the answer to "Tell us about yourself": one put together from the resume, as long as the interview gives. Shared by
// both apps.
import { useMemo, useState } from 'react';
import { langOf } from '../answers/draft';
import { useT } from '../i18n';
import { INTRO_LENGTHS, introText, secondsToSay, spokenIntro, type IntroLength } from '../interview/intro';
import type { Resume } from '../schema';

interface Props {
  resume: Resume;
  /** The job's title and description. */
  jobText: string;
  /** Local day, YYYY-MM-DD. */
  today: string;
  text: string;
  classes: { box?: string; button: string; note?: string; row?: string; choice?: string; check?: string };
  onText: (text: string) => void;
}

export function SpokenIntro({ resume, jobText, today, text, classes, onText }: Props) {
  const t = useT();
  const [length, setLength] = useState<IntroLength>(60);
  /** What the applicant ticked otherwise than suggested. */
  const [changed, setChanged] = useState<ReadonlyMap<string, boolean>>(new Map());
  const [before, setBefore] = useState<string | null>(null);
  const suggested = useMemo(() => spokenIntro(resume, jobText, length, today), [resume, jobText, length, today]);
  const parts = suggested.map((p) => ({ ...p, on: changed.get(p.id) ?? p.on }));
  const made = introText(parts, langOf(resume) === 'zh');
  const lengthWords = (n: IntroLength): string => (n === 30 ? t('intro.half') : t(n === 60 ? 'intro.one' : 'intro.two'));
  return (
    <details className={classes.box}>
      <summary>{t('intro.title')}</summary>
      <div className={classes.row} role="group" aria-label={t('intro.length')}>
        {INTRO_LENGTHS.map((n) => (
          <button
            key={n}
            type="button"
            className={classes.button}
            aria-pressed={n === length}
            onClick={() => {
              setLength(n);
              setChanged(new Map());
            }}
          >
            {lengthWords(n)}
          </button>
        ))}
      </div>
      <p className={classes.note}>{t('intro.lead')}</p>
      {parts.map((p) => (
        <label key={p.id} className={classes.choice}>
          <input type="checkbox" className={classes.check} checked={p.on} onChange={(e) => setChanged(new Map(changed).set(p.id, e.target.checked))} />
          <span>{p.text}</span>
        </label>
      ))}
      <p className={classes.note} role="status">
        {t('intro.takes', { n: secondsToSay(made) })}
      </p>
      <div className={classes.row}>
        <button
          type="button"
          className={classes.button}
          disabled={!made || made === text}
          onClick={() => {
            setBefore(text);
            onText(made);
          }}
        >
          {t(text.trim() ? 'intro.replace' : 'intro.use')}
        </button>
        {before !== null && before !== text ? (
          <button
            type="button"
            className={classes.button}
            onClick={() => {
              onText(before);
              setBefore(null);
            }}
          >
            {t('options.undo')}
          </button>
        ) : null}
      </div>
    </details>
  );
}
