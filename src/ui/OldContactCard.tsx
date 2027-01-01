// "You changed your phone number": the open applications whose form still has the old one, each with a letter to tell
// them. Shown only when there are any. Shared by the extension and the phone app.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useT } from '../i18n';
import { materializeResume, type Profile } from '../schema';
import { oldContacts } from '../tracker/oldContact';
import type { ResumeVersion } from '../storage/versions';
import type { ApplicationRecord } from '../tracker/schema';
import { versionUsed } from '../tracker/sentVersion';

const SHOWN = 5;

interface Props {
  records: readonly ApplicationRecord[];
  profile: Profile;
  /** The earlier versions of the resumes kept on this device. */
  load?: (() => Promise<readonly ResumeVersion[]>) | undefined;
  classes: { box: string; title: string; note: string; list: string; button: string };
  onWrite: (recordId: string) => void;
}

export function OldContactCard({ records, profile, load, classes: c, onWrite }: Props) {
  const t = useT();
  const [versions, setVersions] = useState<readonly ResumeVersion[]>([]);
  const loader = useRef(load);
  loader.current = load;
  useEffect(() => {
    let gone = false;
    loader.current?.().then(
      (v) => !gone && setVersions(v),
      () => undefined,
    );
    return () => {
      gone = true;
    };
  }, [profile.resumes]);
  const found = useMemo(
    () =>
      oldContacts(records, profile.resumes.map((r) => materializeResume(r, profile.resumes)), (record) => {
        const used = versionUsed(record, profile.resumes, versions);
        return used?.state === 'changed' || used?.state === 'deleted' ? used.then : null;
      }),
    [records, profile.resumes, versions],
  );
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
