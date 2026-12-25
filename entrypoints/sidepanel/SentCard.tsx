// The page says an application went in: ask whether to mark it so. Nothing is marked without the applicant's yes.
import { useState } from 'react';
import type { FrameJobPage } from '../../src/answers/jobPage';
import { useT } from '../../src/i18n';
import { recordOfPage, updateApplication, type ApplicationRecord } from '../../src/tracker';
import { nameOf } from '../options/tracker/labels';

/** The page after a submit has another address. The form was opened on this site a short while ago. */
const RECENT_MS = 4 * 3_600_000;

function sentRecord(page: FrameJobPage, records: readonly ApplicationRecord[]): ApplicationRecord | null {
  const open = (r: ApplicationRecord) => r.status === 'filling' || r.status === 'wish';
  const own = recordOfPage(records, page.url);
  if (own) return open(own) && own.history.length > 0 ? own : null;
  let host = '';
  try {
    host = new URL(page.url).host;
  } catch {
    return null;
  }
  const recent = records.filter((r) => r.host === host && open(r) && r.history.length > 0 && Date.now() - r.openedAt < RECENT_MS);
  return recent.sort((a, b) => b.openedAt - a.openedAt)[0] ?? null;
}

export function SentCard({ page, records, onToast }: { page: FrameJobPage; records: readonly ApplicationRecord[]; onToast: (text: string) => void }) {
  const t = useT();
  const [closed, setClosed] = useState(false);
  const record = page.sent && !closed ? sentRecord(page, records) : null;
  if (!record) return null;
  return (
    <section className="raf-overview" role="status">
      <p className="raf-summary">{t('sent.ask', { name: [nameOf(record), record.position].filter(Boolean).join(' · ') })}</p>
      <div className="raf-job-actions">
        <button
          type="button"
          className="raf-btn raf-btn-primary raf-btn-small"
          onClick={() =>
            void updateApplication(record.id, { status: 'submitted' }).then(
              () => onToast(t('sent.done')),
              () => onToast(t('job.failed')),
            )
          }
        >
          {t('sent.yes')}
        </button>
        <button type="button" className="raf-btn raf-btn-small" onClick={() => setClosed(true)}>
          {t('sent.no')}
        </button>
      </div>
    </section>
  );
}
