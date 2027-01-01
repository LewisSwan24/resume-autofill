// The job on this page: how the resume covers what it asks for, whether it is in the list, earlier applications to the
// same company, and a resume version made for it. Everything is read and compared on this computer.
import { useMemo, useState } from 'react';
import type { FrameJobPage } from '../../src/answers/jobPage';
import { useLanguage, useT } from '../../src/i18n';
import type { Profile, Resume } from '../../src/schema';
import { loadProfile, saveProfile } from '../../src/storage';
import { analyzeResumeAgainstJd, betterResume, createJobVariant, withAnswer } from '../../src/tailor';
import {
  APPLICATION_STATUSES,
  applicationsTo,
  guessCompany,
  recordOfPage,
  saveJobApplication,
  updateApplication,
  wallClock,
  withTask,
  type ApplicationRecord,
  type ApplicationStatus,
} from '../../src/tracker';
import { Icon } from '../../src/ui/Icon';
import { CompanyLimit } from '../../src/ui/CompanyLimit';
import { JobAsks } from '../../src/ui/JobAsks';
import { PageQr } from '../../src/ui/PageQr';
import { openApplicationRecord } from '../../src/ui/pages';
import { formatWhen } from '../options/format';
import { OUTCOME_KEY, STATUS_KEY, formatDay, nameOf } from '../options/tracker/labels';

const MISSING_SHOWN = 10;
const EARLIER_SHOWN = 3;

export interface JobCardProps {
  page: FrameJobPage;
  profile: Profile | null;
  /** The active resume with what it inherits. */
  resume: Resume | null;
  records: readonly ApplicationRecord[];
  /** Folded while a fill report needs the room. */
  startOpen: boolean;
  onToast: (text: string) => void;
}

export function JobCard({ page, profile, resume, records, startOpen, onToast }: JobCardProps) {
  const t = useT();
  const language = useLanguage();
  const [open, setOpen] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [openedAt] = useState(() => Date.now());
  const { job } = page;
  const company = job?.company || guessCompany(page.title, page.url);
  const mine = recordOfPage(records, page.url);
  const earlier = useMemo(() => applicationsTo(records, company, mine?.id), [records, company, mine?.id]);
  const match = useMemo(() => (job && resume && job.text ? analyzeResumeAgainstJd(resume, job.text, { role: job.position }) : null), [job, resume]);

  const better = useMemo(() => (job?.text && resume && profile ? betterResume(profile, resume, job) : null), [job, resume, profile]);

  // Nothing known about this page: no card.
  if (!job && !mine && earlier.length === 0) return null;

  const position = job?.position || mine?.position || '';
  // With no job title found the company stands in the first line already.
  const where = [position ? (mine ? nameOf(mine) : company) : '', job?.city, job?.salary, job?.deadline ? t('job.closes', { date: `${formatDay(job.deadline.date, language)}${job.deadline.time ? ` ${job.deadline.time}` : ''}` }) : '']
    .filter(Boolean)
    .join(' · ');

  const run = async (task: () => Promise<string>) => {
    setBusy(true);
    try {
      onToast(await task());
    } catch {
      onToast(t('job.failed'));
    } finally {
      setBusy(false);
    }
  };

  const keep = () =>
    run(async () => {
      const saved = await saveJobApplication({ url: page.url, title: page.title, company, position, city: job?.city ?? '', salary: job?.salary ?? '', text: job?.text ?? '', ...(job?.deadline ? { deadline: job.deadline } : {}) });
      if (!saved) throw new Error('not a web page');
      return t(saved.added ? 'job.saved' : 'job.updated');
    });

  const tailor = () =>
    run(async () => {
      if (!resume || !match) throw new Error('no resume');
      // Read again: the profile page may have changed it since the panel did.
      const current = await loadProfile();
      const source = current.resumes.find((r) => r.id === resume.id);
      if (!source) throw new Error('gone');
      const { profile: next, variant } = createJobVariant(current, source, match, { company });
      await saveProfile(next);
      const saved = await saveJobApplication({ url: page.url, title: page.title, company, position, city: job?.city ?? '', salary: job?.salary ?? '', text: job?.text ?? '', ...(job?.deadline ? { deadline: job.deadline } : {}) });
      if (saved) await updateApplication(saved.record.id, { variantId: variant.id, variantTitle: variant.title });
      return t('job.tailored', { title: variant.title });
    });

  const useBetter = (id: string) =>
    run(async () => {
      const current = await loadProfile();
      const chosen = current.resumes.find((r) => r.id === id);
      if (!chosen) throw new Error('gone');
      await saveProfile({ ...current, activeResumeId: id });
      return t('job.better.used', { title: chosen.title });
    });

  const madeFor = mine?.variantId ? profile?.resumes.find((r) => r.id === mine.variantId && r.variantOf) : undefined;

  return (
    <details className="raf-overview raf-job" open={open ?? startOpen} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="raf-job-head">
        <Icon name="briefcase" />
        <span className="raf-job-title">
          <strong>{position || company || t('job.thisPage')}</strong>
          {where ? <span className="raf-help">{where}</span> : null}
        </span>
        <Icon name="chevron-down" className="raf-job-chevron" />
      </summary>

      {match && match.totalKeywords > 0 ? (
        <div className="raf-job-match">
          <p className="raf-summary">{t('job.covered', { hit: match.matchedKeywords.length, total: match.totalKeywords })}</p>
          <span className="raf-job-bar" aria-hidden="true">
            <span style={{ width: `${match.matchScore}%` }} />
          </span>
          {match.missingKeywords.length > 0 ? (
            <p className="raf-help">
              {t('job.notMentioned', { list: match.missingKeywords.slice(0, MISSING_SHOWN).join(language === 'zh' ? '、' : ', ') })}{' '}
              {t('job.onlyTrue')}
            </p>
          ) : null}
        </div>
      ) : null}

      {job?.text && resume ? (
        <JobAsks
          text={job.text}
          resume={resume}
          today={wallClock().slice(0, 10)}
          classes={{ box: 'raf-job-match', label: 'raf-summary', button: 'raf-btn raf-btn-small', note: 'raf-help', row: 'raf-job-actions', list: 'raf-job-asks', input: 'raf-input' }}
          onAnswer={(resumeId, path, value) =>
            void loadProfile()
              .then((current) => saveProfile(withAnswer(current, resumeId, path, value)))
              .then(
                () => onToast(t('asks.kept')),
                () => onToast(t('job.failed')),
              )
          }
          onTasks={
            mine
              ? (words) =>
                  void updateApplication(mine.id, { tasks: words.reduce((list, w) => withTask(list, w, crypto.randomUUID()), mine.tasks ?? []) }).then(
                    () => onToast(t('asks.added')),
                    () => onToast(t('job.failed')),
                  )
              : undefined
          }
        />
      ) : null}

      <CompanyLimit
        records={records}
        company={company}
        text={job?.text ?? mine?.job?.text ?? ''}
        except={mine?.id}
        now={openedAt}
        classes={{ box: 'raf-job-match', label: 'raf-summary', note: 'raf-help' }}
      />

      {better && !madeFor ? (
        <div className="raf-job-match">
          <p className="raf-help">{t(better.why === 'language' ? 'job.better.language' : 'job.better.covers', { title: better.title, hit: better.hit, total: better.total })}</p>
          <button type="button" className="raf-btn raf-btn-small" disabled={busy} onClick={() => void useBetter(better.id)}>
            {t('job.better.use')}
          </button>
        </div>
      ) : null}

      {earlier.length > 0 ? (
        <div className="raf-job-earlier">
          <p className="raf-help">{t(earlier.length === 1 ? 'job.earlierOne' : 'job.earlier', { n: earlier.length, company })}</p>
          <ul>
            {earlier.slice(0, EARLIER_SHOWN).map((r) => (
              <li key={r.id}>
                <button type="button" className="raf-link" onClick={() => openApplicationRecord(r.id)}>
                  {r.position || nameOf(r)}
                </button>{' '}
                <span className="raf-help">
                  {t(r.outcome && r.outcome !== 'pending' ? OUTCOME_KEY[r.outcome] : STATUS_KEY[r.status])} · {formatWhen(r.statusAt, language, t('tracker.day.today'))}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="raf-job-actions">
        {mine ? (
          <>
            <label className="raf-job-status">
              <span className="raf-help">{t('job.inList')}</span>
              <select
                className="raf-inspector-select"
                value={mine.status}
                onChange={(e) => void updateApplication(mine.id, { status: e.target.value as ApplicationStatus }).catch(() => onToast(t('job.failed')))}
              >
                {APPLICATION_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {t(STATUS_KEY[s])}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" className="raf-btn raf-btn-small" onClick={() => openApplicationRecord(mine.id)}>
              {t('job.openRecord')}
            </button>
            {job?.text && !mine.job?.text ? (
              <button type="button" className="raf-btn raf-btn-small" disabled={busy} onClick={() => void keep()}>
                {t('job.keepText')}
              </button>
            ) : null}
          </>
        ) : (
          <button type="button" className="raf-btn raf-btn-primary raf-btn-small" disabled={busy} onClick={() => void keep()}>
            {t('job.save')}
          </button>
        )}
        {madeFor ? (
          <span className="raf-help">{t('job.madeFor', { title: madeFor.title })}</span>
        ) : match ? (
          <button type="button" className="raf-btn raf-btn-small" disabled={busy} onClick={() => void tailor()}>
            {t('job.tailor')}
          </button>
        ) : null}
        <button type="button" className="raf-btn raf-btn-small" aria-expanded={showQr} onClick={() => setShowQr((v) => !v)}>
          {t('qr.toPhone')}
        </button>
      </div>
      {mine ? (
        <div className="raf-job-quick" key={mine.id}>
          <label>
            <span className="raf-help">{t('quick.deadline')}</span>
            <input
              className="raf-input"
              type="date"
              value={mine.deadline?.date ?? ''}
              onChange={(e) => {
                const date = e.target.value;
                void updateApplication(mine.id, { deadline: date ? { date, ...(mine.deadline?.time ? { time: mine.deadline.time } : {}) } : undefined }).catch(() => onToast(t('job.failed')));
              }}
            />
          </label>
          <label>
            <span className="raf-help">{t('quick.note')}</span>
            <textarea
              key={mine.notes}
              className="raf-textarea"
              rows={2}
              maxLength={1000}
              placeholder={t('quick.notePlaceholder')}
              defaultValue={mine.notes}
              onBlur={(e) => {
                const notes = e.target.value;
                if (notes !== mine.notes) void updateApplication(mine.id, { notes }).then(() => onToast(t('quick.saved')), () => onToast(t('job.failed')));
              }}
            />
          </label>
        </div>
      ) : null}
      {showQr ? <PageQr url={page.url} /> : null}
    </details>
  );
}
