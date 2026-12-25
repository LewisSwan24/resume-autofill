// "Send your resume to hr@…, subject: name + school + role": the e-mail made ready, for the applicant to look over and
// send themselves. Nothing shows for a job that does not ask for one. Shared by the extension and the phone app.
import { useId, useMemo, useState } from 'react';
import { useT } from '../i18n';
import { draftEmail, emailAsked, resumeOfRecord } from '../letters';
import type { Profile } from '../schema';
import { mailLink } from '../tracker/messages';
import type { ApplicationRecord } from '../tracker/schema';

interface Props {
  record: ApplicationRecord;
  profile: Profile;
  classes: { box?: string; label?: string; input: string; button: string; note?: string; row?: string };
  onSay: (text: string) => void;
  /** Marks it as applied. Absent once it is. */
  onSent?: (() => void) | undefined;
}

export function EmailApply({ record, profile, classes, onSay, onSent }: Props) {
  const t = useT();
  const id = useId();
  const asked = useMemo(() => emailAsked(record.job?.text ?? ''), [record.job?.text]);
  const resume = useMemo(() => resumeOfRecord(profile, record, record.letter?.resumeId), [profile, record]);
  const draft = useMemo(() => (asked && resume ? draftEmail(asked, resume, record, record.letter?.text ?? '') : null), [asked, resume, record]);
  const [own, setOwn] = useState<string | null>(null);
  if (!asked || !draft) return null;
  const subject = own ?? draft.subject;
  // A long letter is cut by some mail apps, so the link then opens with a line to paste over.
  const link = mailLink(draft.to, subject, draft.body) ?? mailLink(draft.to, subject, '');
  const copy = (text: string) =>
    navigator.clipboard.writeText(text).then(
      () => onSay(t('library.copied')),
      () => onSay(t('library.copyFailed')),
    );
  return (
    <section className={classes.box} aria-label={t('emailApply.title')}>
      <p className={classes.label}>{t('emailApply.title')}</p>
      <p className={classes.note}>{t('emailApply.to', { to: draft.to })}</p>
      <label className={classes.label} htmlFor={id}>
        {t('emailApply.subject')}
      </label>
      <input id={id} className={classes.input} value={subject} maxLength={200} onChange={(e) => setOwn(e.target.value)} />
      <p className={classes.note}>{asked.said ? t('emailApply.said', { said: asked.said }) : t('emailApply.notSaid')}</p>
      <p className={classes.note}>{t('emailApply.attach', { name: `${draft.file}.pdf` })}</p>
      <div className={classes.row}>
        {link ? (
          <a className={classes.button} href={link}>
            {t('emailApply.open')}
          </a>
        ) : null}
        <button type="button" className={classes.button} onClick={() => void copy(subject)}>
          {t('emailApply.copySubject')}
        </button>
        <button type="button" className={classes.button} onClick={() => void copy(draft.body)}>
          {t(record.letter?.text ? 'letter.copy' : 'emailApply.copyBody')}
        </button>
        <button type="button" className={classes.button} onClick={() => void copy(draft.file)}>
          {t('emailApply.copyFile')}
        </button>
        {onSent ? (
          <button type="button" className={classes.button} onClick={onSent}>
            {t('emailApply.sent')}
          </button>
        ) : null}
      </div>
    </section>
  );
}
