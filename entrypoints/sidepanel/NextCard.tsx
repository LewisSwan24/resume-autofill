// Once this page is dealt with, or is none of the list's, the next job to apply to, in this same tab.
import { browser } from 'wxt/browser';
import { useLanguage, useT } from '../../src/i18n';
import { recordOfPage, toApply, type ApplicationRecord } from '../../src/tracker';
import { formatDay, nameOf } from '../options/tracker/labels';

export function NextCard({ tabId, url, records }: { tabId: number; url: string; records: readonly ApplicationRecord[] }) {
  const t = useT();
  const language = useLanguage();
  const mine = recordOfPage(records, url);
  // Still at work on this one.
  if (!mine || mine.status === 'wish' || mine.status === 'filling') return null;
  const queue = toApply(records, mine.id);
  const next = queue[0];
  if (!next) return null;
  return (
    <section className="raf-overview">
      <p className="raf-help">
        {t('queue.left', { n: queue.length })}
        {next.deadline ? ` · ${t('job.closes', { date: formatDay(next.deadline.date, language) })}` : ''}
      </p>
      <div className="raf-job-actions">
        <button type="button" className="raf-btn raf-btn-small" onClick={() => void browser.tabs.update(tabId, { url: next.url })}>
          {t('queue.next', { name: [nameOf(next), next.position].filter(Boolean).join(' · ') })}
        </button>
      </div>
    </section>
  );
}
