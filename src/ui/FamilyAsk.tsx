// "Ask at home": one message with everything the form wants to know about the family, to copy and send, and a place to paste
// the reply. What was read is shown first and saved only when the person says so. Shared by the side panel, the form file card and the phone.
import { useId, useState } from 'react';
import { familyAsked, familyLabel, familyMessage, familyToAsk, readFamilyReply, type FamilyAnswer, type FamilyReply } from '../editor/askFamily';
import type { FieldKey } from '../engine/types';
import { useLanguage, useT } from '../i18n';
import type { Resume } from '../schema';

interface Props {
  /** The keys of the boxes that stayed empty. */
  keys: readonly (FieldKey | null | undefined)[];
  /** The resume the answers would be kept in. */
  resume: Resume | null | undefined;
  /** False when it could not be saved. */
  onSave: (answers: readonly FamilyAnswer[]) => Promise<boolean>;
  /** What to do once they are saved: the page has to be filled again, a form file fills itself. */
  after: 'refill' | 'filled';
  classes: { box: string; /** Only where it stands among other parts. */ title?: string; note: string; row: string; button: string; primary: string; area: string; label: string; list: string; check: string; tick?: string };
  onSay: (text: string) => void;
}

export function FamilyAsk({ keys, resume, onSave, after, classes: c, onSay }: Props) {
  const t = useT();
  const language = useLanguage();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [left, setLeft] = useState<ReadonlySet<string>>(new Set());
  const [reply, setReply] = useState('');
  const [read, setRead] = useState<FamilyReply | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(0);
  const people = resume ? familyToAsk(resume, familyAsked(keys)) : [];
  const chosen = people.filter((p) => !left.has(p.id));
  const message = familyMessage(chosen, language, t('family.lead'));
  if (saved > 0)
    return (
      <section className={c.box} aria-label={t('family.title')}>
        <p className={c.note} role="status">
          {t(after === 'refill' ? 'family.savedRefill' : 'family.saved', { n: saved })}
        </p>
      </section>
    );
  if (people.length === 0) return null;

  const save = async () => {
    if (!read) return;
    setBusy(true);
    const ok = await onSave(read.answers).catch(() => false);
    setBusy(false);
    if (ok) setSaved(read.answers.length);
    else onSay(t('job.failed'));
  };

  return (
    <section className={c.box} aria-label={t('family.title')}>
      {c.title ? <h3 className={c.title}>{t('family.title')}</h3> : null}
      <p className={c.note}>{t('family.ask')}</p>
      {!open ? (
        <div className={c.row}>
          <button type="button" className={c.button} onClick={() => setOpen(true)}>
            {t('family.open')}
          </button>
        </div>
      ) : (
        <>
          {people.map((p) => (
            <label key={p.id} className={c.check}>
              <input
                type="checkbox"
                className={c.tick}
                checked={!left.has(p.id)}
                onChange={(e) => {
                  const next = new Set(left);
                  if (e.target.checked) next.delete(p.id);
                  else next.add(p.id);
                  setLeft(next);
                  setRead(null);
                }}
              />
              <span>{p.who[language]}</span>
            </label>
          ))}
          <pre className={c.note} style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', font: 'inherit', margin: 0 }}>
            {message}
          </pre>
          <div className={c.row}>
            <button
              type="button"
              className={c.primary}
              disabled={chosen.length === 0}
              onClick={() =>
                void navigator.clipboard.writeText(message).then(
                  () => onSay(t('family.copied')),
                  () => onSay(t('library.copyFailed')),
                )
              }
            >
              {t('family.copy')}
            </button>
          </div>
          <label className={c.label} htmlFor={id}>
            {t('family.paste')}
          </label>
          <textarea
            id={id}
            className={c.area}
            rows={5}
            value={reply}
            onChange={(e) => {
              setReply(e.target.value);
              setRead(null);
            }}
          />
          {read ? (
            <div role="status">
              <p className={c.note}>{read.answers.length > 0 ? t('family.read', { n: read.answers.length }) : t('family.readNone')}</p>
              <ul className={c.list}>
                {read.answers.map((a) => (
                  <li key={`${a.person.id}:${a.field}`} style={{ overflowWrap: 'anywhere' }}>
                    {t('family.line', { who: a.person.who[language], field: familyLabel(a.field, language), value: a.shown })}
                  </li>
                ))}
              </ul>
              {read.nameless.length > 0 ? <p className={c.note}>{t('family.nameless', { who: read.nameless.map((p) => p.who[language]).join(language === 'zh' ? '、' : ', ') })}</p> : null}
              {read.unread.length > 0 ? (
                <p className={c.note} style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                  {t('family.unread', { list: read.unread.slice(0, 8).join('\n') })}
                </p>
              ) : null}
            </div>
          ) : null}
          <div className={c.row}>
            {read && read.answers.length > 0 ? (
              <button type="button" className={c.primary} disabled={busy} onClick={() => void save()}>
                {t('family.save', { n: read.answers.length })}
              </button>
            ) : (
              <button type="button" className={c.button} disabled={!reply.trim() || chosen.length === 0} onClick={() => setRead(readFamilyReply(reply, chosen, language))}>
                {t('family.look')}
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
