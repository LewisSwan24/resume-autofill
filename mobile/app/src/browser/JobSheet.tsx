// The job on the page: what the resume says of what it asks for, earlier applications to the company, and one tap to
// keep the job in 网申 or to make a resume version for it. Read when the sheet opens; nothing leaves the phone.
import { otherHost } from '../../../../src/answers/frameLinks';
import { systemOf } from '../../../../src/sites/systems';
import { CompanyLimit } from '../../../../src/ui/CompanyLimit';
import { JobAsks } from '../../../../src/ui/JobAsks';
import { useEffect, useMemo, useState } from 'react';
import type { FrameJobPage } from '../../../../src/answers/jobPage';
import { useLanguage } from '../../../../src/i18n';
import type { Resume } from '../../../../src/schema';
import { analyzeResumeAgainstJd, betterResume, type AnswerValue, type JdAnalysisResult } from '../../../../src/tailor';
import { applicationsTo, recordOfPage } from '../../../../src/tracker/related';
import { Icon } from '../Icon';
import { useMT } from '../i18n';
import type { ApplicationRecord } from '../store/appStateStore';
import { defaultTimeZone, formatDate, localDate } from '../tracker/model/dates';
import { guessCompany } from '../tracker/model/guessCompany';
import { displayName, type JobInput } from '../tracker/model/records';
import { DockedSheet } from './DockedSheet';

/** What the sheet may do with the app's data; absent for the demo page. */
export interface JobActions {
  records: readonly ApplicationRecord[];
  save: (job: JobInput) => Promise<'added' | 'updated' | 'failed'>;
  /** Jobs ticked on a list page, onto the wish list; how many were new, null when it could not be saved. */
  addMany: (jobs: readonly JobInput[]) => Promise<number | null>;
  /** Puts a page that lists jobs among those to go back to. */
  watched: (url: string) => boolean;
  /** False when the address cannot be kept. */
  watch: (url: string, name: string) => boolean;
  /** Makes the version, makes it the active resume, and links it to the record. */
  /** One answer about the applicant, written into the resume. */
  answer: (resumeId: string, path: string, value: AnswerValue) => void;
  tailor: (resume: Resume, match: JdAnalysisResult, job: JobInput) => Promise<{ id: string; title: string } | null>;
}

export interface JobSheetProps {
  open: boolean;
  read: () => Promise<FrameJobPage | null>;
  /** The resume a fill would use, with what it inherits; null for the sample. */
  resume: Resume | null;
  /** All of them, to point out one that suits the job better. */
  resumes?: readonly Resume[];
  onChooseResume?: (resumeId: string) => void;
  actions: JobActions;
  onSay: (text: string) => void;
  onTailored: (resumeId: string) => void;
  onClose: () => void;
}


export function JobSheet(props: JobSheetProps) {
  const t = useMT();
  return (
    <DockedSheet open={props.open} title={t('m.job.title')} modal onClose={props.onClose}>
      {props.open ? <JobBody {...props} /> : null}
    </DockedSheet>
  );
}

function JobBody({ read, resume, resumes, onChooseResume, actions, onSay, onTailored, onClose }: JobSheetProps) {
  const t = useMT();
  const language = useLanguage();
  const [page, setPage] = useState<FrameJobPage | null | 'reading'>('reading');
  const [busy, setBusy] = useState(false);
  const [openedAt] = useState(() => Date.now());
  useEffect(() => {
    let gone = false;
    read().then(
      (answer) => !gone && setPage(answer),
      () => !gone && setPage(null),
    );
    return () => {
      gone = true;
    };
    // Read once per opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const job = page !== 'reading' ? (page?.job ?? null) : null;
  const match = useMemo(() => (job?.text && resume ? analyzeResumeAgainstJd(resume, job.text, { role: job.position }) : null), [job, resume]);

  const better = useMemo(() => (job?.text && resume && resumes ? betterResume({ resumes: [...resumes] }, resume, job) : null), [job, resume, resumes]);

  if (page === 'reading') return <p className="m-sheet-text">{t('m.job.reading')}</p>;
  if (page && !job && page.links) return <JobLinks page={page} actions={actions} onSay={onSay} />;
  if (!page || !job) return <p className="m-sheet-text">{t('m.job.none')}</p>;

  const company = job.company || guessCompany(page.title, page.url);
  const mine = recordOfPage(actions.records, page.url);
  const kept = mine?.job?.text ? mine : undefined;
  const earlier = applicationsTo(actions.records, company, mine?.id);
  const input: JobInput = { url: page.url, title: page.title, ...job, company };
  const about = [company, job.city, job.salary].filter(Boolean).join(' · ');

  const run = async (task: () => Promise<boolean>) => {
    setBusy(true);
    try {
      if (!(await task())) onSay(t('job.failed'));
    } catch {
      onSay(t('job.failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="m-sheet-stack">
      <div>
        <p className="m-br-info__host">{job.position || company || t('job.thisPage')}</p>
        {about ? <p className="m-sheet-text">{about}</p> : null}
        {job.deadline ? (
          <p className="m-sheet-text">
            {t('job.closes', { date: `${formatDate(job.deadline.date, language, Date.now(), defaultTimeZone())}${job.deadline.time ? ` ${job.deadline.time}` : ''}` })}
          </p>
        ) : null}
      </div>

      {match && match.totalKeywords > 0 ? (
        <div>
          <p>{t('job.covered', { hit: match.matchedKeywords.length, total: match.totalKeywords })}</p>
          {match.missingKeywords.length > 0 ? (
            <p className="m-help">
              {t('job.notMentioned', { list: match.missingKeywords.slice(0, 10).join(language === 'zh' ? '、' : ', ') })} {t('job.onlyTrue')}
            </p>
          ) : null}
        </div>
      ) : null}

      {job.text && resume ? (
        <JobAsks
          text={job.text}
          resume={resume}
          today={localDate(Date.now(), defaultTimeZone())}
          classes={{ box: 'm-sheet-stack', label: 'm-label', button: 'm-button m-button--small', note: 'm-help', row: 'm-row-actions', list: 'm-br-job__earlier', input: 'm-input' }}
          onAnswer={actions.answer}
        />
      ) : null}

      <CompanyLimit records={actions.records} company={company} text={job.text} except={mine?.id} now={openedAt} classes={{ label: 'm-label', note: 'm-help' }} />

      {better && onChooseResume ? (
        <div>
          <p className="m-help">{t(better.why === 'language' ? 'job.better.language' : 'job.better.covers', { title: better.title, hit: better.hit, total: better.total })}</p>
          <button
            type="button"
            className="m-button m-button--small"
            onClick={() => {
              onChooseResume(better.id);
              onSay(t('job.better.used', { title: better.title }));
            }}
          >
            {t('job.better.use')}
          </button>
        </div>
      ) : null}

      {earlier.length > 0 ? (
        <div>
          <p className="m-help">{t(earlier.length === 1 ? 'job.earlierOne' : 'job.earlier', { n: earlier.length, company })}</p>
          <ul className="m-br-job__earlier">
            {earlier.slice(0, 3).map((r) => (
              <li key={r.id}>
                {r.position || displayName(r)} · {t(`m.status.${r.status}`)}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <button
        type="button"
        className="m-button m-button--primary m-button--wide"
        disabled={busy || kept !== undefined}
        onClick={() =>
          void run(async () => {
            const result = await actions.save(input);
            if (result === 'failed') return false;
            onSay(t(result === 'added' ? 'job.saved' : 'job.updated'));
            onClose();
            return true;
          })
        }
      >
        <Icon name={kept ? 'check-lg' : 'plus-lg'} />
        <span>{t(kept ? 'job.inList' : 'job.save')}</span>
      </button>
      {resume && match ? (
        <button
          type="button"
          className="m-button m-button--wide"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              const made = await actions.tailor(resume, match, input);
              if (!made) return false;
              onTailored(made.id);
              onSay(t('job.tailored', { title: made.title }));
              onClose();
              return true;
            })
          }
        >
          {t('job.tailor')}
        </button>
      ) : null}
      {page.links ? <JobLinks page={page} actions={actions} onSay={onSay} /> : null}
    </div>
  );
}

/** A page that lists jobs: the ones kept already, and the ones ticked put on the list at once. */
function JobLinks({ page, actions, onSay }: { page: FrameJobPage; actions: JobActions; onSay: (text: string) => void }) {
  const t = useMT();
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [openedAt] = useState(() => Date.now());
  const rows = (page.links ?? []).map((link) => ({ ...link, record: recordOfPage(actions.records, link.url) }));
  const open = rows.filter((r) => !r.record);
  const picked = open.filter((r) => chosen.has(r.url));
  const company = systemOf(page.url)?.kind === 'board' ? '' : page.job?.company || guessCompany(page.title, page.url);
  const add = async () => {
    setBusy(true);
    const host = new URL(page.url).host;
    const added = await actions
      .addMany(picked.map((r) => ({ url: r.url, company: new URL(r.url).host === host ? company : '', position: r.title, city: '', salary: '', text: '' })))
      .catch(() => null);
    setBusy(false);
    if (added === null) return onSay(t('job.failed'));
    onSay(t('links.added', { n: added }));
    setChosen(new Set());
  };
  return (
    <div className="m-sheet-stack">
      <p>{t('links.title', { n: rows.length })}</p>
      {rows.length > open.length ? <p className="m-help">{t('links.known', { n: rows.length - open.length })}</p> : null}
      {rows.map((r) =>
        r.record ? (
          <p key={r.url} className="m-help">
            {r.title} · {t(`m.status.${r.record.status}`)}
          </p>
        ) : (
          <label key={r.url} className="m-check">
            <input
              type="checkbox"
              checked={chosen.has(r.url)}
              onChange={(e) => {
                const next = new Set(chosen);
                if (e.target.checked) next.add(r.url);
                else next.delete(r.url);
                setChosen(next);
              }}
            />
            <span>
              {r.title}
              {otherHost(r.url, page.url) ? <span className="m-help"> {otherHost(r.url, page.url)}</span> : null}
            </span>
          </label>
        ),
      )}
      <button type="button" className="m-button m-button--primary m-button--wide" disabled={busy || picked.length === 0} onClick={() => void add()}>
        {t('links.add', { n: picked.length })}
      </button>
      {open.length > 1 ? (
        <button type="button" className="m-button m-button--wide" onClick={() => setChosen(picked.length === open.length ? new Set() : new Set(open.map((r) => r.url)))}>
          {t(picked.length === open.length ? 'links.none' : 'links.all')}
        </button>
      ) : null}
      {actions.watched(page.url) ? (
        <p className="m-help">{t('watch.isKept')}</p>
      ) : (
        <button
          type="button"
          className="m-button m-button--wide"
          onClick={() => {
            const kept = actions.watch(page.url, company || page.title);
            onSay(t(kept ? 'watch.kept' : 'job.failed'));
          }}
        >
          {t('watch.thisPage')}
        </button>
      )}
    </div>
  );
}
