// Paste an invitation and it becomes a date on the right application. What was read is shown in boxes to correct first.
import { useMemo, useRef, useState } from 'react';
import { useLanguage, useT } from '../../../src/i18n';
import { EVENT_KINDS, calendarToText, changeFor, newsIn, eventMeant, eventOf, hasRecordCode, invitationFile, isCalendarText, movedTo, readInvitation, recordKey, recordsNamed, thereOf, wallClock, zoneOf, type ApplicationEvent, type ApplicationOutcome, type ApplicationRecord, type ApplicationStatus, type EventKind } from '../../../src/tracker';
import { RecordFound } from '../../../src/ui/RecordFound';
import { ZonePick } from '../../../src/ui/ZonePick';
import { Button, Checkbox, Field, Input, Notice, SelectInput, Textarea } from '../ui/controls';
import { AGENDA_KEY, OUTCOME_KEY, STATUS_KEY, formatDay, nameOf } from './labels';

interface Props {
  records: readonly ApplicationRecord[];
  onSave: (record: ApplicationRecord, event: ApplicationEvent) => void;
  /** The text says the application was received, turned down or met with an offer. */
  onChange: (record: ApplicationRecord, change: { status: ApplicationStatus; outcome?: ApplicationOutcome }) => void;
  /** The appointment was called off. */
  onCancel: (record: ApplicationRecord, event: ApplicationEvent) => void;
  /** An application sent from another device. */
  onTake: (got: ApplicationRecord) => void;
  onClose: () => void;
}

const MIN_TEXT = 6;

export function InvitationCard({ records, onSave, onChange, onCancel, onTake, onClose }: Props) {
  const t = useT();
  const [now] = useState(() => Date.now());
  const language = useLanguage();
  const [text, setText] = useState('');
  /** The day a saved e-mail was sent: "tomorrow" in it counts from there. */
  const [sentOn, setSentOn] = useState<string | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [keep, setKeep] = useState(true);
  const [edits, setEdits] = useState<Partial<ApplicationEvent>>({});
  const invitation = useMemo(() => (text.trim().length >= MIN_TEXT ? readInvitation(text, sentOn ?? wallClock().slice(0, 10)) : null), [text, sentOn]);
  const named = useMemo(() => (invitation ? recordsNamed(records, text) : []), [invitation, records, text]);
  const recordId = chosen ?? named[0]?.id ?? '';
  const record = records.find((r) => r.id === recordId);
  const old = invitation && record ? eventMeant(record.events, invitation, wallClock().slice(0, 10)) : null;
  const plain = invitation ? eventOf(invitation, text, 'new', keep) : null;
  const event = plain ? { ...(old && invitation?.change === 'moved' ? movedTo(old, plain) : plain), ...edits } : null;
  const news = useMemo(() => (text.trim().length >= MIN_TEXT ? newsIn(text) : null), [text]);
  const change = news && record ? changeFor(news, record) : null;
  // A letter that only says no, or thanks, asks for no date.
  const dated = invitation !== null && (invitation.date !== null || invitation.change !== null || news === null);
  const cancelled = invitation?.change === 'cancelled';
  const file = useRef<HTMLInputElement>(null);
  const [badFile, setBadFile] = useState(false);
  /** Pasted or from a file; a calendar file is put into words first. */
  const take = (raw: string, sent: string | null = null) => {
    setSentOn(sent);
    const words = isCalendarText(raw) ? calendarToText(raw) : raw;
    setBadFile(words === null);
    setText((words ?? '').slice(0, 20_000));
    setEdits({});
    setChosen(null);
  };
  const set = (change: Partial<ApplicationEvent>) => setEdits((e) => ({ ...e, ...change }));
  const rest = records.filter((r) => !named.includes(r) && r.status !== 'closed');

  // An application on its way from another device, and no message from an employer.
  if (hasRecordCode(text)) {
    return (
      <div className="raf-tracker-add raf-form-stack">
        <RecordFound
          text={text}
          now={now}
          mineFor={(url) => records.find((r) => recordKey(r.url) === recordKey(url))}
          classes={{ box: 'raf-form-stack', button: 'raf-btn raf-btn--primary', note: 'raf-caption' }}
          onTake={onTake}
        />
        <div className="raf-row">
          <Button onClick={() => take('')}>{t('common.cancel')}</Button>
        </div>
      </div>
    );
  }
  return (
    <form
      className="raf-tracker-add raf-form-stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (!record || !event?.date || cancelled || !dated) return;
        const { time, minutes, there, ...plain } = event;
        onSave(record, { ...plain, id: old && invitation?.change === 'moved' ? old.id : crypto.randomUUID(), title: plain.title.trim(), place: plain.place.trim(), ...(time ? { time, minutes: minutes ?? 60, ...(there ? { there } : {}) } : {}) });
      }}
    >
      <p className="raf-caption">{t('invite.lead')}</p>
      <Field label={t('invite.text')}>
        {(c) => (
          <Textarea
            {...c}
            autoFocus
            rows={6}
            value={text}
            onChange={(e) => take(e.target.value, e.target.value ? sentOn : null)}
          />
        )}
      </Field>
      <input
        ref={file}
        type="file"
        accept=".ics,.eml,text/calendar,message/rfc822"
        hidden
        onChange={(e) => {
          const picked = e.target.files?.[0];
          e.target.value = '';
          void picked?.arrayBuffer().then(
            (data) => {
              const got = invitationFile(new Uint8Array(data));
              if (got) take(got.text, got.sent);
              else setBadFile(true);
            },
            () => setBadFile(true),
          );
        }}
      />
      <div className="raf-row">
        <Button icon="upload" onClick={() => file.current?.click()}>
          {t('invite.file')}
        </Button>
      </div>
      {records.length === 0 && (invitation || news) ? <Notice>{t('invite.noRecord')}</Notice> : null}
      {badFile ? <Notice tone="danger">{t('invite.badFile')}</Notice> : null}
      {news && records.length > 0 ? (
        <Notice
          action={
            change && record ? (
              <Button
                onClick={() => {
                  onChange(record, change);
                  onClose();
                }}
              >
                {t('news.mark', { status: t(change.outcome ? OUTCOME_KEY[change.outcome] : STATUS_KEY[change.status]) })}
              </Button>
            ) : undefined
          }
        >
          {t(`news.${news}`)} {record ? (change ? [nameOf(record), record.position].filter(Boolean).join(' · ') : t('news.already')) : t('news.choose')}
        </Notice>
      ) : null}
      {invitation && event && dated && records.length > 0 ? (
        <>
          <Field label={t('invite.for')}>
            {(c) => (
              <SelectInput {...c} value={recordId} onChange={(e) => setChosen(e.target.value)}>
                <option value="">{t('invite.choose')}</option>
                {named.length > 0 ? (
                  <optgroup label={t('invite.named')}>
                    {named.map((r) => (
                      <option key={r.id} value={r.id}>
                        {[nameOf(r), r.position].filter(Boolean).join(' · ')}
                      </option>
                    ))}
                  </optgroup>
                ) : null}
                {rest.map((r) => (
                  <option key={r.id} value={r.id}>
                    {[nameOf(r), r.position].filter(Boolean).join(' · ')}
                  </option>
                ))}
              </SelectInput>
            )}
          </Field>
          {invitation.change && record ? (
            <Notice
              action={
                cancelled && old ? (
                  <Button
                    onClick={() => {
                      onCancel(record, old);
                      onClose();
                    }}
                  >
                    {t('invite.cancel.do')}
                  </Button>
                ) : undefined
              }
            >
              {t(cancelled ? (old ? 'invite.cancel.found' : 'invite.cancel.none') : old ? 'invite.moved.found' : 'invite.moved.none', { what: old ? [old.title || t(AGENDA_KEY[old.kind]), formatDay(old.date, language), old.time ?? ''].filter(Boolean).join(' ') : '' })}
            </Notice>
          ) : null}
          {cancelled ? null : (
            <>
          <div className="raf-pair raf-pair--3">
            <Field label={t('tracker.event.kind')}>
              {(c) => (
                <SelectInput {...c} value={event.kind} onChange={(e) => set({ kind: e.target.value as EventKind })}>
                  {EVENT_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {t(AGENDA_KEY[k])}
                    </option>
                  ))}
                </SelectInput>
              )}
            </Field>
            <Field label={t('tracker.event.date')} help={event.date ? undefined : t('invite.noDate')}>
              {(c) => <Input {...c} type="date" value={event.date} onChange={(e) => set({ date: e.target.value, there: undefined })} />}
            </Field>
            <Field label={t('tracker.event.time')}>{(c) => <Input {...c} type="time" value={event.time ?? ''} onChange={(e) => set({ time: e.target.value || undefined, there: undefined })} />}</Field>
          </div>
          <div className="raf-pair">
            <Field label={t('tracker.event.title')}>{(c) => <Input {...c} maxLength={80} value={event.title} onChange={(e) => set({ title: e.target.value })} />}</Field>
            <Field label={t('tracker.event.place')}>{(c) => <Input {...c} maxLength={500} value={event.place} onChange={(e) => set({ place: e.target.value })} />}</Field>
          </div>
          {invitation.isDeadline ? <Notice>{t('invite.deadline')}</Notice> : null}
          {invitation.unsure ? <Notice>{t('invite.unsure')}</Notice> : null}
          {event.there ? (
            <p className="raf-caption">{t('zone.there', { time: thereOf(event, language) ?? '' })}</p>
          ) : invitation.zone ? (
            <>
              <Notice>{t('invite.zone', { zone: invitation.zone })}</Notice>
              <ZonePick
                date={event.date}
                time={event.time}
                guess={zoneOf(invitation.zone)}
                classes={{ box: 'raf-form-stack', select: 'raf-input', button: 'raf-btn', note: 'raf-caption', label: 'raf-caption' }}
                onUse={set}
              />
            </>
          ) : null}
          {invitation.others.length > 0 ? (
            <div className="raf-row">
              <span className="raf-caption">{t('invite.others')}</span>
              {invitation.others.map((o) => (
                <Button key={`${o.date}${o.time}`} onClick={() => set({ date: o.date, time: o.time ?? undefined, there: undefined })}>
                  {formatDay(o.date, language)} {o.time ?? ''}
                </Button>
              ))}
            </div>
          ) : null}
          <Checkbox label={t('invite.keep')} checked={keep} onChange={setKeep} />
            </>
          )}
        </>
      ) : null}
      <div className="raf-row">
        <Button type="submit" variant="primary" disabled={!record || !event?.date || cancelled || !dated}>
          {t(old && invitation?.change === 'moved' ? 'invite.move' : 'invite.save')}
        </Button>
        <Button onClick={onClose}>{t('common.cancel')}</Button>
      </div>
    </form>
  );
}
