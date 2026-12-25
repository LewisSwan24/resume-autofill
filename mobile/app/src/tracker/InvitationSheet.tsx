// Paste an invitation on the phone: the text is read here, the applicant picks the application, and the usual date sheet
// opens filled in, to check and save.
import { useId, useMemo, useRef, useState } from 'react';
import { invitationFile } from '../../../../src/tracker/eml';
import { calendarToText, isCalendarText } from '../../../../src/tracker/calendarFile';
import { eventMeant, eventOf, movedTo, readInvitation, recordsNamed, type Invitation } from '../../../../src/tracker/invitation';
import { changeFor, newsIn } from '../../../../src/tracker/news';
import type { ApplicationEvent, ApplicationOutcome, ApplicationStatus } from '../../../../src/tracker/schema';
import { useLanguage } from '../../../../src/i18n';
import { thereOf, zoneOf } from '../../../../src/tracker/zones';
import { hasRecordCode } from '../../../../src/tracker/recordCode';
import { RecordFound } from '../../../../src/ui/RecordFound';
import { ZonePick } from '../../../../src/ui/ZonePick';
import { Notice } from '../dialogs';
import { Icon } from '../Icon';
import { useMT } from '../i18n';
import type { ApplicationRecord } from '../store/appStateStore';
import { Sheet } from '../ui';
import { localDate } from './model/dates';
import { displayName, recordKey } from './model/records';

export interface InvitationSheetProps {
  open: boolean;
  records: readonly ApplicationRecord[];
  now: number;
  timeZone: string;
  /** Text shared to the app, already in the box. */
  shared?: string | undefined;
  onRead: (record: ApplicationRecord, event: ApplicationEvent) => void;
  /** The text says the application was received, turned down or met with an offer. */
  onChange: (record: ApplicationRecord, change: { status: ApplicationStatus; outcome?: ApplicationOutcome }) => void;
  /** The appointment was called off. */
  onCancel: (record: ApplicationRecord, event: ApplicationEvent) => void;
  /** An application sent from another device. */
  onTake: (got: ApplicationRecord) => void;
  onClose: () => void;
}

const MIN_TEXT = 6;
const newId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `e-${Date.now().toString(36)}`);

export function InvitationSheet(props: InvitationSheetProps) {
  const t = useMT();
  return (
    <Sheet open={props.open} title={t('invite.open')} onClose={props.onClose}>
      {props.open ? <Body {...props} /> : null}
    </Sheet>
  );
}

function Body({ records, now, timeZone, shared = '', onRead, onChange, onCancel, onTake }: InvitationSheetProps) {
  const t = useMT();
  const ids = useId();
  const [text, setText] = useState(shared);
  const file = useRef<HTMLInputElement>(null);
  const [badFile, setBadFile] = useState(false);
  /** The day a saved e-mail was sent: "tomorrow" in it counts from there. */
  const [sentOn, setSentOn] = useState<string | null>(null);
  const take = (raw: string, sent: string | null = null) => {
    setSentOn(sent);
    const words = isCalendarText(raw) ? calendarToText(raw) : raw;
    setBadFile(words === null);
    setText((words ?? '').slice(0, 20_000));
    setChosen(null);
    setMoved(null);
  };
  const [chosen, setChosen] = useState<string | null>(null);
  const [keep, setKeep] = useState(true);
  /** Put on this phone's clock. */
  const [moved, setMoved] = useState<Pick<ApplicationEvent, 'date' | 'time' | 'there'> | null>(null);
  const language = useLanguage();
  const invitation: Invitation | null = useMemo(() => (text.trim().length >= MIN_TEXT ? readInvitation(text, sentOn ?? localDate(now, timeZone)) : null), [text, now, timeZone, sentOn]);
  const named = useMemo(() => (invitation ? recordsNamed(records, text) : []), [invitation, records, text]);
  if (hasRecordCode(text)) {
    return (
      <div className="m-sheet-stack">
        <RecordFound
          text={text}
          now={now}
          mineFor={(url) => records.find((r) => recordKey(r.url) === recordKey(url))}
          classes={{ box: 'm-sheet-stack', button: 'm-button m-button--primary m-button--wide', note: 'm-help' }}
          onTake={onTake}
        />
        <button type="button" className="m-button m-button--wide" onClick={() => take('')}>
          {t('common.cancel')}
        </button>
      </div>
    );
  }
  const recordId = chosen ?? named[0]?.id ?? '';
  const record = records.find((r) => r.id === recordId);
  const news = text.trim().length >= MIN_TEXT ? newsIn(text) : null;
  const change = news && record ? changeFor(news, record) : null;
  const old = invitation && record ? eventMeant(record.events, invitation, localDate(now, timeZone)) : null;
  const cancelled = invitation?.change === 'cancelled';
  // A letter that only says no, or thanks, asks for no date.
  const dated = invitation !== null && (invitation.date !== null || invitation.change !== null || news === null);
  const rest = records.filter((r) => !named.includes(r) && r.status !== 'closed');
  const nameOf = (r: ApplicationRecord) => [displayName(r), r.position].filter(Boolean).join(' · ');

  return (
    <form
      className="m-sheet-stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (!record || !invitation || cancelled || !dated) return;
        const read = eventOf(invitation, text, newId(), keep);
        onRead(record, { ...(old && invitation.change === 'moved' ? movedTo(old, read) : read), ...(moved ?? {}) });
      }}
    >
      <p className="m-help">{t('invite.lead')}</p>
      <div className="m-field">
        <label className="m-label" htmlFor={`${ids}-text`}>
          {t('invite.text')}
        </label>
        <textarea
          id={`${ids}-text`}
          className="m-input m-textarea"
          rows={6}
          value={text}
          onChange={(e) => take(e.target.value, e.target.value ? sentOn : null)}
        />
      </div>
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
      <button type="button" className="m-button m-button--wide" onClick={() => file.current?.click()}>
        <Icon name="upload" />
        <span>{t('invite.file')}</span>
      </button>
      {records.length === 0 && (invitation || news) ? <Notice tone="warning">{t('invite.noRecord')}</Notice> : null}
      {badFile ? <Notice tone="warning">{t('invite.badFile')}</Notice> : null}
      {news && records.length > 0 ? (
        <div className="m-card m-card--padded m-sheet-stack">
          <p>
            {t(`news.${news}`)} {record ? (change ? nameOf(record) : t('news.already')) : t('news.choose')}
          </p>
          {change && record ? (
            <button type="button" className="m-button m-button--wide" onClick={() => onChange(record, change)}>
              {t('news.mark', { status: t(change.outcome ? `options.tracker.outcome.${change.outcome}` : `m.status.${change.status}`) })}
            </button>
          ) : null}
        </div>
      ) : null}
      {invitation && dated && records.length > 0 ? (
        <>
          <p className="m-row__name" role="status">
            {[invitation.title || t(`tracker.kind.${invitation.kind}`), moved?.date ?? invitation.date ?? '', moved?.time ?? invitation.time ?? ''].filter(Boolean).join(' · ')}
          </p>
          {invitation.date ? null : <Notice tone="warning">{t('invite.noDate')}</Notice>}
          {invitation.isDeadline ? <Notice tone="warning">{t('invite.deadline')}</Notice> : null}
          {invitation.unsure ? <Notice tone="warning">{t('invite.unsure')}</Notice> : null}
          {moved ? (
            <p className="m-help">{t('zone.there', { time: thereOf(moved, language) ?? '' })}</p>
          ) : invitation.zone ? (
            <>
              <Notice tone="warning">{t('invite.zone', { zone: invitation.zone })}</Notice>
              <ZonePick
                date={invitation.date ?? ''}
                time={invitation.time ?? undefined}
                guess={zoneOf(invitation.zone)}
                classes={{ box: 'm-field', label: 'm-label', select: 'm-input', button: 'm-button m-button--small', note: 'm-help' }}
                onUse={setMoved}
              />
            </>
          ) : null}
          <div className="m-field">
            <label className="m-label" htmlFor={`${ids}-record`}>
              {t('invite.for')}
            </label>
            <select id={`${ids}-record`} className="m-input" value={recordId} onChange={(e) => setChosen(e.target.value)}>
              <option value="">{t('invite.choose')}</option>
              {[...named, ...rest].map((r) => (
                <option key={r.id} value={r.id}>
                  {nameOf(r)}
                </option>
              ))}
            </select>
          </div>
          {invitation.change && record ? (
            <Notice tone="warning">
              {t(cancelled ? (old ? 'invite.cancel.found' : 'invite.cancel.none') : old ? 'invite.moved.found' : 'invite.moved.none', { what: old ? [old.title || t(`tracker.kind.${old.kind}`), old.date, old.time ?? ''].filter(Boolean).join(' ') : '' })}
            </Notice>
          ) : null}
          {cancelled && old && record ? (
            <button type="button" className="m-button m-button--wide" onClick={() => onCancel(record, old)}>
              {t('invite.cancel.do')}
            </button>
          ) : null}
          <label className="m-check">
            <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} />
            <span>{t('invite.keep')}</span>
          </label>
        </>
      ) : null}
      <button type="submit" className="m-button m-button--primary m-button--wide" disabled={!record || !invitation || cancelled || !dated}>
        <Icon name="arrow-right" />
        <span>{t('m.invite.next')}</span>
      </button>
    </form>
  );
}
