// An e-mail about one application, drafted from its record; the person changes it and sends it from their own mail app.
import { useId, useMemo, useState } from 'react';
import { refereeBrief, resumeOfRecord } from '../../../../src/letters';
import { materializeResume, type Profile } from '../../../../src/schema';
import { oldContacts } from '../../../../src/tracker/oldContact';
import { resumeFullName } from '../../../../src/templates';
import { MESSAGE_KINDS, draftMessage, mailLink, messageFor, type MessageKind } from '../../../../src/tracker/messages';
import { wallClock } from '../../../../src/tracker/events';
import { withTimes } from '../../../../src/tracker/freeTimes';
import { FreeTimes } from '../../../../src/ui/FreeTimes';
import { useMT } from '../i18n';
import type { ApplicationRecord } from '../store/appStateStore';
import type { ToastMessage } from '../ui';
import { localDate } from './model/dates';

export interface MessageSectionProps {
  record: ApplicationRecord;
  records: readonly ApplicationRecord[];
  profile: Profile;
  showToast: (toast: Omit<ToastMessage, 'id'>) => void;
  now: () => number;
  timeZone: string;
}

export function MessageSection(props: MessageSectionProps) {
  const t = useMT();
  const [opened, setOpened] = useState(false);
  return (
    <details className="rt-section" onToggle={(e) => e.currentTarget.open && setOpened(true)}>
      <summary className="rt-section__title">{t('msg.title')}</summary>
      {opened ? <Body {...props} /> : null}
    </details>
  );
}

function Body({ record, records, profile, showToast, now, timeZone }: MessageSectionProps) {
  const t = useMT();
  const ids = useId();
  const today = localDate(now(), timeZone);
  const [wall] = useState(() => wallClock(now()));
  const resume = useMemo(() => resumeOfRecord(profile, record), [profile, record]);
  // The form still has a number or an address that no longer reaches them: that goes first.
  const moved = useMemo(() => oldContacts([record], profile.resumes.map((r) => materializeResume(r, profile.resumes))).length > 0, [record, profile.resumes]);
  const suggested = moved ? 'newContact' : messageFor(record, today);
  const [kind, setKind] = useState<MessageKind>(suggested ?? 'followUp');
  const [language, setLanguage] = useState<'zh' | 'en'>(resume && !resume.locale.startsWith('zh') ? 'en' : 'zh');
  const named = profile.resumes.find((r) => r.locale.startsWith(language)) ?? resume;
  const contacts = record.people?.contacts ?? [];
  const [toId, setToId] = useState(contacts[0]?.id ?? '');
  const person = contacts.find((c) => c.id === toId);
  // In the resume of the letter's language, so that its sentences are too.
  const brief = useMemo(() => (kind === 'briefReferee' && named ? refereeBrief(materializeResume(named, profile.resumes), person?.name ?? '', record.job?.text ?? '') : undefined), [kind, named, profile.resumes, person?.name, record.job?.text]);
  const draft = useMemo(() => draftMessage(kind, { record, name: named ? resumeFullName(named) : '', language, today, to: person?.name ?? '', ...(resume ? { contact: resume.contact } : {}), ...(brief ? { brief } : {}) }), [kind, record, named, resume, language, today, person?.name, brief]);
  const key = `${kind}:${language}:${toId}`;
  const [edits, setEdits] = useState<{ of: string; subject?: string; body?: string }>({ of: '' });
  const own = edits.of === key ? edits : { of: key };
  const subject = own.subject ?? draft.subject;
  const body = own.body ?? draft.body;
  const link = mailLink(person?.email ?? '', subject, body);
  return (
    <div className="m-sheet-stack">
      <p className="m-help">{t('msg.lead')}</p>
      <div className="m-field">
        <label className="m-label" htmlFor={`${ids}-kind`}>
          {t('msg.kind')}
        </label>
        <select id={`${ids}-kind`} className="m-input" value={kind} onChange={(e) => setKind(e.target.value as MessageKind)}>
          {MESSAGE_KINDS.map((k) => (
            <option key={k} value={k}>
              {t(`msg.kind.${k}`)}
            </option>
          ))}
        </select>
        {suggested === kind ? <p className="m-help">{t('msg.suggested')}</p> : null}
      </div>
      <div className="m-field">
        <label className="m-label" htmlFor={`${ids}-lang`}>
          {t('msg.language')}
        </label>
        <select id={`${ids}-lang`} className="m-input" value={language} onChange={(e) => setLanguage(e.target.value as 'zh' | 'en')}>
          <option value="zh">{t('msg.zh')}</option>
          <option value="en">{t('msg.en')}</option>
        </select>
      </div>
      {contacts.length > 0 ? (
        <div className="m-field">
          <label className="m-label" htmlFor={`${ids}-to`}>
            {t('people.to')}
          </label>
          <select id={`${ids}-to`} className="m-input" value={toId} onChange={(e) => setToId(e.target.value)}>
            <option value="">{t('people.nobody')}</option>
            {contacts.map((p) => (
              <option key={p.id} value={p.id}>
                {[p.name, p.role, p.email].filter(Boolean).join(' · ') || '—'}
              </option>
            ))}
          </select>
        </div>
      ) : null}
      <div className="m-field">
        <label className="m-label" htmlFor={`${ids}-subject`}>
          {t('msg.subject')}
        </label>
        <input id={`${ids}-subject`} className="m-input" value={subject} onChange={(e) => setEdits({ ...own, subject: e.target.value })} />
      </div>
      <div className="m-field">
        <label className="m-label" htmlFor={`${ids}-body`}>
          {t('msg.body')}
        </label>
        <textarea id={`${ids}-body`} className="m-input m-textarea" rows={10} value={body} onChange={(e) => setEdits({ ...own, body: e.target.value })} />
      </div>
      {kind === 'availability' || kind === 'reschedule' ? (
        <FreeTimes
          records={records}
          wall={wall}
          letter={language}
          classes={{ box: 'm-sheet-stack', field: 'm-field', label: 'm-label', input: 'm-input', button: 'm-button m-button--wide', note: 'm-help', row: 'm-sheet-stack' }}
          onUse={(times) => setEdits({ ...own, body: withTimes(body, times, language) })}
        />
      ) : null}
      <button
        type="button"
        className="m-button m-button--primary m-button--wide"
        onClick={() =>
          void navigator.clipboard.writeText(body).then(
            () => showToast({ text: t('library.copied') }),
            () => showToast({ text: t('library.copyFailed') }),
          )
        }
      >
        {t('msg.copy')}
      </button>
      {link ? (
        <a className="m-button m-button--wide" href={link}>
          {t('msg.open')}
        </a>
      ) : null}
    </div>
  );
}
