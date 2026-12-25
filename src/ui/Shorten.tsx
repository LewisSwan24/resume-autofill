// Making an answer fit a limit: every sentence with a tick, the least needed ones already off, and the count beside it.
// Shared by both apps.
import { useId, useState } from 'react';
import { limitInLabel, lengthOf, type LengthLimit } from '../answers/limit';
import { useT } from '../i18n';
import { shortenTo, shortened, type Sentence } from '../library/shorten';

interface Props {
  text: string;
  question: string;
  classes: { box?: string; label?: string; input?: string; button?: string; note?: string; row?: string; choice?: string; check?: string };
  onText: (text: string) => void;
}

/** Under this an answer needs no cutting down. */
const LONG_ENOUGH = 80;

export function Shorten({ text, question, classes, onText }: Props) {
  const t = useT();
  const ids = useId();
  const asked = limitInLabel(question);
  const unit: LengthLimit['unit'] = asked?.unit ?? (/\p{Script=Han}/u.test(text) ? 'chars' : 'words');
  const [max, setMax] = useState<string | null>(null);
  const [made, setMade] = useState<{ from: string; sentences: Sentence[] } | null>(null);
  const now = lengthOf(text, unit);
  if (now < LONG_ENOUGH && !(asked && now > asked.max)) return null;
  const target = Number(max ?? asked?.max ?? '');
  const ready = Number.isInteger(target) && target > 0 && target < now;
  // The text was changed since: the ticks are about words that are gone.
  const current = made && made.from === text ? made.sentences : null;
  const kept = current ? shortened(current) : '';
  const suggest = () => {
    const sentences = shortenTo(text, { max: target, unit }, question);
    setMade({ from: text, sentences: sentences ?? [] });
  };
  return (
    <details className={classes.box}>
      <summary>{t('shorten.title')}</summary>
      <div className={classes.row}>
        <label className={classes.label} htmlFor={`${ids}-max`}>
          {t(unit === 'words' ? 'shorten.toWords' : 'shorten.toChars')}
        </label>
        <input id={`${ids}-max`} className={classes.input} style={{ width: '7em' }} type="number" inputMode="numeric" min={1} value={max ?? asked?.max ?? ''} onChange={(e) => setMax(e.target.value)} />
        <button type="button" className={classes.button} disabled={!ready} onClick={suggest}>
          {t('shorten.suggest')}
        </button>
        <span className={classes.note}>{t('shorten.now', { n: now })}</span>
      </div>
      {current && current.length === 0 ? <p className={classes.note}>{t('shorten.cannot')}</p> : null}
      {current && current.length > 0 ? (
        <>
          <p className={classes.note}>{t('shorten.help')}</p>
          {current.map((s, i) => (
            <label key={i} className={classes.choice}>
              <input type="checkbox" className={classes.check} checked={s.keep} onChange={(e) => setMade({ from: text, sentences: current.map((x, n) => (n === i ? { ...x, keep: e.target.checked } : x)) })} />
              <span>{s.text}</span>
            </label>
          ))}
          <div className={classes.row}>
            <button type="button" className={classes.button} disabled={!kept} onClick={() => onText(kept)}>
              {t('shorten.use')}
            </button>
            <span className={classes.note} role="status">
              {t(lengthOf(kept, unit) > target ? 'shorten.over' : 'shorten.fits', { n: lengthOf(kept, unit), max: target })}
            </span>
          </div>
        </>
      ) : null}
    </details>
  );
}
