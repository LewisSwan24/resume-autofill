// One application. Closed: who, what, where it stands and what is next. Open: every field, its dates, the job text and fills.
import { batchOf } from '../../../src/tracker/batch';
import { useToast } from '../ui/Toast';
import { SentCopyView } from '../../../src/ui/SentCopyView';
import { SentVersion } from '../../../src/ui/SentVersion';
import { loadHistory } from '../../../src/storage';
import { withoutReach } from '../../../src/tracker/sent';
import { EndingFields } from '../../../src/ui/EndingFields';
import { ViaFields } from '../../../src/ui/ViaFields';
import { JobAsks } from '../../../src/ui/JobAsks';
import type { AnswerValue } from '../../../src/tailor/answerAsked';
import { resumeOfRecord } from '../../../src/letters';
import { EmailApply } from '../../../src/ui/EmailApply';
import { CriteriaCard, hasCriteria } from '../../../src/ui/CriteriaCard';
import { PackCard } from '../../../src/ui/PackCard';
import { getFile } from '../../../src/storage/fileStore';
import { DOCX_TYPE, saveBytes } from '../output';
import { useMemo, useState } from 'react';
import { useLanguage, useT } from '../../../src/i18n';
import type { SavedAnswer } from '../../../src/library';
import type { Profile } from '../../../src/schema';
import {
  APPLICATION_OUTCOMES,
  APPLICATION_STATUSES,
  JOB_TEXT_MAX,
  TAGS_MAX,
  nextOf,
  statusWith,
  wallClock,
  withTask,
  type ApplicationOutcome,
  type ApplicationPatch,
  type ApplicationRecord,
  type ApplicationStatus,
  hasEnded,
} from '../../../src/tracker';
import { Icon } from '../../../src/ui/Icon';
import { CompanyLimit } from '../../../src/ui/CompanyLimit';
import { PageQr } from '../../../src/ui/PageQr';
import { RecordQr } from '../../../src/ui/RecordQr';
import { formatWhen } from '../format';
import { Badge, Field, IconButton, Input, SelectInput, Textarea } from '../ui/controls';
import { EventsEditor } from './EventsEditor';
import { InterviewSection } from './InterviewSection';
import { LetterSection } from './LetterSection';
import { readFileText } from '../../../src/import/read';
import { TextFromFile } from '../../../src/ui/TextFromFile';
import { MessageSection } from './MessageSection';
import { OfferSection } from './OfferSection';
import { PeopleSection } from './PeopleSection';
import { TasksEditor } from './TasksEditor';
import { CompanySection } from './CompanySection';
import { PageSection } from './PageSection';
import { TagInput } from '../ui/TagInput';
import { AGENDA_KEY, OUTCOME_KEY, STATUS_KEY, dayWord, nameOf } from './labels';

interface Props {
  record: ApplicationRecord;
  all: readonly ApplicationRecord[];
  open: boolean;
  onToggle: () => void;
  onPatch: (changes: ApplicationPatch) => void;
  onDelete: () => void;
  /** Shows another record of the list. */
  onOpen: (id: string) => void;
  onPeople: (company: string) => void;
  /** Absent until the resumes are loaded: then no letter and no interview sheet. */
  profile?: Profile | undefined;
  onLibrary?: ((next: SavedAnswer[]) => void) | undefined;
  onAnswer?: ((resumeId: string, path: string, value: AnswerValue) => void) | undefined;
  /** Opened to write an e-mail. */
  writing?: boolean | undefined;
}

export function RecordCard({ record: rec, all, open, onToggle, onPatch, onDelete, onOpen, onPeople, profile, onLibrary, onAnswer, writing }: Props) {
  const toast = useToast();
  const ownResume = useMemo(() => (open && profile ? resumeOfRecord(profile, rec) : null), [open, profile, rec]);
  const t = useT();
  const [openedAt] = useState(() => Date.now());
  const [letterOpen, setLetterOpen] = useState(false);
  const [versionOpen, setVersionOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [codeOpen, setCodeOpen] = useState(false);
  const [messageOpen, setMessageOpen] = useState(false);
  const [interviewOpen, setInterviewOpen] = useState(false);
  const language = useLanguage();
  const next = nextOf(rec);
  const bodyId = `raf-app-${rec.id}`;
  const job = rec.job ?? { text: '', city: '', salary: '', savedAt: 0 };
  const setJob = (change: Partial<typeof job>) => {
    const merged = { ...job, ...change, savedAt: Date.now() };
    onPatch({ job: merged.text || merged.city || merged.salary ? merged : undefined });
  };
  return (
    <li className="raf-tracker-item" id={`${bodyId}-row`}>
      <div className="raf-tracker-item__top">
        <button type="button" className="raf-tracker-item__open" aria-expanded={open} aria-controls={bodyId} onClick={onToggle}>
          <Icon name={open ? 'chevron-up' : 'chevron-down'} />
          <span className="raf-tracker-item__meta">
            <strong className="raf-tracker-item__host">
              {nameOf(rec)}
              {rec.position ? ` · ${rec.position}` : ''}
            </strong>
            <span className="raf-caption">
              {next
                ? `${next.title || t(AGENDA_KEY[next.kind])} · ${dayWord(t, next.days)}${next.time ? ` ${next.time}` : ''}`
                : `${rec.host} · ${formatWhen(rec.openedAt, language, t('tracker.day.today'))}`}
            </span>
          </span>
        </button>
        <div className="raf-row">
          <Badge>{t(rec.outcome && rec.outcome !== 'pending' ? OUTCOME_KEY[rec.outcome] : STATUS_KEY[rec.status])}</Badge>
          <a href={rec.url} target="_blank" rel="noreferrer" className="raf-icon-btn" aria-label={t('options.tracker.open')} data-tip={t('options.tracker.open')}>
            <Icon name="box-arrow-up-right" />
          </a>
          <IconButton icon={rec.star ? 'star-fill' : 'star'} label={t(rec.star ? 'mark.unstar' : 'mark.star')} aria-pressed={rec.star === true} onClick={() => onPatch({ star: rec.star ? false : true })} />
          <IconButton icon="trash" label={t('options.tracker.delete')} danger onClick={onDelete} />
        </div>
      </div>

      {open ? (
        <div id={bodyId} className="raf-tracker-item__body">
          <p className="raf-caption">
            {rec.host}
            {rec.history.length > 0 ? ` · ${t('options.tracker.historyCount', { n: rec.history.length })}` : ''}
            {rec.variantTitle ? ` · ${t('options.tracker.variantTag', { title: rec.variantTitle })}` : ''}
          </p>
          <div className="raf-pair raf-pair--3">
            <Field label={t('options.tracker.company')}>
              {(ctrl) => (
                <Input
                  {...ctrl}
                  maxLength={80}
                  defaultValue={rec.company}
                  onBlur={(e) => {
                    if (e.target.value !== rec.company) onPatch({ company: e.target.value });
                  }}
                />
              )}
            </Field>
            <Field label={t('options.tracker.position')}>
              {(ctrl) => (
                <Input
                  {...ctrl}
                  maxLength={80}
                  defaultValue={rec.position}
                  onBlur={(e) => {
                    if (e.target.value !== rec.position) onPatch({ position: e.target.value });
                  }}
                />
              )}
            </Field>
            <Field label={t('options.tracker.status')}>
              {(ctrl) => (
                <SelectInput {...ctrl} value={rec.status} onChange={(e) => onPatch({ status: e.target.value as ApplicationStatus })}>
                  {APPLICATION_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {t(STATUS_KEY[st])}
                    </option>
                  ))}
                </SelectInput>
              )}
            </Field>
            <Field label={t('options.tracker.outcome')}>
              {(ctrl) => (
                <SelectInput {...ctrl} value={rec.outcome ?? 'pending'} onChange={(e) => onPatch({ outcome: e.target.value as ApplicationOutcome })}>
                  {APPLICATION_OUTCOMES.map((out) => (
                    <option key={out} value={out}>
                      {t(OUTCOME_KEY[out])}
                    </option>
                  ))}
                </SelectInput>
              )}
            </Field>
          </div>

          <div className="raf-pair">
            <Field label={t('options.tracker.deadline')}>
              {(ctrl) => (
                <Input
                  {...ctrl}
                  type="date"
                  value={rec.deadline?.date ?? ''}
                  onChange={(e) => {
                    const date = e.target.value;
                    onPatch({ deadline: date ? { date, ...(rec.deadline?.time ? { time: rec.deadline.time } : {}) } : undefined });
                  }}
                />
              )}
            </Field>
            <Field label={t('tracker.deadlineTime')}>
              {(ctrl) => (
                <Input
                  {...ctrl}
                  type="time"
                  disabled={!rec.deadline}
                  value={rec.deadline?.time ?? ''}
                  onChange={(e) => {
                    if (rec.deadline) onPatch({ deadline: { date: rec.deadline.date, ...(e.target.value ? { time: e.target.value } : {}) } });
                  }}
                />
              )}
            </Field>
          </div>

          <h4 className="raf-subheading">{t('tracker.events')}</h4>
          <EventsEditor
            record={rec}
            all={all}
            onChange={(events, added) => onPatch({ events, ...(added && statusWith(rec.status, added) !== rec.status ? { status: statusWith(rec.status, added) } : {}) })}
          />

          <Field label={t('mark.tags')} help={t('mark.tagsHelp')}>
            {(ctrl) => <TagInput {...ctrl} value={rec.tags ?? []} onChange={(tags) => onPatch({ tags: [...new Set(tags.map((x) => x.trim().slice(0, 20)).filter(Boolean))].slice(0, TAGS_MAX) })} />}
          </Field>
          <CompanySection record={rec} all={all} onOpen={onOpen} onPeople={onPeople} />

          <h4 className="raf-subheading">{t('task.title')}</h4>
          <TasksEditor record={rec} onChange={(tasks) => onPatch({ tasks })} />

          <details className="raf-tracker-job">
            <summary>
              {t('people.title')}
              {rec.people && (rec.people.contacts.length > 0 || rec.people.login) ? <Icon name="check-lg" size={14} label={t('library.saved')} /> : null}
            </summary>
            <PeopleSection people={rec.people} onChange={(people) => onPatch({ people })} />
          </details>

          <details className="raf-tracker-job">
            <summary>
              {t('via.title')}
              {rec.via ? <Icon name="check-lg" size={14} label={t('library.saved')} /> : null}
            </summary>
            <ViaFields via={rec.via} jobText={rec.job?.text} classes={{ button: 'raf-btn', box: 'raf-form-stack', label: 'raf-field__label', input: 'raf-input', note: 'raf-field__help' }} onChange={(via) => onPatch({ via })} />
          </details>

          {hasEnded(rec) && rec.outcome !== 'offer' ? (
            <details className="raf-tracker-job" open={rec.ending !== undefined || undefined}>
              <summary>
                {t('ending.title')}
                {rec.ending ? <Icon name="check-lg" size={14} label={t('library.saved')} /> : null}
              </summary>
              <EndingFields record={rec} classes={{ box: 'raf-form-stack', field: 'raf-field', label: 'raf-field__label', input: 'raf-input', area: 'raf-textarea', note: 'raf-field__help', choices: 'raf-fieldset', choice: 'raf-choice', check: 'raf-checkbox' }} onChange={(ending) => onPatch({ ending })} />
            </details>
          ) : null}

          <details className="raf-tracker-job" open={rec.offer !== undefined || undefined}>
            <summary>{t('offer.title')}</summary>
            <OfferSection record={rec} notice={ownResume?.jobIntention.noticePeriod ?? ''} onPatch={onPatch} />
          </details>

          <Field label={t('options.tracker.notes')}>
            {(ctrl) => (
              <Textarea
                {...ctrl}
                rows={3}
                maxLength={1000}
                defaultValue={rec.notes}
                onBlur={(e) => {
                  if (e.target.value !== rec.notes) onPatch({ notes: e.target.value });
                }}
              />
            )}
          </Field>

          <details className="raf-tracker-job" open={job.text !== '' && job.text.length < 400}>
            <summary>{t('tracker.job.title')}</summary>
            <div className="raf-form-stack">
              {job.text && ownResume ? (
                <JobAsks
                  text={job.text}
                  resume={ownResume}
                  today={wallClock().slice(0, 10)}
                  classes={{ box: 'raf-form-stack', label: 'raf-field__label', button: 'raf-btn', note: 'raf-field__help', row: 'raf-row', input: 'raf-input' }}
                  onAnswer={onAnswer}
                  onTasks={(words) => {
                    onPatch({ tasks: words.reduce((list, w) => withTask(list, w, crypto.randomUUID()), rec.tasks ?? []) });
                    toast.push({ text: t('asks.added') });
                  }}
                />
              ) : null}
              {open ? <CompanyLimit records={all} company={rec.company} text={job.text} except={rec.id} now={openedAt} classes={{ label: 'raf-field__label', note: 'raf-field__help' }} /> : null}
              <div className="raf-pair">
                <Field label={t('tracker.job.city')}>
                  {(ctrl) => <Input {...ctrl} maxLength={80} defaultValue={job.city} onBlur={(e) => e.target.value !== job.city && setJob({ city: e.target.value.trim() })} />}
                </Field>
                <Field label={t('tracker.job.salary')}>
                  {(ctrl) => <Input {...ctrl} maxLength={80} defaultValue={job.salary} onBlur={(e) => e.target.value !== job.salary && setJob({ salary: e.target.value.trim() })} />}
                </Field>
              </div>
              <Field label={t('tracker.job.text')} help={t('tracker.job.help')}>
                {(ctrl) => (
                  <Textarea
                    {...ctrl}
                    key={rec.job?.savedAt ?? 0}
                    rows={8}
                    maxLength={JOB_TEXT_MAX}
                    defaultValue={job.text}
                    onBlur={(e) => e.target.value !== job.text && setJob({ text: e.target.value.trim() })}
                  />
                )}
              </Field>
              <TextFromFile read={readFileText} onText={(text) => setJob({ text: text.slice(0, JOB_TEXT_MAX) })} classes={{ button: 'raf-btn', note: 'raf-caption' }} />
            </div>
          </details>

          {profile && profile.resumes.length > 0 ? (
            <details className="raf-tracker-job">
              <summary>{t('pack.title')}</summary>
              <PackCard
                record={rec}
                profile={profile}
                read={async (id) => {
                  const file = await getFile(id);
                  return file ? { name: file.name, type: file.type, bytes: new Uint8Array(await file.blob.arrayBuffer()) } : null;
                }}
                save={async (bytes, name) => {
                  saveBytes(bytes, name, 'application/zip');
                  return true;
                }}
                classes={{ box: 'raf-form-stack', label: 'raf-field__help', button: 'raf-btn', note: 'raf-field__help', row: 'raf-row' }}
                onSay={(text) => toast.push({ text })}
              />
            </details>
          ) : null}
          <details className="raf-tracker-job" onToggle={(e) => setQrOpen(e.currentTarget.open)}>
            <summary>{t('qr.toPhone')}</summary>
            {qrOpen ? <PageQr url={rec.url} /> : null}
          </details>
          <details className="raf-tracker-job" onToggle={(e) => setCodeOpen(e.currentTarget.open)}>
            <summary>{t('rec.toOther')}</summary>
            {codeOpen ? <RecordQr record={rec} classes={{ box: 'raf-form-stack', button: 'raf-btn', note: 'raf-caption', check: 'raf-choice' }} onSay={(text) => toast.push({ text })} /> : null}
          </details>

          {profile ? (
            <EmailApply
              record={rec}
              profile={profile}
              classes={{ box: 'raf-form-stack', label: 'raf-field__label', input: 'raf-input', button: 'raf-btn', note: 'raf-field__help', row: 'raf-row' }}
              onSay={(text) => toast.push({ text })}
              onSent={rec.status === 'wish' || rec.status === 'filling' ? () => onPatch({ status: 'submitted' }) : undefined}
            />
          ) : null}
          {profile ? (
            <details className="raf-tracker-job" onToggle={(e) => e.currentTarget.open && setLetterOpen(true)}>
              <summary>
                {t('letter.title')}
                {rec.letter ? <Icon name="check-lg" size={14} label={t('library.saved')} /> : null}
              </summary>
              {letterOpen ? <LetterSection record={rec} all={all} profile={profile} onPatch={onPatch} /> : null}
            </details>
          ) : null}
          {profile && onLibrary && hasCriteria(rec) ? (
            <details className="raf-tracker-job">
              <summary>{t('criteria.title')}</summary>
              <CriteriaCard
                record={rec}
                profile={profile}
                onLibrary={onLibrary}
                save={async (bytes, name) => {
                  saveBytes(bytes, name, DOCX_TYPE);
                  return true;
                }}
                classes={{ box: 'raf-form-stack', title: 'raf-subheading', label: 'raf-field__label', input: 'raf-input', textarea: 'raf-input raf-textarea', button: 'raf-btn', note: 'raf-field__help', row: 'raf-row' }}
                onSay={(text) => toast.push({ text })}
              />
            </details>
          ) : null}
          {profile ? (
            <details className="raf-tracker-job" open={writing} onToggle={(e) => e.currentTarget.open && setMessageOpen(true)}>
              <summary>{t('msg.title')}</summary>
              {messageOpen || writing ? <MessageSection record={rec} records={all} profile={profile} /> : null}
            </details>
          ) : null}
          {profile && onLibrary ? (
            <details className="raf-tracker-job" onToggle={(e) => e.currentTarget.open && setInterviewOpen(true)}>
              <summary>{t('interview.title')}</summary>
              {interviewOpen ? <InterviewSection onPractice={(practice) => onPatch({ practice })} record={rec} all={all} profile={profile} onLibrary={onLibrary} /> : null}
            </details>
          ) : null}
          {profile && rec.history.length > 0 ? (
            <details className="raf-tracker-job" onToggle={(e) => setVersionOpen(e.currentTarget.open)}>
              <summary>{t('usedver.title')}</summary>
              {versionOpen ? (
                <SentVersion
                  record={rec}
                  resumes={profile.resumes}
                  load={() => loadHistory()}
                  read={async (id) => {
                    const file = await getFile(id);
                    return file ? { type: file.type, bytes: new Uint8Array(await file.blob.arrayBuffer()) } : null;
                  }}
                  save={async (bytes, name) => {
                    saveBytes(bytes, name, DOCX_TYPE);
                    return true;
                  }}
                  classes={{ box: 'raf-form-stack', note: 'raf-field__help', list: 'raf-answers', button: 'raf-btn', row: 'raf-row' }}
                  onSay={(text) => toast.push({ text })}
                />
              ) : null}
            </details>
          ) : null}
          {rec.sent ? (
            <details className="raf-tracker-job">
              <summary>{t('sentCopy.title')}</summary>
              <SentCopyView
                copy={rec.sent}
                others={batchOf(all, rec.company, rec.sent.updatedAt, rec.id)}
                classes={{ check: 'raf-choice', tick: 'raf-checkbox', box: 'raf-form-stack', label: 'raf-field__label', input: 'raf-input', button: 'raf-btn', note: 'raf-field__help', row: 'raf-row' }}
                onSay={(text) => toast.push({ text })}
                onClear={() => {
                  const before = rec.sent;
                  if (!before) return;
                  onPatch({ sent: withoutReach(before) ?? undefined });
                  toast.push({ text: t('keptPhones.cleared', { n: 1 }), action: { label: t('options.undo'), onClick: () => onPatch({ sent: before }) } });
                }}
                onForget={() => {
                  const before = rec.sent;
                  onPatch({ sent: undefined });
                  toast.push({ text: t('sentCopy.forgot'), action: { label: t('options.undo'), onClick: () => onPatch({ sent: before }) } });
                }}
              />
            </details>
          ) : null}
          <details className="raf-tracker-job">
            <summary>{t('page.title')}</summary>
            <PageSection record={rec} />
          </details>
        </div>
      ) : null}
    </li>
  );
}
