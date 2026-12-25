// After an offer is taken: the other applications still open, each with a letter to copy and a way to mark it as given
// up. Shown only while there are any. Shared by the extension and the phone app.
import { useMemo, useState } from 'react';
import { useT } from '../i18n';
import { resumeOfRecord } from '../letters';
import type { Profile } from '../schema';
import { resumeFullName } from '../templates';
import { afterAccept, type StillOpen } from '../tracker/afterAccept';
import { draftMessage } from '../tracker/messages';
import type { ApplicationRecord } from '../tracker/schema';

const SHOWN = 6;

interface Props {
  records: readonly ApplicationRecord[];
  profile: Profile;
  /** A local YYYY-MM-DD. */
  today: string;
  classes: { box: string; title: string; note: string; list: string; button: string; row: string };
  onOpen: (recordId: string) => void;
  /** Mark these as withdrawn by the applicant, for a better offer. */
  onEnd: (recordIds: string[]) => void;
}

export function AfterAccept({ records, profile, today, classes: c, onOpen, onEnd }: Props) {
  const t = useT();
  const [said, setSaid] = useState<{ id: string; ok: boolean } | null>(null);
  const [all, setAll] = useState(false);
  const found = useMemo(() => afterAccept(records), [records]);
  if (!found) return null;
  const told = found.others.filter((o) => o.tell !== null);
  const wishes = found.others.filter((o) => o.tell === null);
  const copy = ({ record, tell }: StillOpen) => {
    if (!tell) return;
    const resume = resumeOfRecord(profile, record);
    const language = resume && !resume.locale.startsWith('zh') ? 'en' : 'zh';
    const named = profile.resumes.find((r) => r.locale.startsWith(language)) ?? resume;
    const { subject, body } = draftMessage(tell, { record, name: named ? resumeFullName(named) : '', language, today, to: record.people?.contacts[0]?.name ?? '' });
    navigator.clipboard.writeText(`${subject}\n\n${body}`).then(
      () => setSaid({ id: record.id, ok: true }),
      () => setSaid({ id: record.id, ok: false }),
    );
  };
  const nameOf = (r: ApplicationRecord) => r.company || r.host;
  return (
    <section className={c.box} aria-label={t('accepted.title')}>
      <h3 className={c.title}>{t('accepted.title')}</h3>
      <p className={c.note}>{t('accepted.lead', { name: nameOf(found.accepted) })}</p>
      <ul className={c.list}>
        {(all ? told : told.slice(0, SHOWN)).map((o) => (
          <li key={o.record.id}>
            <strong>{nameOf(o.record)}</strong> {o.record.position}
            <div className={c.row}>
              <button type="button" className={c.button} onClick={() => copy(o)}>
                {t(o.tell === 'decline' ? 'accepted.copyDecline' : 'accepted.copyWithdraw')}
              </button>
              <button type="button" className={c.button} onClick={() => onEnd([o.record.id])}>
                {t('accepted.end')}
              </button>
              <button type="button" className={c.button} onClick={() => onOpen(o.record.id)}>
                {t('accepted.open')}
              </button>
            </div>
            <span role="status" className={c.note}>
              {said?.id === o.record.id ? t(said.ok ? 'accepted.copied' : 'review.copyFailed') : ''}
            </span>
          </li>
        ))}
      </ul>
      {!all && told.length > SHOWN ? (
        <button type="button" className={c.button} onClick={() => setAll(true)}>
          {t('accepted.more', { n: told.length - SHOWN })}
        </button>
      ) : null}
      {wishes.length > 0 ? (
        <div className={c.row}>
          <span className={c.note}>{t('accepted.wishes', { n: wishes.length })}</span>
          <button type="button" className={c.button} onClick={() => onEnd(wishes.map((o) => o.record.id))}>
            {t('accepted.endWishes')}
          </button>
        </div>
      ) : null}
    </section>
  );
}
