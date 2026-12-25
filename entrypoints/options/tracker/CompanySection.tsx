// Everything else kept about one company: other applications there, the way to its people, and what its interviews asked.
import { useMemo } from 'react';
import { useT } from '../../../src/i18n';
import { applicationsTo, type ApplicationRecord } from '../../../src/tracker';
import { OUTCOME_KEY, STATUS_KEY, nameOf } from './labels';

export function CompanySection({ record, all, onOpen, onPeople }: { record: ApplicationRecord; all: readonly ApplicationRecord[]; onOpen: (id: string) => void; onPeople: (company: string) => void }) {
  const t = useT();
  const others = useMemo(() => applicationsTo(all, record.company, record.id), [all, record.company, record.id]);
  if (others.length === 0) return null;
  const people = others.flatMap((r) => r.people?.contacts ?? []).filter((p) => p.name || p.email || p.phone).length;
  const asked = [...new Set(others.flatMap((r) => (r.events ?? []).flatMap((e) => (e.asked ?? []).map((a) => a.question.trim()))).filter(Boolean))];
  return (
    <details className="raf-tracker-job">
      <summary>{t('company.title', { n: others.length })}</summary>
      <div className="raf-form-stack">
        <ul>
          {others.map((r) => (
            <li key={r.id}>
              <button type="button" className="raf-linklike" onClick={() => onOpen(r.id)}>
                {r.position || nameOf(r)}
              </button>{' '}
              <span className="raf-caption">{t(r.outcome && r.outcome !== 'pending' ? OUTCOME_KEY[r.outcome] : STATUS_KEY[r.status])}</span>
            </li>
          ))}
        </ul>
        {people > 0 ? (
          <button type="button" className="raf-linklike" onClick={() => onPeople(record.company)}>
            {t('company.people', { n: people })}
          </button>
        ) : null}
        {asked.length > 0 ? (
          <div>
            <strong className="raf-caption">{t('company.asked')}</strong>
            <ul>
              {asked.map((q) => (
                <li key={q}>{q}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </details>
  );
}
