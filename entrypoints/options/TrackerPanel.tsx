// Options tab: the applications. What is next comes first; below it the same records as a list, a board, a table or
// numbers. Dates go out as a calendar file and the whole list as a table, which also comes back in.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { browser } from 'wxt/browser';
import { useLanguage, useT } from '../../src/i18n';
import type { SavedAnswer } from '../../src/library';
import { materializeResume, type Profile } from '../../src/schema';
import type { AnswerValue } from '../../src/tailor/answerAsked';
import { VaultLockedError } from '../../src/storage';
import {
  APPLICATION_STATUSES,
  TRACKER_STORAGE_KEY,
  addManualApplication,
  agendaOf,
  toApply,
  duplicatesIn,
  hasMark,
  mergeApplications,
  saveApplications,
  tagsOf,
  type MarkFilter,
  buildCalendar,
  buildCsv,
  countCalendarEntries,
  deleteApplications,
  filterApplications,
  hasOffer,
  importApplications,
  isHttpUrl,
  loadApplications,
  recordKey,
  restoreApplications,
  saveJobApplication,
  statusWith,
  takeSharedApplication,
  leftUndone,
  updateApplication,
  updateApplications,
  wallClock,
  withEnding,
  withEvent,
  withoutEvent,
  type AgendaItem,
  type ApplicationPatch,
  type ApplicationRecord,
  type ApplicationStatus,
  type EventResult,
} from '../../src/tracker';
import { AgendaCard } from './tracker/AgendaCard';
import { BoardView } from './tracker/BoardView';
import { STATUS_KEY, nameOf, saveText } from './tracker/labels';
import { InvitationCard } from './tracker/InvitationCard';
import { MonthView } from './tracker/MonthView';
import { OffersView } from './tracker/OffersView';
import { QuietCard } from './tracker/QuietCard';
import { RecordCard } from './tracker/RecordCard';
import { ReminderCard } from './tracker/ReminderCard';
import { naturalSort, sortRecords, type Sort, type SortKey } from './tracker/sorting';
import type { WatchPage } from '../../src/watch/pages';
import type { JobPost } from '../../src/answers/jobPost';
import { readFileText } from '../../src/import/read';
import { JobPostPaste } from '../../src/ui/JobPostPaste';
import { AfterAccept } from '../../src/ui/AfterAccept';
import { OldContactCard } from '../../src/ui/OldContactCard';
import { TableImport } from '../../src/ui/TableImport';
import { WatchList } from '../../src/ui/WatchList';
import { loadHistory } from '../../src/storage';
import { RefillCard } from '../../src/ui/RefillCard';
import { KeptPhones } from '../../src/ui/KeptPhones';
import { LeftForms } from '../../src/ui/LeftForms';
import { ToApplyCard } from '../../src/ui/ToApplyCard';
import { PeopleBook } from '../../src/ui/PeopleBook';
import { AdPay } from '../../src/ui/AdPay';
import { DemandCard } from '../../src/ui/DemandCard';
import { SearchLog } from '../../src/ui/SearchLog';
import { resumeFullName } from '../../src/templates';
import { printHtml } from './output';
import { StatsCard } from './tracker/StatsCard';
import { TableView } from './tracker/TableView';
import { Button, EmptyState, Field, Input, Notice, Segmented, SelectInput } from './ui/controls';
import { useToast } from './ui/Toast';

const VIEWS = ['list', 'board', 'table', 'month', 'offers', 'stats'] as const;
type View = (typeof VIEWS)[number];
const VIEW_KEY = 'raf-tracker-view';
const readView = (): View => {
  try {
    const stored = localStorage.getItem(VIEW_KEY);
    return VIEWS.find((v) => v === stored) ?? 'list';
  } catch {
    return 'list';
  }
};

const newId = () => crypto.randomUUID();

interface Props {
  profile?: Profile;
  onLibrary?: (next: SavedAnswer[]) => void;
  /** One answer about the applicant, for the resume. */
  onAnswer?: (resumeId: string, path: string, value: AnswerValue) => void;
  onGoal?: (goal: number | undefined) => void;
  onWatch?: (pages: WatchPage[]) => void;
}

export function TrackerPanel({ profile, onLibrary, onAnswer, onGoal, onWatch }: Props) {
  const t = useT();
  const language = useLanguage();
  const toast = useToast();
  const [records, setRecords] = useState<ApplicationRecord[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [filter, setFilter] = useState<'all' | ApplicationStatus>('all');
  const [query, setQuery] = useState('');
  const [view, setView] = useState<View>(readView);
  const [sort, setSort] = useState<Sort>(naturalSort('opened'));
  const [openIds, setOpenIds] = useState<ReadonlySet<string>>(new Set());
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [adding, setAdding] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [tabling, setTabling] = useState(false);
  /** A message with several jobs, passed on to the table. */
  const [several, setSeveral] = useState('');
  const [writingId, setWritingId] = useState<string | null>(null);
  const [newUrl, setNewUrl] = useState('');
  const [newCompany, setNewCompany] = useState('');
  const [newPosition, setNewPosition] = useState('');
  const [newDeadline, setNewDeadline] = useState('');
  /** The message the new record is made from, if one was pasted. */
  const [post, setPost] = useState<JobPost | null>(null);
  const [addError, setAddError] = useState<string | null>(null);
  const scrollTo = useRef<string | null>(null);
  const activeResume = useMemo(() => {
    const active = profile?.resumes.find((r) => r.id === profile.activeResumeId) ?? profile?.resumes[0];
    return active ? materializeResume(active, profile!.resumes) : null;
  }, [profile]);

  // The side panel adds records while this page is open.
  useEffect(() => {
    let active = true;
    const load = () =>
      void loadApplications().then((list) => {
        if (!active) return;
        setRecords(list);
        setLoaded(true);
      });
    load();
    const onChanged = (changes: Record<string, unknown>, area: string) => {
      if (area === 'local' && TRACKER_STORAGE_KEY in changes) load();
    };
    browser.storage.onChanged.addListener(onChanged);
    return () => {
      active = false;
      browser.storage.onChanged.removeListener(onChanged);
    };
  }, []);

  const showRecord = useCallback((id: string) => {
    setView('list');
    setFilter('all');
    setMark(null);
    setQuery('');
    setOpenIds((prev) => new Set(prev).add(id));
    scrollTo.current = id;
  }, []);

  // #tracker/<id>: the side panel's way to one record.
  useEffect(() => {
    const read = () => {
      const id = /^#tracker\/(.+)$/.exec(location.hash)?.[1];
      if (!loaded || !id) return;
      showRecord(decodeURIComponent(id));
      history.replaceState(null, '', location.pathname);
    };
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, [loaded, showRecord]);

  useEffect(() => {
    if (!scrollTo.current) return;
    const row = document.getElementById(`raf-app-${scrollTo.current}-row`);
    if (!row) return;
    scrollTo.current = null;
    row.scrollIntoView({ block: 'start' });
  });

  const [mark, setMark] = useState<MarkFilter>(null);
  const tags = useMemo(() => tagsOf(records), [records]);
  const starred = records.filter((r) => r.star).length;
  // A tag that is gone no longer hides the list.
  const activeMark = mark && (('star' in mark && starred > 0) || ('tag' in mark && tags.some((x) => x.tag === mark.tag))) ? mark : null;
  const filtered = useMemo(() => sortRecords(filterApplications(records, filter, query), sort).filter((r) => hasMark(r, activeMark)), [records, filter, query, sort, activeMark]);
  const twice = useMemo(() => duplicatesIn(records)[0], [records]);
  const agenda = useMemo(() => agendaOf(records), [records]);
  const queue = useMemo(() => toApply(records), [records]);
  // A filter hides rows; what is ticked but hidden is not acted on.
  const picked = filtered.filter((r) => chosen.has(r.id));

  const chooseView = (next: View) => {
    setView(next);
    try {
      localStorage.setItem(VIEW_KEY, next);
    } catch {
      /* the view is then only for this visit */
    }
  };

  const chooseSort = (key: SortKey) => setSort((s) => (s.key === key ? { key, down: !s.down } : naturalSort(key)));

  const handleAdd = async () => {
    const trimmed = newUrl.trim();
    if (!isHttpUrl(trimmed)) {
      setAddError(t('options.tracker.urlInvalid'));
      return;
    }
    setAddError(null);
    const deadline = newDeadline ? { deadline: { date: newDeadline, ...(post?.deadline?.date === newDeadline && post.deadline.time ? { time: post.deadline.time } : {}) } } : {};
    if (post) await saveJobApplication({ url: trimmed, company: newCompany, position: newPosition, city: post.city, salary: post.salary, text: post.text, ...deadline });
    else await addManualApplication({ url: trimmed, company: newCompany, position: newPosition, ...deadline });
    setPost(null);
    setRecords(await loadApplications());
    setNewUrl('');
    setNewCompany('');
    setNewPosition('');
    setNewDeadline('');
    setAdding(false);
  };

  const patch = async (id: string, changes: ApplicationPatch) => {
    try {
      setRecords(await updateApplication(id, changes));
    } catch (error) {
      if (!(error instanceof VaultLockedError)) throw error;
      toast.push({ text: t('tracker.lockedNotSaved'), danger: true });
    }
  };

  const merge = async (kept: ApplicationRecord, other: ApplicationRecord) => {
    try {
      const { records: next, before } = await mergeApplications(kept.id, other.id);
      setRecords(next);
      toast.push({ text: t('dup.done'), action: { label: t('options.undo'), onClick: () => void saveApplications([...before]).then(setRecords) } });
    } catch (error) {
      if (!(error instanceof VaultLockedError)) throw error;
      toast.push({ text: t('tracker.lockedNotSaved'), danger: true });
    }
  };

  const remove = async (gone: readonly ApplicationRecord[]) => {
    setRecords(await deleteApplications(gone.map((r) => r.id)));
    setChosen(new Set());
    toast.push({
      text: gone.length === 1 ? t('tracker.deletedOne', { name: nameOf(gone[0]!) }) : t('tracker.deletedMany', { n: gone.length }),
      action: { label: t('options.undo'), onClick: () => void restoreApplications(gone).then(setRecords) },
    });
  };

  const answer = (item: AgendaItem, result: EventResult) => {
    const record = records.find((r) => r.id === item.recordId);
    if (!record?.events) return;
    const events = record.events.map((e) => (e.id === item.eventId ? { ...e, done: true, result } : e));
    // Not passing one round usually ends it, but that is for the applicant to say.
    void patch(record.id, { events });
    if (result === 'failed') {
      toast.push({
        text: t('tracker.agenda.failedNote', { name: nameOf(record) }),
        icon: 'info-circle',
        action: { label: t('tracker.agenda.closeIt'), onClick: () => void patch(record.id, { status: 'closed', outcome: 'rejected' }) },
      });
    }
  };

  const today = wallClock().slice(0, 10);
  const [bookAt, setBookAt] = useState<string | null>(null);
  const bookShown = useCallback(() => setBookAt(null), []);
  const exportCalendar = () => {
    const n = countCalendarEntries(records, today);
    if (n === 0) {
      toast.push({ text: t('tracker.calendar.none'), icon: 'info-circle' });
      return;
    }
    saveText(buildCalendar(records, { language, from: today }), `applications-${today}.ics`, 'text/calendar;charset=utf-8');
    toast.push({ text: t('tracker.calendar.done', { n }) });
  };
  const exportCsv = () => saveText(buildCsv(picked.length > 0 ? picked : filtered, language), `applications-${today}.csv`, 'text/csv;charset=utf-8');

  const takeTable = async (rows: ApplicationRecord[]) => {
    try {
      const { records: next, added, updated } = await importApplications(rows);
      setRecords(next);
      setTabling(false);
      toast.push({ text: t('tracker.csv.done', { added, updated }) });
    } catch (error) {
      if (!(error instanceof VaultLockedError)) throw error;
      toast.push({ text: t('tracker.lockedNotSaved'), danger: true });
    }
  };

  return (
    <div className="raf-form-stack">
      <Notice>{t('options.tracker.lead')}</Notice>
      <AgendaCard items={agenda} onOpen={showRecord} onAnswer={answer} />
      {profile ? (
        <AfterAccept
          records={records}
          profile={profile}
          today={wallClock().slice(0, 10)}
          classes={{ box: 'raf-agenda', title: 'raf-agenda__title', note: 'raf-caption', list: 'raf-answers', button: 'raf-btn', row: 'raf-row' }}
          onOpen={showRecord}
          onEnd={(ids) =>
            void (async () => {
              for (const id of ids) {
                const r = records.find((x) => x.id === id);
                await patch(id, { outcome: 'withdrawn', ending: withEnding(r?.ending, { reasons: ['betterOffer'] }, Date.now()) });
              }
            })()
          }
        />
      ) : null}
      {queue[0] ? (
        <div className="raf-row">
          <a className="raf-btn" href={queue[0].url} target="_blank" rel="noreferrer">
            {t('queue.start')}
          </a>
          <span className="raf-caption">
            {t('queue.left', { n: queue.length })} · {t('queue.lead')}
          </span>
        </div>
      ) : null}
      <LeftForms
        forms={leftUndone(records)}
        onOpen={(form) => window.open(form.paused.url, '_blank', 'noreferrer')}
        onForget={(form) => void patch(form.id, { paused: undefined })}
        classes={{ box: 'raf-agenda', title: 'raf-agenda__title', note: 'raf-caption', list: 'raf-answers', row: 'raf-row', button: 'raf-btn', open: 'raf-btn' }}
      />
      {profile ? (
        <RefillCard
          records={records}
          resumes={profile.resumes}
          load={() => loadHistory()}
          onOpen={(r) => window.open(r.url, '_blank', 'noreferrer')}
          classes={{ box: 'raf-agenda', title: 'raf-agenda__title', note: 'raf-caption', list: 'raf-answers', row: 'raf-row', button: 'raf-btn' }}
        />
      ) : null}
      <KeptPhones
        records={records}
        change={async (how, chosen) => {
          const now = await loadApplications();
          for (const one of chosen) await updateApplication(one.id, { sent: how({ ...one, sent: now.find((r) => r.id === one.id)?.sent ?? one.sent }) ?? undefined });
          return true;
        }}
        classes={{ box: 'raf-agenda', title: 'raf-agenda__title', note: 'raf-caption', row: 'raf-row', button: 'raf-btn' }}
        onSay={(text, undo) => toast.push({ text, ...(undo ? { action: { label: t('options.undo'), onClick: undo } } : {}) })}
      />
      {profile ? (
        <ToApplyCard records={records} profile={profile} classes={{ box: 'raf-tracker-job', note: 'raf-caption', list: 'raf-answers', item: 'raf-answer', button: 'raf-linklike' }} onOpen={showRecord} />
      ) : null}
      {profile ? (
        <OldContactCard
          records={records}
          profile={profile}
          load={() => loadHistory()}
          classes={{ box: 'raf-agenda', title: 'raf-agenda__title', note: 'raf-caption', list: 'raf-answers', button: 'raf-btn' }}
          onWrite={(id) => {
            setWritingId(id);
            showRecord(id);
          }}
        />
      ) : null}
      <QuietCard
        records={records}
        onWrite={(id) => {
          setWritingId(id);
          showRecord(id);
        }}
      />
      <ReminderCard />

      <div className="raf-tracker-bar">
        <Input type="search" aria-label={t('options.tracker.search')} placeholder={t('options.tracker.search')} value={query} onChange={(e) => setQuery(e.target.value)} />
        <Button icon="plus-lg" variant="primary" onClick={() => setAdding((v) => !v)}>
          {t('options.tracker.add')}
        </Button>
        <Button icon="chat-left-text" aria-expanded={inviting} onClick={() => setInviting((v) => !v)}>
          {t('invite.open')}
        </Button>
        <Button icon="download" disabled={records.length === 0} onClick={exportCalendar}>
          {t('tracker.calendar.export')}
        </Button>
        <Button icon="download" disabled={filtered.length === 0} onClick={exportCsv}>
          {t('tracker.csv.export')}
        </Button>
        <Button icon="upload" aria-expanded={tabling} onClick={() => {
            setSeveral('');
            setTabling((v) => !v);
          }}>
          {t('tracker.csv.import')}
        </Button>
      </div>

      {tabling ? (
        <div className="raf-tracker-add">
          <TableImport
            key={several}
            start={several}
            has={(url) => records.some((r) => recordKey(r.url) === recordKey(url))}
            newId={newId}
            classes={{ box: 'raf-form-stack', button: 'raf-btn', primary: 'raf-btn raf-btn--primary', input: 'raf-input', area: 'raf-textarea', note: 'raf-caption', list: 'raf-answers', row: 'raf-row' }}
            onTake={(rows) => void takeTable(rows)}
            onClose={() => {
              setTabling(false);
              setSeveral('');
            }}
          />
        </div>
      ) : null}
      {inviting ? (
        <InvitationCard
          records={records}
          onClose={() => setInviting(false)}
          onTake={(got) => {
            void takeSharedApplication(got).then(({ records: next, id, added }) => {
              setRecords(next);
              setInviting(false);
              toast.push({ text: t(added ? 'rec.added' : 'rec.merged', { name: nameOf(got) }), action: { label: t('job.openRecord'), onClick: () => showRecord(id) } });
            });
          }}
          onChange={(record, change) => {
            void patch(record.id, change);
            toast.push({ text: t('news.done', { name: nameOf(record) }), action: { label: t('job.openRecord'), onClick: () => showRecord(record.id) } });
          }}
          onCancel={(record, event) => {
            const before = record.events ?? [];
            void patch(record.id, { events: withoutEvent(before, event.id) });
            toast.push({ text: t('invite.cancel.done', { name: nameOf(record) }), action: { label: t('options.undo'), onClick: () => void patch(record.id, { events: before }) } });
          }}
          onSave={(record, event) => {
            const status = statusWith(record.status, event.kind);
            void patch(record.id, { events: withEvent(record.events, event), ...(status !== record.status ? { status } : {}) });
            setInviting(false);
            toast.push({ text: t('invite.saved', { name: nameOf(record) }), action: { label: t('job.openRecord'), onClick: () => showRecord(record.id) } });
          }}
        />
      ) : null}

      {adding ? (
        <div className="raf-tracker-add">
          <JobPostPaste
            readFile={readFileText}
            today={wallClock().slice(0, 10)}
            classes={{ box: 'raf-form-stack', label: 'raf-field__label', input: 'raf-input raf-textarea', note: 'raf-field__help', button: 'raf-btn' }}
            onSeveral={(text) => {
              setAdding(false);
              setSeveral(text);
              setTabling(true);
            }}
            onRead={(read) => {
              setPost(read);
              if (!read) return;
              if (read.url) setNewUrl(read.url);
              if (read.company) setNewCompany(read.company);
              if (read.position) setNewPosition(read.position);
              if (read.deadline) setNewDeadline(read.deadline.date);
            }}
          />
          <div className="raf-pair">
            <Field label={t('options.tracker.url')} error={addError}>
              {(ctrl) => <Input {...ctrl} type="url" placeholder="https://..." value={newUrl} onChange={(e) => setNewUrl(e.target.value)} />}
            </Field>
            <Field label={t('options.tracker.deadline')}>
              {(ctrl) => <Input {...ctrl} type="date" value={newDeadline} onChange={(e) => setNewDeadline(e.target.value)} />}
            </Field>
          </div>
          <div className="raf-pair">
            <Field label={t('options.tracker.company')}>
              {(ctrl) => <Input {...ctrl} maxLength={80} value={newCompany} onChange={(e) => setNewCompany(e.target.value)} />}
            </Field>
            <Field label={t('options.tracker.position')}>
              {(ctrl) => <Input {...ctrl} maxLength={80} value={newPosition} onChange={(e) => setNewPosition(e.target.value)} />}
            </Field>
          </div>
          <div className="raf-row">
            <Button variant="primary" onClick={() => void handleAdd()}>
              {t('options.tracker.add')}
            </Button>
            <Button onClick={() => setAdding(false)}>{t('options.notNow')}</Button>
          </div>
        </div>
      ) : null}

      <div className="raf-tracker-views">
        <Segmented label={t('tracker.view.label')} value={view} options={VIEWS.filter((v) => v !== 'offers' || v === view || records.some(hasOffer)).map((v) => ({ value: v, label: t(`tracker.view.${v}`) }))} onChange={chooseView} />
        {view === 'list' ? (
          <SelectInput aria-label={t('tracker.sort.label')} value={sort.key} onChange={(e) => setSort(naturalSort(e.target.value as SortKey))}>
            {(['opened', 'updated', 'next', 'deadline', 'company', 'status'] as const).map((k) => (
              <option key={k} value={k}>
                {t(`tracker.sort.${k}`)}
              </option>
            ))}
          </SelectInput>
        ) : null}
      </div>

      {view === 'list' || view === 'table' ? (
        <div className="raf-tracker-chips" role="group" aria-label={t('options.tracker.status')}>
          <button type="button" className={`raf-tracker-chip${filter === 'all' ? ' is-selected' : ''}`} aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>
            {t('options.tracker.filter.all')} ({records.length})
          </button>
          {APPLICATION_STATUSES.map((st) => (
            <button key={st} type="button" className={`raf-tracker-chip${filter === st ? ' is-selected' : ''}`} aria-pressed={filter === st} onClick={() => setFilter(st)}>
              {t(STATUS_KEY[st])} ({records.filter((r) => r.status === st).length})
            </button>
          ))}
        </div>
      ) : null}

      {(view === 'list' || view === 'table') && (starred > 0 || tags.length > 0) ? (
        <div className="raf-tracker-chips" role="group" aria-label={t('mark.tags')}>
          <button type="button" className={`raf-tracker-chip${activeMark === null ? ' is-selected' : ''}`} aria-pressed={activeMark === null} onClick={() => setMark(null)}>
            {t('mark.all')}
          </button>
          {starred > 0 ? (
            <button type="button" className={`raf-tracker-chip${activeMark && 'star' in activeMark ? ' is-selected' : ''}`} aria-pressed={activeMark !== null && 'star' in activeMark} onClick={() => setMark({ star: true })}>
              {t('mark.starred')} ({starred})
            </button>
          ) : null}
          {tags.map((x) => {
            const on = activeMark !== null && 'tag' in activeMark && activeMark.tag === x.tag;
            return (
              <button key={x.tag} type="button" className={`raf-tracker-chip${on ? ' is-selected' : ''}`} aria-pressed={on} onClick={() => setMark({ tag: x.tag })}>
                {x.tag} ({x.count})
              </button>
            );
          })}
        </div>
      ) : null}

      {loaded ? (
        <PeopleBook records={records} today={today} classes={{ box: 'raf-tracker-job', stack: 'raf-form-stack', input: 'raf-input', button: 'raf-btn', note: 'raf-caption', row: 'raf-row' }} onOpen={showRecord} company={bookAt} onShown={bookShown} />
      ) : null}

      {loaded && onWatch ? (
        <WatchList
          pages={profile?.watchPages}
          classes={{ box: 'raf-tracker-job', label: 'raf-field__label', input: 'raf-input', button: 'raf-btn', note: 'raf-caption', row: 'raf-row' }}
          onChange={onWatch}
          onOpen={(url) => window.open(url, '_blank', 'noopener')}
        />
      ) : null}

      {twice ? (
        <Notice
          action={
            <>
              <Button onClick={() => void merge(twice.kept, twice.other)}>{t('dup.merge')}</Button>
              <Button onClick={() => void patch(twice.kept.id, { distinct: [...(twice.kept.distinct ?? []), twice.other.id].slice(-20) })}>{t('dup.keep')}</Button>
            </>
          }
        >
          {t('dup.found', { a: [nameOf(twice.kept), twice.kept.position].filter(Boolean).join(' · ') })}{' '}
          <span className="raf-caption">{t('dup.where', { a: twice.kept.host, b: twice.other.host })}</span>
        </Notice>
      ) : null}

      {view === 'table' && picked.length > 0 ? (
        <div className="raf-tracker-picked" role="group" aria-label={t('tracker.table.picked', { n: picked.length })}>
          <strong>{t('tracker.table.picked', { n: picked.length })}</strong>
          <SelectInput
            aria-label={t('tracker.table.moveTo')}
            value=""
            onChange={(e) => {
              if (!e.target.value) return;
              void updateApplications(picked.map((r) => r.id), { status: e.target.value as ApplicationStatus }).then(setRecords);
            }}
          >
            <option value="">{t('tracker.table.moveTo')}</option>
            {APPLICATION_STATUSES.map((st) => (
              <option key={st} value={st}>
                {t(STATUS_KEY[st])}
              </option>
            ))}
          </SelectInput>
          <Button icon="trash" onClick={() => void remove(picked)}>
            {t('tracker.table.delete')}
          </Button>
          <Button onClick={() => setChosen(new Set())}>{t('tracker.table.clear')}</Button>
        </div>
      ) : null}

      {!loaded ? null : records.length === 0 || (view !== 'stats' && view !== 'board' && view !== 'month' && view !== 'offers' && filtered.length === 0) || (view === 'offers' && !records.some(hasOffer)) ? (
        <EmptyState icon="file-earmark-check">{t(records.length === 0 ? 'options.tracker.empty' : 'tracker.noneFound')}</EmptyState>
      ) : view === 'stats' ? (
        <>
          <StatsCard records={records} goal={profile?.settings.weeklyGoal} onGoal={onGoal}>
            <AdPay records={records} hope={activeResume?.jobIntention ?? null} classes={{ box: 'raf-form-stack', title: 'raf-caption', list: 'raf-variant-list', note: 'raf-caption', button: 'raf-linklike' }} onOpen={showRecord} />
          </StatsCard>
          {activeResume ? (
            <DemandCard records={records} resume={activeResume} classes={{ box: 'raf-tracker-job', note: 'raf-caption', button: 'raf-linklike' }} onOpen={showRecord} />
          ) : null}
          <SearchLog
            records={records}
            name={activeResume ? resumeFullName(activeResume) : ''}
            today={today}
            classes={{ box: 'raf-form-stack', field: 'raf-field', label: 'raf-field__label', input: 'raf-input', button: 'raf-btn', note: 'raf-caption', row: 'raf-row', pair: 'raf-pair' }}
            onPrint={(html) => printHtml(html)}
            onSave={(html, name) => saveText(html, `${name}.html`, 'text/html;charset=utf-8')}
          />
        </>
      ) : view === 'offers' ? (
        <OffersView records={records} onOpen={showRecord} />
      ) : view === 'month' ? (
        <MonthView records={filterApplications(records, 'all', query)} onOpen={showRecord} />
      ) : view === 'board' ? (
        <BoardView records={sortRecords(filterApplications(records, 'all', query), sort)} onOpen={showRecord} onMove={(id, status) => void patch(id, { status })} />
      ) : view === 'table' ? (
        <TableView records={filtered} sort={sort} onSort={chooseSort} chosen={chosen} onChoose={setChosen} onOpen={showRecord} />
      ) : (
        <ul className="raf-tracker-list">
          {filtered.map((rec) => (
            <RecordCard
              key={rec.id}
              record={rec}
              all={records}
              onOpen={showRecord}
              onPeople={setBookAt}
              open={openIds.has(rec.id)}
              onToggle={() =>
                setOpenIds((prev) => {
                  const next = new Set(prev);
                  if (!next.delete(rec.id)) next.add(rec.id);
                  return next;
                })
              }
              onPatch={(changes) => void patch(rec.id, changes)}
              onDelete={() => void remove([rec])}
              profile={profile}
              onLibrary={onLibrary}
              onAnswer={onAnswer}
              writing={writingId === rec.id || undefined}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
