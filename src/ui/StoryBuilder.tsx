// Under the box of an answer to "Tell us about a time…": pick an experience, write its four parts, put them together.
// Shared by the extension's pages and the phone app.
import { useId, useState } from 'react';
import { useT } from '../i18n';
import { EMPTY_STAR, STAR_PARTS, starFrom, starText, storyEntries, wantsStory, type Star } from '../interview/star';
import type { Resume } from '../schema';

interface Props {
  question: string;
  /** Offered whatever the question says. */
  always?: boolean;
  /** What the box holds now: putting a story together takes its place, so it is said first. */
  text: string;
  resumes: readonly Resume[];
  classes: { box?: string; title?: string; label?: string; input: string; button: string; note?: string; row?: string };
  onText: (text: string) => void;
}

export function StoryBuilder({ question, always = false, text, resumes, classes, onText }: Props) {
  const t = useT();
  const id = useId();
  const [star, setStar] = useState<Star>(EMPTY_STAR);
  const [from, setFrom] = useState('');
  /** What was in the box before, for one step back. */
  const [before, setBefore] = useState<string | null>(null);
  if (!always && !wantsStory(question)) return null;
  const groups = resumes.map((r) => ({ resume: r, entries: storyEntries(r) })).filter((g) => g.entries.length > 0);
  const pick = (value: string) => {
    setFrom(value);
    const at = value.indexOf('/');
    const resume = resumes.find((r) => r.id === value.slice(0, at));
    if (resume) setStar(starFrom(resume, value.slice(at + 1)));
  };
  const made = starText(star);
  const missing = STAR_PARTS.filter((p) => !star[p].trim());
  return (
    <details className={classes.box}>
      <summary className={classes.title}>{t('star.title')}</summary>
      <p className={classes.note}>{t('star.lead')}</p>
      {groups.length > 0 ? (
        <>
          <label className={classes.label} htmlFor={`${id}-from`}>
            {t('star.from')}
          </label>
          <select id={`${id}-from`} className={classes.input} value={from} onChange={(e) => pick(e.target.value)}>
            <option value="">{t('star.choose')}</option>
            {groups.map(({ resume, entries }) => (
              <optgroup key={resume.id} label={resume.title || '—'}>
                {entries.map((e) => (
                  <option key={e.id} value={`${resume.id}/${e.id}`}>
                    {e.title}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </>
      ) : null}
      {STAR_PARTS.map((part) => (
        <div key={part}>
          <label className={classes.label} htmlFor={`${id}-${part}`}>
            {t(`star.${part}`)}
          </label>
          <textarea id={`${id}-${part}`} className={classes.input} rows={part === 'action' ? 4 : 2} maxLength={3000} placeholder={t(`star.${part}.hint`)} value={star[part]} onChange={(e) => setStar({ ...star, [part]: e.target.value })} />
        </div>
      ))}
      {made && missing.length > 0 ? <p className={classes.note}>{t('star.missing', { list: missing.map((p) => t(`star.${p}`)).join(' / ') })}</p> : null}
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
          {t(text.trim() ? 'star.replace' : 'star.use')}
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
            {t('star.back')}
          </button>
        ) : null}
      </div>
    </details>
  );
}
