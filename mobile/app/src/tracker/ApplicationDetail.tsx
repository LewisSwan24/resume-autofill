// One application: open the page, status, company, position, deadline, reminder, notes, fill history,
// pin and delete. Text fields autosave 500 ms after the last keystroke, on blur, when the screen goes (back, tab
// change) and when the app is paused. History shows counts only, never what was filled in.
import { batchOf } from '../../../../src/tracker/batch';
import { hasEnded } from '../../../../src/tracker/ending';
import { EndingFields } from '../../../../src/ui/EndingFields';
import { ViaFields } from '../../../../src/ui/ViaFields';
import { CompanyLimit } from '../../../../src/ui/CompanyLimit';
import { RecordQr } from '../../../../src/ui/RecordQr';
import { JobAsks } from '../../../../src/ui/JobAsks';
import type { AnswerValue } from '../../../../src/tailor/answerAsked';
import { withTask } from '../../../../src/tracker/tasks';
import { SentCopyView } from '../../../../src/ui/SentCopyView';
import { EmailApply } from '../../../../src/ui/EmailApply';
import { CriteriaCard, hasCriteria } from '../../../../src/ui/CriteriaCard';
import { SentVersion } from '../../../../src/ui/SentVersion';
import type { ResumeVersion } from '../../../../src/storage/versions';
import { withoutReach } from '../../../../src/tracker/sent';
import { PackCard } from '../../../../src/ui/PackCard';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { resumeOfRecord } from '../../../../src/letters/recordResume';
import { useLanguage } from '../../../../src/i18n';
import type { SavedAnswer } from '../../../../src/library';
import type { Profile } from '../../../../src/schema';
import type { SaveDocument } from '../settings/ExportSheet';
import { Notice } from '../dialogs';
import { Icon } from '../Icon';
import { useMT } from '../i18n';
import type { RemindersPlugin } from '../native/reminders';
import { LanguageTag } from '../ResumeSwitcher';
import type { AppState, ApplicationRecord, ApplicationStatus, Deadline } from '../store/appStateStore';
import { IconButton, Sheet, SheetAction, type ToastMessage } from '../ui';
import { DeadlineSheet } from './DeadlineSheet';
import { EventsSection } from './EventsSection';
import { InterviewSection } from './InterviewSection';
import { JobSection } from './JobSection';
import { LetterSection } from './LetterSection';
import { MessageSection } from './MessageSection';
import { OfferSection } from './OfferSection';
import { PeopleSection } from './PeopleSection';
import { TasksSection } from './TasksSection';
import { CompanySection } from './CompanySection';
import { PageSection } from './PageSection';
import { defaultTimeZone, formatDate, formatDateTime, localDate } from './model/dates';
import { deleteRecord, displayName, editRecord, restoreRecord, setDeadline, setEnding, setRemind, setSent, setStar, setStatus, setTags, setTasks, setVia } from './model/records';
import { StatusPicker } from './StatusPicker';
import { useNotificationPermission } from './useNotificationPermission';
import './tracker.css';

export const DETAIL_SAVE_MS = 500;

export interface ApplicationDetailProps {
  id: string;
  appState: AppState;
  updateAppState: (change: (s: AppState) => AppState) => Promise<boolean>;
  profile: Profile | null;
  reminders: RemindersPlugin | null;
  onBack: () => void;
  onOpenPage: (record: ApplicationRecord) => void;
  /** Another record of the list. */
  onOpenOther?: ((id: string) => void) | undefined;
  /** The list of people, at those of one company. */
  onPeople?: ((company: string) => void) | undefined;
  onMissing: () => void;
  onPin?: (record: ApplicationRecord) => void;
  showToast: (toast: Omit<ToastMessage, 'id'>) => void;
  /** The system's save dialog, for a letter as a Word file. */
  saveDocument?: SaveDocument | undefined;
  /** A stored attachment, for the files of an application saved together. */
  readFile?: ((id: string) => Promise<{ info: { name: string; type: string }; bytes: Uint8Array } | null>) | undefined;
  /** One answer about the applicant, for the resume. */
  onAnswer?: ((resumeId: string, path: string, value: AnswerValue) => void) | undefined;
  /** profile.answerLibrary changed: an answer to a common question was written here. */
  onAnswerLibrary?: ((list: SavedAnswer[]) => void) | undefined;
  /** The earlier versions of the resumes kept on this phone. */
  loadVersions?: (() => Promise<readonly ResumeVersion[]>) | undefined;
  now?: () => number;
  timeZone?: string;
}

export function ApplicationDetail(props: ApplicationDetailProps) {
  const record = props.appState.applications.find((r) => r.id === props.id) ?? null;
  const gone = useRef(false);
  const onMissing = useRef(props.onMissing);
  onMissing.current = props.onMissing;
  useEffect(() => {
    if (record || gone.current) return;
    gone.current = true;
    onMissing.current();
  }, [record]);
  if (!record) return null;
  return <DetailBody key={record.id} {...props} record={record} onDeleted={() => (gone.current = true)} />;
}

type Draft = { company: string; position: string; notes: string };
const FIELDS = ['company', 'position', 'notes'] as const;

function DetailBody({
  record,
  appState,
  updateAppState,
  profile,
  reminders,
  onBack,
  onOpenPage,
  onOpenOther,
  onPeople,
  onPin,
  showToast,
  saveDocument,
  readFile,
  onAnswerLibrary,
  onAnswer,
  loadVersions,
  now = Date.now,
  timeZone,
  onDeleted,
}: ApplicationDetailProps & { record: ApplicationRecord; onDeleted: () => void }) {
  const t = useMT();
  const language = useLanguage();
  const ids = useId();
  const zone = timeZone ?? defaultTimeZone();
  const [openedAt] = useState(() => now());
  const ownResume = useMemo(() => (profile ? resumeOfRecord(profile, record) : null), [profile, record]);
  const permission = useNotificationPermission(reminders);
  const [draft, setDraft] = useState<Draft>({ company: record.company, position: record.position, notes: record.notes });
  const [codeOpen, setCodeOpen] = useState(false);
  const [versionOpen, setVersionOpen] = useState(false);
  const [deadlineOpen, setDeadlineOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [announce, setAnnounce] = useState('');
  const [turningOn, setTurningOn] = useState(false);

  // ---- autosave of the text fields
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const recordRef = useRef(record);
  recordRef.current = record;
  const updateRef = useRef(updateAppState);
  updateRef.current = updateAppState;
  const nowRef = useRef(now);
  nowRef.current = now;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const deleted = useRef(false);
  /** Fields the person typed in since their last save. Only these are written; the others follow the record, which
   *  can change while the detail is mounted (the page opened from here sets a better company from its title). */
  const dirty = useRef(new Set<keyof Draft>());
  const toastRef = useRef(showToast);
  toastRef.current = showToast;
  const tRef = useRef(t);
  tRef.current = t;
  const saveFailed = useCallback(() => toastRef.current({ text: tRef.current('m.saveStateFailed') }), []);

  // A clean field shows what is stored now.
  const { company, position, notes } = record;
  useEffect(() => {
    const stored = { company, position, notes };
    setDraft((d) => {
      let next = d;
      for (const f of FIELDS) if (!dirty.current.has(f) && d[f] !== stored[f]) next = { ...next, [f]: stored[f] };
      return next;
    });
  }, [company, position, notes]);

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (deleted.current) return;
    const d = draftRef.current;
    const r = recordRef.current;
    const patch: Partial<Draft> = {};
    for (const f of dirty.current) if (d[f].trim() !== r[f]) patch[f] = d[f];
    const fields = [...dirty.current];
    dirty.current.clear();
    if (Object.keys(patch).length === 0) return;
    void updateRef.current((s) => editRecord(s, r.id, patch, nowRef.current())).then((ok) => {
      if (ok) return;
      saveFailed();
      // Rolled back: a field not typed in again since shows the stored value.
      const stored = recordRef.current;
      setDraft((cur) => {
        let next = cur;
        for (const f of fields) if (!dirty.current.has(f)) next = { ...next, [f]: stored[f] };
        return next;
      });
    });
  }, [saveFailed]);

  useEffect(() => {
    const onHidden = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      document.removeEventListener('visibilitychange', onHidden);
      flush(); // back, tab change, unmount
    };
  }, [flush]);

  const typed = (field: keyof Draft, value: string) => {
    dirty.current.add(field);
    setDraft((d) => ({ ...d, [field]: value }));
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, DETAIL_SAVE_MS);
  };

  // ---- the rest saves at once
  const at = now();
  const name = displayName(record);
  const open = record.status === 'wish' || record.status === 'filling';
  const insecure = record.url.startsWith('http:');

  useEffect(() => {
    if (record.remind) void permission.check();
    // only when the screen opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Save at once; a failed save rolls back on screen and says so. */
  const save = async (change: (s: AppState) => AppState): Promise<boolean> => {
    const ok = await updateAppState(change);
    if (!ok) saveFailed();
    return ok;
  };

  const changeStatus = async (status: ApplicationStatus) => {
    setAnnounce('');
    if (await save((s) => setStatus(s, record.id, status, now()))) {
      setAnnounce(t('m.app.statusChanged', { status: t(`m.status.${status}`) }));
    }
  };

  const saveDeadline = (deadline: Deadline | null) => {
    setDeadlineOpen(false);
    void save((s) => setDeadline(s, record.id, deadline, now()));
  };

  const toggleRemind = async (on: boolean) => {
    if (!on) {
      void save((s) => setRemind(s, record.id, false, now()));
      return;
    }
    if (turningOn) return;
    setTurningOn(true);
    const outcome = await permission.ensure();
    setTurningOn(false);
    if (outcome === 'granted') {
      void save((s) => {
        const next = setRemind(s, record.id, true, now());
        return next.reminders.defaultOn ? next : { ...next, reminders: { ...next.reminders, defaultOn: true } };
      });
    } else if (outcome === 'denied') {
      showToast({ text: t('m.perm.denied') });
    }
  };

  const remove = () => {
    flush();
    const { removed } = deleteRecord(appState, record.id);
    if (!removed) return;
    deleted.current = true;
    onDeleted();
    onBack();
    void updateAppState((s) => deleteRecord(s, record.id).state).then((ok) => {
      if (!ok) {
        saveFailed();
        return;
      }
      showToast({
        text: t('m.app.deleted', { name }),
        action: { label: t('options.undo'), onClick: () => void save((s) => restoreRecord(s, removed)) },
      });
    });
  };

  const copy = async () => {
    try {
      if (typeof navigator.clipboard?.writeText !== 'function') throw new Error('no clipboard');
      await navigator.clipboard.writeText(record.url);
      showToast({ text: t('m.recent.copied') });
    } catch {
      showToast({ text: t('m.recent.copyFailed') });
    }
  };

  const { time, dayBefore, dayOf } = appState.reminders;
  const remindWhen =
    dayBefore && dayOf
      ? t('m.app.remindWhen', { time })
      : dayBefore
        ? t('m.app.remindDayBefore', { time })
        : dayOf
          ? t('m.app.remindDayOf', { time })
          : t('m.app.remindDaysOff');
  const deadlineText = record.deadline
    ? `${formatDate(record.deadline.date, language, at, zone)}${record.deadline.time ? ` ${record.deadline.time}` : ''}`
    : t('m.deadline.none');
  const resumes = new Map((profile?.resumes ?? []).map((r) => [r.id, r]));

  return (
    <div className="m-page rt-detail">
      <header className="rt-detail__head">
        <IconButton
          icon="arrow-left"
          label={t('m.app.back')}
          onClick={() => {
            flush();
            onBack();
          }}
        />
        <div className="rt-detail__titles">
          <h1 className="m-title">{name}</h1>
          {record.position ? <p className="rt-detail__position">{record.position}</p> : null}
        </div>
        <IconButton icon={record.star ? 'star-fill' : 'star'} label={t(record.star ? 'mark.unstar' : 'mark.star')} onClick={() => void save((s) => setStar(s, record.id, !record.star, now()))} />
      </header>

      <button
        type="button"
        className="m-button m-button--primary m-button--wide rt-open"
        onClick={() => {
          flush();
          onOpenPage(record);
        }}
      >
        <Icon name="window" />
        <span>{t('m.app.open')}</span>
      </button>

      <div className="rt-link-row">
        <Icon name="link-45deg" />
        <span className="rt-link-row__host">{record.host}</span>
        <IconButton icon="three-dots" label={t('m.app.linkMore', { host: record.host })} onClick={() => setLinkOpen(true)} />
      </div>
      {insecure ? <Notice tone="warning">{t('m.paste.insecure')}</Notice> : null}

      <section className="rt-section">
        <h2 id={`${ids}-status`} className="rt-section__title">
          {t('m.status.label')}
        </h2>
        <StatusPicker mode="status" value={record.status} onChange={(status) => void changeStatus(status)} label={t('m.status.label')} />
        <p className="rt-muted" aria-live="polite">
          {announce}
        </p>
      </section>

      <div className="m-field">
        <label className="m-label" htmlFor={`${ids}-company`}>
          {t('m.app.company')}
        </label>
        <input
          id={`${ids}-company`}
          className="m-input"
          maxLength={80}
          value={draft.company}
          aria-describedby={record.companyGuessed ? `${ids}-guess` : undefined}
          onChange={(e) => typed('company', e.target.value)}
          onBlur={flush}
        />
        {record.companyGuessed ? (
          <p id={`${ids}-guess`} className="m-help">
            {t('m.app.companyGuess')}
          </p>
        ) : null}
      </div>
      <div className="m-field">
        <label className="m-label" htmlFor={`${ids}-position`}>
          {t('m.app.position')}
        </label>
        <input
          id={`${ids}-position`}
          className="m-input"
          maxLength={80}
          placeholder={t('m.app.positionHint')}
          value={draft.position}
          onChange={(e) => typed('position', e.target.value)}
          onBlur={flush}
        />
      </div>

      <div className="m-card">
        <button type="button" className="rt-setting" onClick={() => setDeadlineOpen(true)}>
          <Icon name="calendar-event" />
          <span className="rt-setting__text">
            <span>{t('m.deadline.label')}</span>
            <span className="rt-setting__value">{deadlineText}</span>
          </span>
          <Icon name="chevron-right" />
        </button>
      </div>

      <section className="rt-section">
        {record.deadline ? (
          <>
            <label className="rt-setting" htmlFor={`${ids}-remind`}>
              <Icon name="bell" />
              <span className="rt-setting__text">
                <span>{t('m.app.remind')}</span>
                <span className="rt-setting__value">{open ? remindWhen : t('m.app.remindDone')}</span>
              </span>
              <input
                id={`${ids}-remind`}
                className="rt-switch"
                type="checkbox"
                role="switch"
                aria-label={t('m.app.remind')}
                checked={record.remind && open}
                disabled={!open || turningOn}
                aria-busy={turningOn || undefined}
                onChange={(e) => void toggleRemind(e.target.checked)}
              />
            </label>
            {permission.off && open ? (
              <div className="m-sheet-stack">
                <Notice tone="warning" icon="bell-slash">
                  {t('m.app.remindOff')}
                </Notice>
                <button type="button" className="m-button" onClick={permission.openSettings}>
                  {t('m.remind.openSettings')}
                </button>
              </div>
            ) : null}
          </>
        ) : (
          <p className="rt-muted">{t('m.app.remindNeedsDeadline')}</p>
        )}
      </section>

      <EventsSection
        record={record}
        records={appState.applications}
        save={save}
        permission={permission}
        onDenied={() => showToast({ text: t('m.perm.denied') })}
        now={now}
        timeZone={zone}
      />

      <JobSection record={record} save={save} now={now} />
      <CompanyLimit records={appState.applications} company={record.company} text={record.job?.text ?? ''} except={record.id} now={openedAt} classes={{ box: 'rt-section', label: 'm-label', note: 'm-help' }} />
      {record.job?.text && ownResume ? (
        <details className="rt-section">
          <summary className="rt-section__title">{t('m.asks.title')}</summary>
          <JobAsks
            text={record.job.text}
            resume={ownResume}
            today={localDate(now(), zone)}
            classes={{ box: 'm-sheet-stack', label: 'm-label', button: 'm-button m-button--small', note: 'm-help', row: 'm-row-actions', input: 'm-input' }}
            onAnswer={onAnswer}
            onTasks={(words) => {
              void save((s) => setTasks(s, record.id, (tasks) => words.reduce((list, w) => withTask(list, w, crypto.randomUUID()), tasks ?? []), now()));
              showToast({ text: t('asks.added') });
            }}
          />
        </details>
      ) : null}
      {profile && profile.resumes.length > 0 ? (
        <EmailApply
          record={record}
          profile={profile}
          classes={{ box: 'm-sheet-stack', label: 'm-label', input: 'm-input', button: 'm-button m-button--small', note: 'm-help', row: 'm-row-actions' }}
          onSay={(text) => showToast({ text })}
          onSent={record.status === 'wish' || record.status === 'filling' ? () => void changeStatus('submitted') : undefined}
        />
      ) : null}
      {profile && profile.resumes.length > 0 ? (
        <LetterSection record={record} records={appState.applications} profile={profile} save={save} saveDocument={saveDocument} showToast={showToast} now={now} timeZone={zone} />
      ) : null}
      {profile && profile.resumes.length > 0 && saveDocument && onAnswerLibrary && hasCriteria(record) ? (
        <details className="rt-section">
          <summary className="rt-section__title">{t('criteria.title')}</summary>
          <CriteriaCard
            record={record}
            profile={profile}
            onLibrary={onAnswerLibrary}
            save={async (bytes, name) => (await saveDocument({ name, mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', bytes })) === 'saved'}
            classes={{ box: 'm-sheet-stack', title: 'm-label', label: 'm-label', input: 'm-input', textarea: 'm-input m-textarea', button: 'm-button m-button--small', note: 'm-help', row: 'm-row-actions' }}
            onSay={(text) => showToast({ text })}
          />
        </details>
      ) : null}
      {profile && profile.resumes.length > 0 && saveDocument && readFile ? (
        <details className="rt-section">
          <summary className="rt-section__title">{t('pack.title')}</summary>
          <PackCard
            record={record}
            profile={profile}
            read={async (id) => {
              const file = await readFile(id);
              return file ? { name: file.info.name, type: file.info.type, bytes: file.bytes } : null;
            }}
            save={async (bytes, name) => (await saveDocument({ name, mimeType: 'application/zip', bytes })) === 'saved'}
            classes={{ box: 'm-sheet-stack', label: 'm-sheet-text', button: 'm-button m-button--wide', note: 'm-help', row: 'm-row-actions' }}
            onSay={(text) => showToast({ text })}
          />
        </details>
      ) : null}
      {profile && profile.resumes.length > 0 ? (
        <InterviewSection save={save} record={record} records={appState.applications} profile={profile} onLibrary={onAnswerLibrary} showToast={showToast} now={now} timeZone={zone} />
      ) : null}

      <div className="m-field">
        <label className="m-label" htmlFor={`${ids}-tags`}>
          {t('mark.tags')}
        </label>
        <input
          id={`${ids}-tags`}
          key={(record.tags ?? []).join('|')}
          className="m-input"
          defaultValue={(record.tags ?? []).join('，')}
          aria-describedby={`${ids}-tags-help`}
          onBlur={(e) => {
            const tags = e.target.value.split(/[,，、;；]/);
            if (tags.map((x) => x.trim()).filter(Boolean).join('|') !== (record.tags ?? []).join('|')) void save((s) => setTags(s, record.id, tags, now()));
          }}
        />
        <p id={`${ids}-tags-help`} className="m-help">
          {t('mark.tagsHelp')}
        </p>
      </div>
      {onOpenOther && onPeople ? <CompanySection record={record} all={appState.applications} onOpen={onOpenOther} onPeople={onPeople} /> : null}
      <TasksSection record={record} save={save} now={now} />
      <PeopleSection record={record} save={save} now={now} />
      <details className="rt-section">
        <summary className="rt-section__title">{t('via.title')}</summary>
        <ViaFields key={record.id} via={record.via} jobText={record.job?.text} classes={{ button: 'm-button m-button--small', box: 'm-sheet-stack', field: 'm-field', label: 'm-label', input: 'm-input', note: 'm-help' }} onChange={(via) => void save((s) => setVia(s, record.id, via, now()))} />
      </details>
      {hasEnded(record) && record.outcome !== 'offer' ? (
        <details className="rt-section" open={record.ending !== undefined || undefined}>
          <summary className="rt-section__title">{t('ending.title')}</summary>
          <EndingFields key={record.id} record={record} classes={{ box: 'm-sheet-stack', field: 'm-field', label: 'm-label', input: 'm-input', area: 'm-input m-textarea', note: 'm-help', choices: 'm-field m-slot', choice: 'm-check' }} onChange={(ending) => void save((s) => setEnding(s, record.id, ending, now()))} />
        </details>
      ) : null}
      <OfferSection record={record} notice={ownResume?.jobIntention.noticePeriod ?? ''} save={save} now={now} />
      {profile ? <MessageSection record={record} records={appState.applications} profile={profile} showToast={showToast} now={now} timeZone={zone} /> : null}

      <div className="m-field">
        <label className="m-label" htmlFor={`${ids}-notes`}>
          {t('m.app.notes')}
        </label>
        <textarea
          id={`${ids}-notes`}
          className="m-input m-textarea"
          maxLength={1000}
          placeholder={t('m.app.notesHint')}
          value={draft.notes}
          onChange={(e) => typed('notes', e.target.value)}
          onBlur={flush}
        />
      </div>

      {profile && loadVersions && record.history.length > 0 ? (
        <details className="rt-section" onToggle={(e) => setVersionOpen(e.currentTarget.open)}>
          <summary className="rt-section__title">{t('usedver.title')}</summary>
          {versionOpen ? (
            <SentVersion
              record={record}
              resumes={profile.resumes}
              load={loadVersions}
              read={async (id) => {
                const file = await readFile?.(id);
                return file ? { type: file.info.type, bytes: file.bytes } : null;
              }}
              save={async (bytes, name) => (await saveDocument?.({ name, mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', bytes })) === 'saved'}
              classes={{ box: 'm-sheet-stack', note: 'm-help', list: 'm-br-job__earlier', button: 'm-button m-button--small', row: 'm-row-actions' }}
              onSay={(text) => showToast({ text })}
            />
          ) : null}
        </details>
      ) : null}
      {record.sent ? (
        <details className="rt-section">
          <summary className="rt-section__title">{t('sentCopy.title')}</summary>
          <SentCopyView
            copy={record.sent}
            others={batchOf(appState.applications, record.company, record.sent.updatedAt, record.id)}
            classes={{ check: 'm-check', box: 'm-sheet-stack', label: 'm-label', input: 'm-input', button: 'm-button m-button--small', note: 'm-help', row: 'm-row-actions' }}
            onSay={(text) => showToast({ text })}
            onClear={() => {
              const before = record.sent ?? null;
              void save((s) => setSent(s, record.id, (one) => (one ? withoutReach(one) : null), now()));
              showToast({ text: t('keptPhones.cleared', { n: 1 }), action: { label: t('options.undo'), onClick: () => void save((s) => setSent(s, record.id, () => before, now())) } });
            }}
            onForget={() => {
              const before = record.sent ?? null;
              void save((s) => setSent(s, record.id, () => null, now()));
              showToast({ text: t('sentCopy.forgot'), action: { label: t('options.undo'), onClick: () => void save((s) => setSent(s, record.id, () => before, now())) } });
            }}
          />
        </details>
      ) : null}
      <details className="rt-section" onToggle={(e) => setCodeOpen(e.currentTarget.open)}>
        <summary className="rt-section__title">{t('rec.toOther')}</summary>
        {codeOpen ? <RecordQr record={record} classes={{ box: 'm-sheet-stack', button: 'm-button m-button--wide', note: 'm-help', check: 'm-check' }} onSay={(text) => showToast({ text })} /> : null}
      </details>
      <PageSection record={record} saveDocument={saveDocument} showToast={showToast} />

      <section className="rt-section" aria-labelledby={`${ids}-history`}>
        <h2 id={`${ids}-history`} className="rt-section__title">
          <Icon name="clock-history" />
          <span>{t('m.app.history')}</span>
        </h2>
        {record.history.length === 0 ? (
          <p className="rt-muted">{t('m.app.historyEmpty')}</p>
        ) : (
          <ul className="m-card rt-history" aria-labelledby={`${ids}-history`}>
            {record.history.map((h) => {
              const resume = h.resumeId ? resumes.get(h.resumeId) : undefined;
              return (
                <li key={h.at} className={h.undone ? 'rt-history__undone' : undefined}>
                  <span className="rt-history__when">
                    <span>{formatDateTime(h.at, language, zone)}</span>
                    {resume ? (
                      <>
                        <span>{t('m.app.historyResume', { name: resume.title })}</span>
                        <LanguageTag locale={resume.locale} />
                      </>
                    ) : h.resumeId ? (
                      <span>{t('m.app.historyResumeGone')}</span>
                    ) : null}
                  </span>
                  <span className="rt-history__counts">
                    <span>{t('m.app.historyRow', { filled: h.filled, attention: h.attention, skipped: h.skipped })}</span>
                    {h.undone ? <span className="m-tag">{t('m.app.historyUndone')}</span> : null}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <p className="rt-muted">{t('m.app.created', { date: formatDate(localDate(record.createdAt, zone), language, at, zone) })}</p>

      <div className="m-actions">
        {onPin ? (
          <button type="button" className="m-action" onClick={() => onPin(record)}>
            <Icon name="pin-angle" />
            <span>{t('m.app.pin')}</span>
          </button>
        ) : null}
        <button type="button" className="m-action m-action--danger" onClick={remove}>
          <Icon name="trash" />
          <span>{t('m.app.delete')}</span>
        </button>
      </div>

      <DeadlineSheet open={deadlineOpen} onClose={() => setDeadlineOpen(false)} deadline={record.deadline} onSave={saveDeadline} now={at} timeZone={zone} />
      <Sheet open={linkOpen} title={t('m.app.link')} onClose={() => setLinkOpen(false)}>
        <div className="m-sheet-stack">
          <p className="m-url">{record.url}</p>
          <div className="m-actions">
            <SheetAction icon="copy" label={t('m.recent.copy')} onClick={() => void copy()} />
          </div>
        </div>
      </Sheet>
      {permission.element}
    </div>
  );
}
