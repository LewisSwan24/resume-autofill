// A page that lists jobs: which of them are on the applicant's list already, and the ones they tick put on it at once.
// The page is only read; it is never told which jobs are kept.
import { useState } from 'react';
import type { FrameJobPage } from '../../src/answers/jobPage';
import { useT } from '../../src/i18n';
import { otherHost } from '../../src/answers/frameLinks';
import type { Profile } from '../../src/schema';
import { loadProfile, saveProfile } from '../../src/storage';
import { canWatch, seenWatch, watchOf, withWatch } from '../../src/watch/pages';
import { systemOf } from '../../src/sites/systems';
import { addManualApplication, guessCompany, recordOfPage, type ApplicationRecord } from '../../src/tracker';
import { Icon } from '../../src/ui/Icon';
import { openApplicationRecord } from '../../src/ui/pages';
import { OUTCOME_KEY, STATUS_KEY } from '../options/tracker/labels';

export function JobLinksCard({ page, profile, records, onToast }: { page: FrameJobPage; profile: Profile | null; records: readonly ApplicationRecord[]; onToast: (text: string) => void }) {
  const t = useT();
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const links = page.links ?? [];
  if (links.length === 0) return null;
  const rows = links.map((link) => ({ ...link, record: recordOfPage(records, link.url) }));
  const known = rows.filter((r) => r.record).length;
  const open = rows.filter((r) => !r.record);
  const picked = open.filter((r) => chosen.has(r.url));
  /** One company's own site: every job on it is that company's. */
  const company = systemOf(page.url)?.kind === 'board' ? '' : page.job?.company || guessCompany(page.title, page.url);

  const add = async () => {
    setBusy(true);
    try {
      let added = 0;
      for (const r of picked) {
        const own = systemOf(r.url)?.kind === 'board' || new URL(r.url).host !== new URL(page.url).host ? '' : company;
        if (await addManualApplication({ url: r.url, company: own, position: r.title })) added++;
      }
      onToast(t('links.added', { n: added }));
      setChosen(new Set());
    } catch {
      onToast(t('job.failed'));
    } finally {
      setBusy(false);
    }
  };

  const watched = watchOf(profile?.watchPages, page.url);
  const watch = async () => {
    if (!canWatch(page.url)) {
      onToast(t('job.failed'));
      return;
    }
    setBusy(true);
    try {
      const current = await loadProfile();
      const now = Date.now();
      const id = crypto.randomUUID();
      // It is open now, so the first look has been had.
      const pages = withWatch(current.watchPages, { url: page.url, name: company || page.title, every: 7 }, id, now);
      await saveProfile({ ...current, watchPages: seenWatch(pages, id, now) });
      onToast(t('watch.kept'));
    } catch {
      onToast(t('job.failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <details className="raf-overview raf-job">
      <summary className="raf-job-head">
        <Icon name="briefcase" />
        <span className="raf-job-title">
          <strong>{t('links.title', { n: links.length })}</strong>
          {known > 0 ? <span className="raf-help">{t('links.known', { n: known })}</span> : null}
        </span>
        <Icon name="chevron-down" className="raf-job-chevron" />
      </summary>
      <ul className="raf-typed">
        {rows.map((r) => (
          <li key={r.url}>
            {r.record ? (
              <span>
                <button type="button" className="raf-link" onClick={() => openApplicationRecord(r.record!.id)}>
                  {r.title}
                </button>{' '}
                <span className="raf-help">{t(r.record.outcome && r.record.outcome !== 'pending' ? OUTCOME_KEY[r.record.outcome] : STATUS_KEY[r.record.status])}</span>
              </span>
            ) : (
              <label>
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
                <span>{r.title}</span>
                {otherHost(r.url, page.url) ? <span className="raf-help">{otherHost(r.url, page.url)}</span> : null}
              </label>
            )}
          </li>
        ))}
      </ul>
      <div className="raf-job-actions">
        <button type="button" className="raf-btn raf-btn-primary raf-btn-small" disabled={busy || picked.length === 0} onClick={() => void add()}>
          {t('links.add', { n: picked.length })}
        </button>
        {open.length > 1 ? (
          <button type="button" className="raf-btn raf-btn-small" onClick={() => setChosen(picked.length === open.length ? new Set() : new Set(open.map((r) => r.url)))}>
            {t(picked.length === open.length ? 'links.none' : 'links.all')}
          </button>
        ) : null}
        {profile && !watched ? (
          <button type="button" className="raf-btn raf-btn-small" disabled={busy} onClick={() => void watch()}>
            {t('watch.thisPage')}
          </button>
        ) : null}
        {watched ? <span className="raf-help">{t('watch.isKept')}</span> : null}
      </div>
    </details>
  );
}
