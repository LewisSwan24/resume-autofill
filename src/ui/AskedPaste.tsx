// Several questions of an interview at once: pasted or typed as notes, and added to its list. Shared by both apps.
import { useId, useMemo, useState } from 'react';
import { useT } from '../i18n';
import { readAsked } from '../interview/asked';
import { ASKED_MAX, type Asked } from '../tracker/schema';

interface Props {
  value: readonly Asked[];
  onChange: (next: Asked[]) => void;
  classes: { box?: string; label?: string; input: string; button: string; note?: string };
}

const SHOWN = 5;
const keyOf = (question: string): string => question.replace(/[\s\p{P}]+/gu, '').toLowerCase();

export function AskedPaste({ value, onChange, classes }: Props) {
  const t = useT();
  const id = useId();
  const [text, setText] = useState('');
  const found = useMemo(() => {
    const has = new Set(value.map((a) => keyOf(a.question)));
    return readAsked(text).filter((a) => !has.has(keyOf(a.question)));
  }, [text, value]);
  const kept = value.filter((a) => a.question.trim() || a.note.trim());
  const room = Math.max(0, ASKED_MAX - kept.length);
  const taken = found.slice(0, room);
  return (
    <details className={classes.box}>
      <summary>{t('asked.title')}</summary>
      <label className={classes.label} htmlFor={id}>
        {t('asked.label')}
      </label>
      <textarea id={id} className={classes.input} rows={5} value={text} aria-describedby={`${id}-note`} onChange={(e) => setText(e.target.value)} />
      <div id={`${id}-note`} className={classes.note} role="status">
        {taken.length > 0 ? (
          <ol>
            {taken.slice(0, SHOWN).map((a) => (
              <li key={a.question}>
                {a.question}
                {a.note ? ` (${t('asked.withNote')})` : ''}
              </li>
            ))}
          </ol>
        ) : (
          t('asked.help')
        )}
        {taken.length > SHOWN ? t('asked.more', { n: taken.length - SHOWN }) : ''}
        {found.length > room ? ` ${t('asked.full', { n: ASKED_MAX })}` : ''}
      </div>
      <button
        type="button"
        className={classes.button}
        disabled={taken.length === 0}
        onClick={() => {
          onChange([...kept, ...taken]);
          setText('');
        }}
      >
        {t('asked.add', { n: taken.length })}
      </button>
    </details>
  );
}
