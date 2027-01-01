// The 网申 tab: every application record, filtered by status chips, searched, sorted. Filter, query and
// sort live in the app's nav state so they survive tab switches; the search box feeds it after 300 ms.
import type { Profile, Resume } from '../../../../src/schema';
import { AfterAccept } from '../../../../src/ui/AfterAccept';
import { withEnding } from '../../../../src/tracker/ending';
import { OldContactCard } from '../../../../src/ui/OldContactCard';
import { resumeFullName } from '../../../../src/templates';
import { EndingStats } from '../../../../src/ui/EndingStats';
import { SourceStats } from '../../../../src/ui/SourceStats';
import { WeekGoal } from '../../../../src/ui/WeekGoal';
import { WeekReview } from '../../../../src/ui/WeekReview';
import type { WatchPage } from '../../../../src/watch/pages';
import { WatchList } from '../../../../src/ui/WatchList';
import { JobListSheet } from './JobListSheet';
import { leftUndone } from '../../../../src/tracker/paused';
import type { ResumeVersion } from '../../../../src/storage/versions';
import { RefillCard } from '../../../../src/ui/RefillCard';
import { KeptPhones } from '../../../../src/ui/KeptPhones';
import { LeftForms } from '../../../../src/ui/LeftForms';
import { ToApplyCard } from '../../../../src/ui/ToApplyCard';
import { PeopleBook } from '../../../../src/ui/PeopleBook';
import { AdPay } from '../../../../src/ui/AdPay';
import { DemandCard } from '../../../../src/ui/DemandCard';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { computeTrackerAnalytics } from '../../../../src/tracker/analytics';
import { paceOf } from '../../../../src/tracker/pace';
import { duplicatesIn, hasMark, tagsOf, type MarkFilter } from '../../../../src/tracker/join';
import { toApply } from '../../../../src/tracker/queue';
import { Icon } from '../Icon';
import { useMT } from '../i18n';
import type { AppState, ApplicationRecord, ApplicationStatus } from '../store/appStateStore';
import { IconButton, type ToastMessage } from '../ui';
import { AddApplicationSheet } from './AddApplicationSheet';
import { Agenda, eventAgenda } from './Agenda';
import { ApplicationRow } from './ApplicationRow';
import { defaultTimeZone, localDate, localTime } from './model/dates';
import { STATUSES, countByStatus, filterRecords, type StatusFilter, type TrackerSort } from './model/filters';
import { ListExportSheet } from './ListExportSheet';
import { statusWith, wallClock, withEvent, withoutEvent } from '../../../../src/tracker/events';
import type { ApplicationEvent, Paused } from '../../../../src/tracker/schema';
import { EventSheet } from './EventSheet';
import { hasOffer } from '../../../../src/tracker/offers';
import { InvitationSheet } from './InvitationSheet';
import { MonthCard } from './MonthCard';
import { OffersSheet } from './OffersSheet';
import { changeMany, displayName, mergeRecords, recordKey, setDistinct, setEnding, setEvents, setOutcome, setPaused, setSent, setStatus, takeShared } from './model/records';
import { StatusPicker } from './StatusPicker';
import type { SaveDocument } from '../settings/ExportSheet';
import './tracker.css';

export const SEARCH_DEBOUNCE_MS = 300;

export interface ApplicationsScreenProps {
  appState: AppState;
  updateAppState: (change: (s: AppState) => AppState) => Promise<boolean>;
  nav: { filter: StatusFilter; query: string; sort: TrackerSort; invitation?: string | undefined };
  onNav: (patch: Partial<{ filter: StatusFilter; query: string; sort: TrackerSort; invitation: string | undefined }>) => void;
  onOpenDetail: (id: string) => void;
  onOpenPage: (record: ApplicationRecord) => void;
  onPasteLink: () => void;
  /** For the open applications that still hold an old number or address. */
  profile?: Profile | null;
  /** The one in use, with what it inherits. */
  resume?: Resume | null;
  /** The company whose people to show, on the way from its page. */
  peopleOf?: string | null | undefined;
  onPeopleShown?: (() => void) | undefined;
  watchPages?: readonly WatchPage[] | undefined;
  onWatchPages?: ((pages: WatchPage[]) => void) | undefined;
  onOpenUrl?: (url: string) => void;
  /** The page a form was left on. */
  onOpenLeft?: (form: ApplicationRecord & { paused: Paused }) => void;
  weeklyGoal?: number | undefined;
  onWeeklyGoal?: ((goal: number | undefined) => void) | undefined;
  saveDocument?: SaveDocument;
  showToast: (toast: Omit<ToastMessage, 'id'>) => void;
  /** The earlier versions of the resumes kept on this phone. */
  loadVersions?: (() => Promise<readonly ResumeVersion[]>) | undefined;
  now?: () => number;
  timeZone?: string;
}

export function ApplicationsScreen({
  appState,
  updateAppState,
  nav,
  onNav,
  onOpenDetail,
  onOpenPage,
  onPasteLink,
  profile = null,
  resume = null,
  peopleOf,
  onPeopleShown,
  watchPages,
  onWatchPages,
  onOpenUrl = () => undefined,
  onOpenLeft,
  weeklyGoal,
  onWeeklyGoal,
  saveDocument,
  showToast,
  loadVersions,
  now = Date.now,
  timeZone,
}: ApplicationsScreenProps) {
  const t = useMT();
  const ids = useId();
  const zone = timeZone ?? defaultTimeZone();
  const [adding, setAdding] = useState(false);
  const [several, setSeveral] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [comparing, setComparing] = useState(false);
  /** An invitation read, waiting to be checked in the date sheet. */
  const [read, setRead] = useState<{ record: ApplicationRecord; event: ApplicationEvent } | null>(null);
  const [text, setText] = useState(nav.query);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onNavRef = useRef(onNav);
  onNavRef.current = onNav;

  // The query changed from outside (清除筛选, a reset): show it in the box.
  useEffect(() => {
    setText((current) => (current.trim() === nav.query.trim() ? current : nav.query));
  }, [nav.query]);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const typed = (value: string) => {
    setText(value);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      onNavRef.current({ query: value });
    }, SEARCH_DEBOUNCE_MS);
  };
  const clearSearch = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setText('');
    onNav({ query: '' });
  };

  const records = appState.applications;
  const at = now();
  const counts = useMemo(() => countByStatus(records), [records]);
  const analytics = useMemo(() => computeTrackerAnalytics(records, at), [records, at]);
  const pace = useMemo(() => paceOf(records, at), [records, at]);
  const queue = useMemo(() => toApply(records, undefined, `${localDate(at, zone)}T${localTime(at, zone)}`), [records, at, zone]);
  const [mark, setMark] = useState<MarkFilter>(null);
  const tags = useMemo(() => tagsOf(records), [records]);
  const starred = records.filter((r) => r.star).length;
  // A tag that is gone no longer hides the list.
  const activeMark = mark && (('star' in mark && starred > 0) || ('tag' in mark && tags.some((x) => x.tag === mark.tag))) ? mark : null;
  /** Null: rows open their record. */
  const [selected, setSelected] = useState<ReadonlySet<string> | null>(null);
  const [newTag, setNewTag] = useState('');
  const twice = useMemo(() => duplicatesIn(records)[0], [records]);
  const shown = useMemo(() => filterRecords(records, nav, at, zone).filter((r) => hasMark(r, activeMark)), [records, nav, at, zone, activeMark]);
  // A filter hides rows; what is ticked but hidden is not changed.
  const picked = selected ? shown.filter((r) => selected.has(r.id)) : [];
  const changePicked = (change: { status: ApplicationStatus } | { tag: string }) => {
    const before = picked;
    void updateAppState((s) => changeMany(s, new Set(before.map((r) => r.id)), change, now())).then((ok) =>
      showToast(
        ok
          ? {
              text: t('bulk.changed', { n: before.length }),
              action: { label: t('options.undo'), onClick: () => void updateAppState((s) => ({ ...s, applications: s.applications.map((r) => before.find((b) => b.id === r.id) ?? r) })) },
            }
          : { text: t('m.saveStateFailed') },
      ),
    );
  };

  return (
    <div className="m-page">
      <header className="m-header rt-header">
        <h1 className="m-title">{t('m.apps.title')}</h1>
        <div className="rt-page__actions">
          <IconButton icon="chat-left-text" label={t('invite.open')} onClick={() => setInviting(true)} />
          <IconButton icon="download" label={t('m.list.title')} onClick={() => setExporting(true)} />
          <button type="button" className="m-button rt-add" onClick={() => setAdding(true)}>
            <Icon name="plus-lg" />
            <span>{t('m.apps.add')}</span>
          </button>
        </div>
      </header>

      {records.length === 0 ? (
        <section className="m-card rt-empty">
          <h2>{t('m.apps.empty')}</h2>
          <p>{t('m.apps.emptyHint')}</p>
          <button type="button" className="m-button m-button--primary" onClick={onPasteLink}>
            <Icon name="clipboard" />
            <span>{t('m.apps.emptyPaste')}</span>
          </button>
        </section>
      ) : (
        <>
          {eventAgenda(records, at, zone).length > 0 ? (
            <section className="rt-section" aria-label={t('tracker.agenda.title')}>
              <h2 className="rt-section__title">{t('tracker.agenda.title')}</h2>
              <Agenda
                records={records}
                max={5}
                now={at}
                timeZone={zone}
                onOpenDetail={onOpenDetail}
                onAnswer={(item, result) =>
                  void updateAppState((s) => setEvents(s, item.recordId, (list) => (list ?? []).map((e) => (e.id === item.eventId ? { ...e, done: true, result } : e)), now())).then((ok) => {
                    if (!ok) showToast({ text: t('m.saveStateFailed') });
                  })
                }
              />
            </section>
          ) : null}
          {profile ? (
            <AfterAccept
              records={records}
              profile={profile}
              today={wallClock(at).slice(0, 10)}
              classes={{ box: 'm-card m-card--padded m-sheet-stack', title: 'm-label', note: 'm-help', list: 'm-sheet-stack', button: 'm-button m-button--small', row: 'm-row-actions' }}
              onOpen={onOpenDetail}
              onEnd={(ids) =>
                void updateAppState((s) =>
                  ids.reduce((next, id) => {
                    const was = next.applications.find((r) => r.id === id)?.ending;
                    return setEnding(setOutcome(next, id, 'withdrawn', now()), id, withEnding(was, { reasons: ['betterOffer'] }, now()), now());
                  }, s),
                ).then((ok) => {
                  if (!ok) showToast({ text: t('m.saveStateFailed') });
                })
              }
            />
          ) : null}
          <LeftForms
            forms={leftUndone(records)}
            onOpen={onOpenLeft}
            onForget={(form) => void updateAppState((s) => setPaused(s, form.id, undefined, now())).then((ok) => (ok ? undefined : showToast({ text: t('m.saveStateFailed') })))}
            classes={{ box: 'm-card m-card--padded m-sheet-stack', title: 'm-label', note: 'm-help', list: 'm-br-rows', row: 'm-br-cta', button: 'm-button m-button--wide', open: 'm-button m-button--primary m-button--wide' }}
          />
          {profile && loadVersions ? (
            <RefillCard
              records={records}
              resumes={profile.resumes}
              load={loadVersions}
              onOpen={(r) => onOpenDetail(r.id)}
              openText={t('refill.detail')}
              classes={{ box: 'm-card m-card--padded m-sheet-stack', title: 'm-label', note: 'm-help', list: 'm-br-rows', row: 'm-br-cta', button: 'm-button m-button--wide' }}
            />
          ) : null}
          <KeptPhones
            records={records}
            change={(how, chosen) => updateAppState((s) => chosen.reduce((next, one) => setSent(next, one.id, (sent) => how({ ...one, sent: sent ?? one.sent }), now()), s))}
            classes={{ box: 'm-card m-card--padded m-sheet-stack', title: 'm-label', note: 'm-help', row: 'm-row-actions', button: 'm-button m-button--small' }}
            onSay={(text, undo) => showToast({ text, ...(undo ? { action: { label: t('options.undo'), onClick: undo } } : {}) })}
          />
          {profile ? (
            <ToApplyCard records={records} profile={profile} classes={{ box: 'm-card m-card--padded', title: 'm-label', note: 'm-help', list: 'rt-interview', button: 'm-button m-button--small' }} onOpen={onOpenDetail} />
          ) : null}
          {profile ? (
            <OldContactCard records={records} profile={profile} load={loadVersions} classes={{ box: 'm-card m-card--padded m-sheet-stack', title: 'm-label', note: 'm-help', list: 'm-sheet-stack', button: 'm-button m-button--small' }} onWrite={onOpenDetail} />
          ) : null}
          {records.length > 0 ? <MonthCard records={records} now={at} timeZone={zone} onOpenDetail={onOpenDetail} /> : null}
          {twice ? (
            <div className="m-card m-card--padded m-sheet-stack">
              <p>
                {t('dup.found', { a: [displayName(twice.kept), twice.kept.position].filter(Boolean).join(' · ') })}{' '}
                <span className="rt-muted">{t('dup.where', { a: twice.kept.host, b: twice.other.host })}</span>
              </p>
              <div className="m-library__actions">
                <button
                  type="button"
                  className="m-button m-button--small m-button--primary"
                  onClick={() => {
                    const before = [twice.kept.id, twice.other.id].flatMap((id) => records.filter((r) => r.id === id));
                    void updateAppState((s) => mergeRecords(s, twice.kept.id, twice.other.id, now())).then((ok) =>
                      showToast(
                        ok
                          ? {
                              text: t('dup.done'),
                              action: {
                                label: t('options.undo'),
                                onClick: () => void updateAppState((s) => ({ ...s, applications: [...before, ...s.applications.filter((r) => !before.some((b) => b.id === r.id))].sort((a, b) => b.openedAt - a.openedAt) })),
                              },
                            }
                          : { text: t('m.saveStateFailed') },
                      ),
                    );
                  }}
                >
                  {t('dup.merge')}
                </button>
                <button type="button" className="m-button m-button--small" onClick={() => void updateAppState((s) => setDistinct(s, twice.kept.id, twice.other.id, now()))}>
                  {t('dup.keep')}
                </button>
              </div>
            </div>
          ) : null}
          {queue[0] ? (
            <button type="button" className="m-button m-button--wide" onClick={() => onOpenPage(queue[0]!)}>
              <Icon name="arrow-right" />
              <span>{t('m.queue.start', { name: [displayName(queue[0]), queue[0].position].filter(Boolean).join(' · '), n: queue.length })}</span>
            </button>
          ) : null}
          {records.filter(hasOffer).length > 1 ? (
            <button type="button" className="m-button m-button--wide" onClick={() => setComparing(true)}>
              {t('offer.compare')}
            </button>
          ) : null}
          <div className="rt-controls">
            <div className="rt-search">
              <label className="m-label" htmlFor={`${ids}-search`}>
                {t('m.apps.search')}
              </label>
              <div className="rt-search__box">
                <input
                  id={`${ids}-search`}
                  className="m-input"
                  type="search"
                  enterKeyHint="search"
                  autoComplete="off"
                  value={text}
                  onChange={(e) => typed(e.target.value)}
                />
                {text !== '' ? <IconButton icon="x-lg" label={t('m.apps.searchClear')} onClick={clearSearch} /> : null}
              </div>
            </div>
            <StatusPicker mode="filter" value={nav.filter} counts={counts} onChange={(filter) => onNav({ filter })} />
            {starred > 0 || tags.length > 0 ? (
              <div className="rt-chips" role="group" aria-label={t('mark.tags')}>
                <button type="button" className="rt-chip" aria-pressed={activeMark === null} onClick={() => setMark(null)}>
                  {t('mark.all')}
                </button>
                {starred > 0 ? (
                  <button type="button" className="rt-chip" aria-pressed={activeMark !== null && 'star' in activeMark} onClick={() => setMark({ star: true })}>
                    {t('mark.starred')} {starred}
                  </button>
                ) : null}
                {tags.map((x) => (
                  <button key={x.tag} type="button" className="rt-chip" aria-pressed={activeMark !== null && 'tag' in activeMark && activeMark.tag === x.tag} onClick={() => setMark({ tag: x.tag })}>
                    {x.tag} {x.count}
                  </button>
                ))}
              </div>
            ) : null}
            <div className="rt-sort">
              <span id={`${ids}-sort`} className="m-label">
                {t('m.apps.sort')}
              </span>
              <div className="m-segmented m-segmented--small" role="radiogroup" aria-labelledby={`${ids}-sort`}>
                {(['opened', 'deadline'] as const).map((sort) => (
                  <button
                    key={sort}
                    type="button"
                    role="radio"
                    aria-checked={nav.sort === sort}
                    className={nav.sort === sort ? 'm-segment m-segment--on' : 'm-segment'}
                    onClick={() => nav.sort !== sort && onNav({ sort })}
                  >
                    {t(sort === 'opened' ? 'm.apps.sortOpened' : 'm.apps.sortDeadline')}
                  </button>
                ))}
              </div>
            </div>
            <div className="m-library__actions">
              <p className="rt-count" aria-live="polite">
                {selected ? t('bulk.count', { n: picked.length }) : t('m.apps.count', { n: shown.length })}
              </p>
              {selected ? (
                <button type="button" className="m-button m-button--small" onClick={() => setSelected(new Set(picked.length === shown.length ? [] : shown.map((r) => r.id)))}>
                  {t(picked.length === shown.length ? 'bulk.none' : 'bulk.all')}
                </button>
              ) : null}
              {shown.length > 1 || selected ? (
                <button type="button" className="m-button m-button--small" onClick={() => setSelected(selected ? null : new Set())}>
                  {t(selected ? 'bulk.end' : 'bulk.start')}
                </button>
              ) : null}
            </div>
            {selected && picked.length > 0 ? (
              <div className="m-card m-card--padded m-sheet-stack">
                <div className="m-field">
                  <label className="m-label" htmlFor={`${ids}-bulk-status`}>
                    {t('bulk.status')}
                  </label>
                  <select id={`${ids}-bulk-status`} className="m-input" value="" onChange={(e) => e.target.value && changePicked({ status: e.target.value as ApplicationStatus })}>
                    <option value="" />
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {t(`m.status.${s}`)}
                      </option>
                    ))}
                  </select>
                </div>
                <form
                  className="m-field"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (newTag.trim()) changePicked({ tag: newTag });
                    setNewTag('');
                  }}
                >
                  <label className="m-label" htmlFor={`${ids}-bulk-tag`}>
                    {t('bulk.tag')}
                  </label>
                  <input id={`${ids}-bulk-tag`} className="m-input" maxLength={20} value={newTag} onChange={(e) => setNewTag(e.target.value)} />
                  <button type="submit" className="m-button m-button--small" disabled={!newTag.trim()}>
                    {t('bulk.add')}
                  </button>
                </form>
              </div>
            ) : null}
            {records.length > 0 ? (
              <div className="m-card m-card--padded">
                {/* A rate of nothing sent says nothing. */}
                {analytics.submitted > 0 ? (
                  <p className="m-row__caption">{t('m.apps.analyticsSummary', { sent: analytics.submitted, interviewRate: analytics.interviewRate, offerRate: analytics.offerRate })}</p>
                ) : null}
                {onWeeklyGoal ? (
                  <WeekGoal goal={weeklyGoal} sent={pace.weeks.at(-1)?.sent ?? 0} classes={{ box: 'm-sheet-stack', label: 'm-label', input: 'm-input', button: 'm-button m-button--small', note: 'm-help', row: 'm-row-actions' }} onGoal={onWeeklyGoal} />
                ) : null}
                <details>
                  <summary className="m-label">{t('pace.more')}</summary>
                  <WeekReview records={records} classes={{ box: 'm-sheet-stack', title: 'm-label', list: 'rt-sources', note: 'm-row__caption', button: 'm-button m-button--small', row: 'm-row-actions' }} />
                  <SourceStats records={records} classes={{ box: 'm-sheet-stack', title: 'm-label', list: 'rt-sources', note: 'm-row__caption' }} />
                  <EndingStats records={records} classes={{ box: 'm-sheet-stack', title: 'm-label', list: 'rt-sources', note: 'm-row__caption' }} />
                  <AdPay records={records} hope={resume?.jobIntention ?? null} classes={{ box: 'm-sheet-stack', title: 'm-label', list: 'rt-sources', note: 'm-row__caption', button: 'm-button m-button--small' }} onOpen={onOpenDetail} />
                  {pace.sent > 0 ? (
                    <>
                      <p className="m-row__caption">
                        {t('pace.answers', { sent: pace.sent, n: pace.answered })} {pace.medianDays === null ? '' : t('pace.median', { n: pace.medianDays })}
                      </p>
                      <ol className="rt-weeks" aria-label={t('pace.title')}>
                        {pace.weeks.map((w, i) => (
                          <li key={w.monday}>
                            <span aria-hidden="true">{w.sent || ''}</span>
                            <span className="rt-weeks__bar" aria-hidden="true" style={{ height: Math.round((w.sent / Math.max(1, ...pace.weeks.map((x) => x.sent))) * 40) }} />
                            <span className="m-row__caption" aria-label={t('pace.week', { date: w.monday, n: w.sent })}>
                              {i === pace.weeks.length - 1 ? t('pace.this') : `${Number(w.monday.slice(5, 7))}/${Number(w.monday.slice(8))}`}
                            </span>
                          </li>
                        ))}
                      </ol>
                    </>
                  ) : null}
                  {analytics.staleRecords.length > 0 ? (
                    <p className="m-row__caption">
                      {t('m.apps.staleAlert', { n: analytics.staleRecords.length })}
                    </p>
                  ) : null}
                </details>
              </div>
            ) : null}
          </div>

          <PeopleBook records={records} today={wallClock(at).slice(0, 10)} classes={{ box: 'm-card m-card--padded', title: 'm-label', stack: 'm-sheet-stack', input: 'm-input', button: 'm-button m-button--small', note: 'm-help', row: 'm-row-actions' }} onOpen={onOpenDetail} company={peopleOf} onShown={onPeopleShown} />
          {onWatchPages ? (
            <WatchList
              pages={watchPages}
              classes={{ box: 'm-card m-card--padded', title: 'm-label', label: 'm-label', input: 'm-input', button: 'm-button m-button--small', note: 'm-help', row: 'm-row-actions' }}
              onChange={onWatchPages}
              onOpen={onOpenUrl}
            />
          ) : null}
          {resume ? (
            <DemandCard records={records} resume={resume} classes={{ box: 'm-card m-card--padded', title: 'm-label', note: 'm-help', button: 'm-button m-button--small' }} onOpen={onOpenDetail} />
          ) : null}

          {shown.length === 0 ? (
            <section className="m-card rt-empty">
              <h2>{t('m.apps.noMatch')}</h2>
              <button
                type="button"
                className="m-button"
                onClick={() => {
                  clearSearch();
                  onNav({ filter: 'all', query: '' });
                }}
              >
                {t('m.apps.clearFilters')}
              </button>
            </section>
          ) : (
            <ul className="m-card rt-list" aria-label={t('m.apps.title')}>
              {shown.map((r) =>
                selected ? (
                  <li key={r.id} className="rt-row">
                    <label className="m-check">
                      <input
                        type="checkbox"
                        checked={selected.has(r.id)}
                        onChange={(e) => {
                          const next = new Set(selected);
                          if (e.target.checked) next.add(r.id);
                          else next.delete(r.id);
                          setSelected(next);
                        }}
                      />
                      <span>
                        {[displayName(r), r.position].filter(Boolean).join(' · ')} <span className="rt-muted">{t(`m.status.${r.status}`)}</span>
                      </span>
                    </label>
                  </li>
                ) : (
                  <ApplicationRow key={r.id} record={r} now={at} timeZone={zone} onOpenDetail={onOpenDetail} onOpenPage={onOpenPage} />
                ),
              )}
            </ul>
          )}
        </>
      )}

      <OffersSheet
        open={comparing}
        records={records}
        now={at}
        timeZone={zone}
        onOpenDetail={(id) => {
          setComparing(false);
          onOpenDetail(id);
        }}
        onClose={() => setComparing(false)}
      />
      <InvitationSheet
        key={nav.invitation ?? ''}
        open={inviting || nav.invitation !== undefined}
        shared={nav.invitation}
        records={records}
        now={at}
        timeZone={zone}
        onClose={() => {
          setInviting(false);
          onNav({ invitation: undefined });
        }}
        onChange={(record, change) => {
          setInviting(false);
          onNav({ invitation: undefined });
          void updateAppState((s) => {
            const next = setStatus(s, record.id, change.status, now());
            return change.outcome ? setOutcome(next, record.id, change.outcome, now()) : next;
          }).then((ok) => showToast({ text: ok ? t('news.done', { name: displayName(record) }) : t('m.saveStateFailed') }));
        }}
        onTake={(got) => {
          setInviting(false);
          onNav({ invitation: undefined });
          const had = records.some((r) => recordKey(r.url) === recordKey(got.url));
          void updateAppState((s) => takeShared(s, got, now())).then((ok) => showToast({ text: ok ? t(had ? 'rec.merged' : 'rec.added', { name: displayName(got) }) : t('m.saveStateFailed') }));
        }}
        onCancel={(record, event) => {
          setInviting(false);
          onNav({ invitation: undefined });
          void updateAppState((s) => setEvents(s, record.id, (list) => withoutEvent(list, event.id), now())).then((ok) =>
            showToast({
              text: ok ? t('invite.cancel.done', { name: displayName(record) }) : t('m.saveStateFailed'),
              ...(ok ? { action: { label: t('options.undo'), onClick: () => void updateAppState((s) => setEvents(s, record.id, (list) => withEvent(list, event), now())) } } : {}),
            }),
          );
        }}
        onRead={(record, event) => {
          setInviting(false);
          onNav({ invitation: undefined });
          setRead({ record, event });
        }}
      />
      <EventSheet
        event={read?.event ?? null}
        isNew={!read?.record.events?.some((e) => e.id === read.event.id)}
        records={records}
        onClose={() => setRead(null)}
        onDelete={() => setRead(null)}
        onSave={(event) => {
          const target = read?.record;
          setRead(null);
          if (!target) return;
          void updateAppState((s) => {
            const next = setEvents(s, target.id, (list) => withEvent(list, event), now());
            const status = next.applications.find((r) => r.id === target.id)?.status;
            return status ? setStatus(next, target.id, statusWith(status, event.kind), now()) : next;
          }).then((ok) => showToast({ text: ok ? t('invite.saved', { name: displayName(target) }) : t('m.saveStateFailed') }));
        }}
      />
      <ListExportSheet
        open={exporting}
        name={resume ? resumeFullName(resume) : ''}
        onClose={() => setExporting(false)}
        appState={appState}
        updateAppState={updateAppState}
        saveDocument={saveDocument}
        showToast={showToast}
        now={now}
        timeZone={zone}
      />
      <JobListSheet text={several} appState={appState} updateAppState={updateAppState} showToast={showToast} onClose={() => setSeveral(null)} />
      <AddApplicationSheet
        open={adding}
        onSeveral={(text) => {
          setAdding(false);
          setSeveral(text);
        }}
        onClose={() => setAdding(false)}
        appState={appState}
        updateAppState={updateAppState}
        onOpenDetail={onOpenDetail}
        showToast={showToast}
        now={now}
      />
    </div>
  );
}
