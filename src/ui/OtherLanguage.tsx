// "This form is in English and these boxes are not": where a fill left the resume's other language, with the words the
// applicant's own other resume has for them. A box changes only when they say so. Shared by the side panel and the phone.
import { useState } from 'react';
import { languageOfForm, mixedBoxes, rowsInOther, type MixedBox } from '../editor/otherLanguage';
import { pairOf } from '../editor/pair';
import type { TypedValue } from '../editor/typed';
import type { FieldReport } from '../engine/types';
import { useT } from '../i18n';
import type { Resume } from '../schema';

interface Props {
  fields: readonly FieldReport[];
  /** The resume the page was filled from, and all there are. */
  resume: Resume | null;
  all: readonly Resume[];
  read: (fields: readonly { frameId: number; fieldId: string }[]) => Promise<TypedValue[] | null>;
  /** True when the box took it. */
  fill: (field: FieldReport, text: string) => Promise<boolean>;
  show?: (field: FieldReport) => void;
  classes: { box: string; note: string; row: string; button: string; list: string; link: string };
  onSay: (text: string) => void;
}

/** From here on, filling again from the other resume is less work than going through them. */
const MANY = 5;

export function OtherLanguage({ fields, resume, all, read, fill, show, classes: c, onSay }: Props) {
  const t = useT();
  const [found, setFound] = useState<MixedBox[] | null>(null);
  const [changed, setChanged] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [form] = useState(() => languageOfForm(fields));
  const rows = rowsInOther(fields);
  if (!form || (!found && rows.length === 0)) return null;
  const en = form === 'en';

  const look = async () => {
    setBusy(true);
    const values = await read(rows.map((f) => ({ frameId: f.frameId ?? 0, fieldId: f.fieldId }))).catch(() => null);
    setBusy(false);
    if (!values) return onSay(t('typed.failed'));
    setFound(mixedBoxes(fields, values, resume, all));
    setChanged(new Set());
  };
  const change = async (box: MixedBox) => {
    if (box.instead === null) return;
    setBusy(true);
    const back = changed.has(box.id);
    const ok = await fill(box.field, back ? box.now : box.instead).catch(() => false);
    setBusy(false);
    if (!ok) return onSay(t('askOnce.refused'));
    const next = new Set(changed);
    if (back) next.delete(box.id);
    else next.add(box.id);
    setChanged(next);
  };

  return (
    <section className={c.box} aria-label={t('langMix.title')}>
      <p className={c.note} role="status">
        {found === null ? t(en ? 'langMix.askEn' : 'langMix.askZh') : found.length === 0 ? t('langMix.none') : t(en ? 'langMix.foundEn' : 'langMix.foundZh', { n: found.length })}
      </p>
      {found && found.length >= MANY && resume && pairOf(resume, all) ? <p className={c.note}>{t(en ? 'langMix.switchEn' : 'langMix.switchZh')}</p> : null}
      {found && found.length > 0 ? (
        <ul className={c.list}>
          {found.map((box) => {
            const done = changed.has(box.id);
            return (
              <li key={box.id}>
                <strong>{box.label}</strong>
                <div style={{ overflowWrap: 'anywhere' }}>{t('langMix.now', { value: short(done ? box.instead! : box.now) })}</div>
                {box.instead === null ? (
                  <div className={c.note}>{t(en ? 'langMix.noneEn' : 'langMix.noneZh')}</div>
                ) : (
                  <div style={{ overflowWrap: 'anywhere' }}>{t(en ? 'langMix.insteadEn' : 'langMix.insteadZh', { value: short(box.instead) })}</div>
                )}
                <div className={c.row}>
                  {box.instead === null ? null : (
                    <button type="button" className={c.button} disabled={busy} aria-label={`${t(done ? 'sentDiff.back' : 'langMix.use')} ${box.label}`} onClick={() => void change(box)}>
                      {t(done ? 'sentDiff.back' : 'langMix.use')}
                    </button>
                  )}
                  {show ? (
                    <button type="button" className={c.link} aria-label={`${t('askOnce.show')} ${box.label}`} onClick={() => show(box.field)}>
                      {t('askOnce.show')}
                    </button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
      {found === null ? (
        <div className={c.row}>
          <button type="button" className={c.button} disabled={busy} onClick={() => void look()}>
            {t('langMix.look')}
          </button>
        </div>
      ) : null}
    </section>
  );
}

const short = (text: string): string => (text.length > 160 ? `${text.slice(0, 160)}…` : text);
