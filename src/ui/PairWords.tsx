// What one resume says in words and the one in the other language does not yet: each with a box to write it in. Shared by the
// extension and the phone app.
import { useMemo, useState } from 'react';
import { getModule } from '../editor/modules';
import { unwritten, writeWords, type Unwritten } from '../editor/twin';
import { useT } from '../i18n';
import { materializeResume, type Resume } from '../schema';

const SHOWN = 6;

interface Props {
  /** The one to write in, as stored. */
  resume: Resume;
  other: Resume;
  all: readonly Resume[];
  classes: { box?: string; title?: string; note?: string; item?: string; row?: string; input: string; area: string; button: string };
  onEdit: (id: string, change: (resume: Resume) => Resume) => void;
}

const idOf = (u: Unwritten): string => `${u.module}:${u.index ?? ''}:${u.field.key}:${u.words}`;

export function PairWords({ resume, other, all, classes: c, onEdit }: Props) {
  const t = useT();
  const list = useMemo(() => unwritten(materializeResume(resume, all), materializeResume(other, all)), [resume, other, all]);
  const [shown, setShown] = useState(SHOWN);
  const [typed, setTyped] = useState<Record<string, string>>({});
  if (list.length === 0) return null;
  const save = (u: Unwritten, words: string) => {
    if (words.trim()) onEdit(resume.id, (r) => writeWords(r, materializeResume(r, all), u, words));
  };
  return (
    <details className={c.box}>
      <summary className={c.title}>{t('pair.words', { title: resume.title || '—', n: list.length })}</summary>
      <p className={c.note}>{t('pair.wordsLead')}</p>
      {list.slice(0, shown).map((u) => {
        const id = idOf(u);
        const value = typed[id] ?? u.usual ?? '';
        const label = [t(getModule(u.module).labelKey), u.title, t(u.field.labelKey)].filter(Boolean).join(' · ');
        const field = { 'aria-label': label, lang: resume.locale, value, onChange: (e: { target: { value: string } }) => setTyped((all) => ({ ...all, [id]: e.target.value })) };
        return (
          <div key={id} className={c.item}>
            <strong>{label}</strong>
            <p className={c.note} lang={other.locale} style={{ whiteSpace: 'pre-wrap' }}>
              {u.words}
            </p>
            {u.field.input === 'textarea' ? <textarea className={c.area} rows={4} {...field} /> : <input type="text" className={c.input} {...field} />}
            <div className={c.row}>
              <button type="button" className={c.button} disabled={!value.trim()} onClick={() => save(u, value)}>
                {t('pair.write')}
              </button>
            </div>
          </div>
        );
      })}
      {list.length > shown ? (
        <button type="button" className={c.button} onClick={() => setShown((n) => n + 12)}>
          {t('pair.more', { n: list.length - shown })}
        </button>
      ) : null}
    </details>
  );
}
