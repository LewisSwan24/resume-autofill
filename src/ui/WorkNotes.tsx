// Notes of what went well, beside the jobs and projects they belong to: written on the day, put into a description
// later. Shared by the extension and the phone app.
import { useId, useState } from 'react';
import { useT } from '../i18n';
import { WORK_NOTE_TEXT, changeNote, dropNote, notesOf, notesText, placesOf, samePlace, withNote, type WorkNote } from '../editor/workNotes';

const SHOWN = 8;

interface Props {
  notes: readonly WorkNote[] | undefined;
  /** The entries of this part of the resume, by name; empty where there is no resume beside it. */
  entries: readonly string[];
  /** A local YYYY-MM-DD. */
  today: string;
  classes: { box: string; field?: string; label: string; input: string; area: string; button: string; note: string; row: string; list: string };
  onChange: (notes: WorkNote[]) => void;
  /** Put it into the description of that entry; absent where there is no resume beside it. */
  onUse?: ((entry: number, text: string) => void) | undefined;
}

const newId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `n-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`);

export function WorkNotes({ notes, entries, today, classes: c, onChange, onUse }: Props) {
  const t = useT();
  const id = useId();
  const [text, setText] = useState('');
  const [date, setDate] = useState(today);
  const places = [...new Set([...entries.filter(Boolean), ...placesOf(notes).filter((p) => !entries.some((e) => samePlace(e, p)))])];
  const [place, setPlace] = useState(places[0] ?? '');
  const [shown, setShown] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const [said, setSaid] = useState('');
  const list = notesOf(notes, shown);
  const entryOf = (n: WorkNote): number => {
    const at = entries.findIndex((e) => samePlace(e, n.place));
    return at >= 0 ? at : entries.length === 1 && !n.place ? 0 : -1;
  };
  return (
    <details className="raf-marks">
      <summary>{notes?.length ? t('workNotes.titleCount', { n: notes.length }) : t('workNotes.title')}</summary>
      <div className={c.box}>
        <p className={c.note}>{t('workNotes.lead')}</p>
        <div className={c.field}>
          <label className={c.label} htmlFor={`${id}-text`}>
            {t('workNotes.text')}
          </label>
          <textarea id={`${id}-text`} className={c.area} rows={2} maxLength={WORK_NOTE_TEXT} placeholder={t('workNotes.example')} value={text} onChange={(e) => setText(e.target.value)} />
        </div>
        <div className={c.field}>
          <label className={c.label} htmlFor={`${id}-place`}>
            {t('workNotes.place')}
          </label>
          <input id={`${id}-place`} className={c.input} list={`${id}-places`} maxLength={80} value={place} onChange={(e) => setPlace(e.target.value)} />
          <datalist id={`${id}-places`}>
            {places.map((p) => (
              <option key={p} value={p} />
            ))}
          </datalist>
        </div>
        <div className={c.field}>
          <label className={c.label} htmlFor={`${id}-date`}>
            {t('workNotes.date')}
          </label>
          <input id={`${id}-date`} className={c.input} type="date" max={today} value={date} onChange={(e) => setDate(e.target.value || today)} />
        </div>
        <div className={c.row}>
          <button
            type="button"
            className={c.button}
            disabled={!text.trim()}
            onClick={() => {
              onChange(withNote(notes, { date, text, place }, newId(), Date.now()));
              setText('');
              setSaid(t('workNotes.saved'));
            }}
          >
            {t('workNotes.add')}
          </button>
        </div>
        <p role="status" className={c.note}>
          {said}
        </p>
        {places.length > 1 && notes?.length ? (
          <div className={c.field}>
            <label className={c.label} htmlFor={`${id}-shown`}>
              {t('workNotes.show')}
            </label>
            <select id={`${id}-shown`} className={c.input} value={shown ?? ''} onChange={(e) => setShown(e.target.value || null)}>
              <option value="">{t('workNotes.showAll')}</option>
              {places.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
        ) : null}
        <ul className={c.list}>
          {(all ? list : list.slice(0, SHOWN)).map((n) => {
            const entry = entryOf(n);
            return (
              <li key={n.id}>
                <span className={c.note}>
                  {[n.date, n.place, n.usedAt ? t('workNotes.used') : ''].filter(Boolean).join(' · ')}
                </span>
                <div>{n.text}</div>
                <div className={c.row}>
                  {onUse && entry >= 0 ? (
                    <button
                      type="button"
                      className={c.button}
                      onClick={() => {
                        onUse(entry, n.text);
                        onChange(changeNote(notes, n.id, { usedAt: Date.now() }, Date.now()));
                        setSaid(t('workNotes.put', { name: entries[entry] || n.place }));
                      }}
                    >
                      {t('workNotes.use')}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className={c.button}
                    onClick={() => {
                      const before = notes ?? [];
                      onChange(dropNote(before, n.id));
                      // Back in the box, so that one pressed by mistake is not lost.
                      setText(n.text);
                      setPlace(n.place);
                      setDate(n.date);
                      setSaid(t('workNotes.taken'));
                    }}
                  >
                    {t('workNotes.edit')}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
        <div className={c.row}>
          {!all && list.length > SHOWN ? (
            <button type="button" className={c.button} onClick={() => setAll(true)}>
              {t('workNotes.more', { n: list.length - SHOWN })}
            </button>
          ) : null}
          {list.length > 0 ? (
            <button
              type="button"
              className={c.button}
              onClick={() =>
                navigator.clipboard.writeText(notesText(list)).then(
                  () => setSaid(t('review.copied')),
                  () => setSaid(t('review.copyFailed')),
                )
              }
            >
              {t('workNotes.copy')}
            </button>
          ) : null}
        </div>
      </div>
    </details>
  );
}
