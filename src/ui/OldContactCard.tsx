// "You changed your phone number": the open applications whose form still has the old one, each with a letter to tell
// them. Shown only when there are any. Shared by the extension and the phone app.
import { useMemo } from 'react';
import { useT } from '../i18n';
import { materializeResume, type Profile } from '../schema';
import { oldContacts } from '../tracker/oldContact';
import type { ApplicationRecord } from '../tracker/schema';

const SHOWN = 5;

interface Props {
  records: readonly ApplicationRecord[];
  profile: Profile;
  classes: { box: string; title: string; note: string; list: string; button: string };
  onWrite: (recordId: string) => void;
}

export function OldContactCard({ records, profile, classes: c, onWrite }: Props) {
  const t = useT();
  const found = useMemo(() => oldContacts(records, profile.resumes.map((r) => materializeResume(r, profile.resumes))), [records, profile.resumes]);
  if (found.length === 0) return null;
  return (
    <section className={c.box} aria-label={t('oldContact.title')}>
      <h3 className={c.title}>{t('oldContact.title')}</h3>
      <p className={c.note}>{t('oldContact.lead')}</p>
      <ul className={c.list}>
        {found.slice(0, SHOWN).map((f) => (
          <li key={f.recordId}>
            <strong>{f.company}</strong> {f.position} <span className={c.note}>{f.old.map((o) => o.value).join(' · ')}</span>{' '}
            <button type="button" className={c.button} onClick={() => onWrite(f.recordId)}>
              {t('oldContact.write')}
            </button>
          </li>
        ))}
      </ul>
      {found.length > SHOWN ? <p className={c.note}>{t('oldContact.more', { n: found.length - SHOWN })}</p> : null}
    </section>
  );
}
