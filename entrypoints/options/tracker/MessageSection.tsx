// An e-mail about one application: the draft its state calls for, or another, to change, copy or open in a mail app.
import { useMemo, useState } from 'react';
import { useT } from '../../../src/i18n';
import { refereeBrief, resumeOfRecord } from '../../../src/letters';
import { materializeResume, type Profile } from '../../../src/schema';
import { oldContacts } from '../../../src/tracker/oldContact';
import { resumeFullName } from '../../../src/templates';
import { MESSAGE_KINDS, draftMessage, mailLink, messageFor, wallClock, withTimes, type ApplicationRecord, type MessageKind } from '../../../src/tracker';
import { FreeTimes } from '../../../src/ui/FreeTimes';
import { Button, Field, Input, SelectInput, Textarea } from '../ui/controls';
import { useToast } from '../ui/Toast';

export function MessageSection({ record, records, profile }: { record: ApplicationRecord; records: readonly ApplicationRecord[]; profile: Profile }) {
  const t = useT();
  const toast = useToast();
  const [wall] = useState(() => wallClock());
  const today = wall.slice(0, 10);
  const resume = useMemo(() => resumeOfRecord(profile, record), [profile, record]);
  // The form still has a number or an address that no longer reaches them: that goes first.
  const moved = useMemo(() => oldContacts([record], profile.resumes.map((r) => materializeResume(r, profile.resumes))).length > 0, [record, profile.resumes]);
  const suggested = moved ? 'newContact' : messageFor(record, today);
  const [kind, setKind] = useState<MessageKind>(suggested ?? 'followUp');
  const [language, setLanguage] = useState<'zh' | 'en'>(resume && !resume.locale.startsWith('zh') ? 'en' : 'zh');
  // The name as the resume in that language has it.
  const named = profile.resumes.find((r) => r.locale.startsWith(language)) ?? resume;
  const contacts = record.people?.contacts ?? [];
  const [toId, setToId] = useState(contacts[0]?.id ?? '');
  const person = contacts.find((c) => c.id === toId);
  // In the resume of the letter's language, so that its sentences are too.
  const brief = useMemo(() => (kind === 'briefReferee' && named ? refereeBrief(materializeResume(named, profile.resumes), person?.name ?? '', record.job?.text ?? '') : undefined), [kind, named, profile.resumes, person?.name, record.job?.text]);
  const draft = useMemo(() => draftMessage(kind, { record, name: named ? resumeFullName(named) : '', language, today, to: person?.name ?? '', ...(resume ? { contact: resume.contact } : {}), ...(brief ? { brief } : {}) }), [kind, record, named, resume, language, today, person?.name, brief]);
  const [edits, setEdits] = useState<{ of: string; subject?: string; body?: string }>({ of: '' });
  const key = `${kind}:${language}:${toId}`;
  const own = edits.of === key ? edits : { of: key };
  const subject = own.subject ?? draft.subject;
  const body = own.body ?? draft.body;
  const link = mailLink(person?.email ?? '', subject, body);
  const copy = () =>
    navigator.clipboard.writeText(body).then(
      () => toast.push({ text: t('library.copied') }),
      () => toast.push({ text: t('library.copyFailed'), danger: true }),
    );
  return (
    <div className="raf-form-stack">
      <p className="raf-caption">{t('msg.lead')}</p>
      <div className="raf-pair">
        <Field label={t('msg.kind')} help={suggested === kind ? t('msg.suggested') : undefined}>
          {(c) => (
            <SelectInput {...c} value={kind} onChange={(e) => setKind(e.target.value as MessageKind)}>
              {MESSAGE_KINDS.map((k) => (
                <option key={k} value={k}>
                  {t(`msg.kind.${k}`)}
                </option>
              ))}
            </SelectInput>
          )}
        </Field>
        <Field label={t('msg.language')}>
          {(c) => (
            <SelectInput {...c} value={language} onChange={(e) => setLanguage(e.target.value as 'zh' | 'en')}>
              <option value="zh">{t('msg.zh')}</option>
              <option value="en">{t('msg.en')}</option>
            </SelectInput>
          )}
        </Field>
      </div>
      {contacts.length > 0 ? (
        <Field label={t('people.to')}>
          {(c) => (
            <SelectInput {...c} value={toId} onChange={(e) => setToId(e.target.value)}>
              <option value="">{t('people.nobody')}</option>
              {contacts.map((p) => (
                <option key={p.id} value={p.id}>
                  {[p.name, p.role, p.email].filter(Boolean).join(' · ') || '—'}
                </option>
              ))}
            </SelectInput>
          )}
        </Field>
      ) : null}
      <Field label={t('msg.subject')}>{(c) => <Input {...c} value={subject} onChange={(e) => setEdits({ ...own, subject: e.target.value })} />}</Field>
      <Field label={t('msg.body')}>{(c) => <Textarea {...c} rows={10} value={body} onChange={(e) => setEdits({ ...own, body: e.target.value })} />}</Field>
      {kind === 'availability' || kind === 'reschedule' ? (
        <FreeTimes
          records={records}
          wall={wall}
          letter={language}
          classes={{ box: 'raf-form-stack', field: 'raf-field', label: 'raf-field__label', input: 'raf-input', button: 'raf-btn', note: 'raf-field__help', row: 'raf-pair' }}
          onUse={(times) => setEdits({ ...own, body: withTimes(body, times, language) })}
        />
      ) : null}
      <div className="raf-row">
        <Button icon="copy" onClick={() => void copy()}>
          {t('msg.copy')}
        </Button>
        {link ? (
          <a className="raf-btn" href={link}>
            {t('msg.open')}
          </a>
        ) : null}
      </div>
    </div>
  );
}
