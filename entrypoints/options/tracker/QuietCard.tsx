// Applications nobody has answered for two weeks, longest first, with one button to write and ask.
import { useT } from '../../../src/i18n';
import { computeTrackerAnalytics, type ApplicationRecord } from '../../../src/tracker';
import { Button } from '../ui/controls';

const SHOWN = 3;

export function QuietCard({ records, onWrite }: { records: readonly ApplicationRecord[]; onWrite: (id: string) => void }) {
  const t = useT();
  const quiet = computeTrackerAnalytics(records).staleRecords.filter((r) => {
    const record = records.find((x) => x.id === r.id);
    // A form not sent yet has nobody to ask, and something on the calendar is news.
    return record && record.status !== 'filling' && !(record.events ?? []).some((e) => !e.done);
  });
  if (quiet.length === 0) return null;
  return (
    <section className="raf-agenda" aria-label={t('quiet.title')}>
      <h3 className="raf-agenda__title">{t('quiet.title')}</h3>
      <ul className="raf-agenda__list">
        {quiet.slice(0, SHOWN).map((r) => (
          <li key={r.id} className="raf-agenda__row">
            <span className="raf-agenda__when">
              <span>{t('quiet.days', { n: r.daysSinceStatusChange })}</span>
            </span>
            <span className="raf-agenda__what">
              <strong>{r.company}</strong>
              <span>{r.position}</span>
            </span>
            <span className="raf-agenda__side">
              <Button onClick={() => onWrite(r.id)}>{t('quiet.write')}</Button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
