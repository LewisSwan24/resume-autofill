// Everything else kept about one company on the phone: other applications there, the way to its people, and what its interviews asked.
import { useMemo } from 'react';
import { applicationsTo } from '../../../../src/tracker/related';
import { useMT } from '../i18n';
import type { ApplicationRecord } from '../store/appStateStore';
import { displayName } from './model/records';

export function CompanySection({ record, all, onOpen, onPeople }: { record: ApplicationRecord; all: readonly ApplicationRecord[]; onOpen: (id: string) => void; onPeople: (company: string) => void }) {
  const t = useMT();
  const others = useMemo(() => applicationsTo(all, record.company, record.id), [all, record.company, record.id]);
  if (others.length === 0) return null;
  const people = others.flatMap((r) => r.people?.contacts ?? []).filter((p) => p.name || p.email || p.phone).length;
  const asked = [...new Set(others.flatMap((r) => (r.events ?? []).flatMap((e) => (e.asked ?? []).map((a) => a.question.trim()))).filter(Boolean))];
  return (
    <details className="rt-section">
      <summary className="rt-section__title">{t('company.title', { n: others.length })}</summary>
      <ul className="m-card rt-list">
        {others.map((r) => (
          <li key={r.id}>
            <button type="button" className="rt-row__open" onClick={() => onOpen(r.id)}>
              <span className="rt-row__name">{r.position || displayName(r)}</span>
              <span className="rt-row__line">{t(`m.status.${r.status}`)}</span>
            </button>
          </li>
        ))}
      </ul>
      {people > 0 ? (
        <button type="button" className="m-button m-button--small" onClick={() => onPeople(record.company)}>
          {t('company.people', { n: people })}
        </button>
      ) : null}
      {asked.length > 0 ? (
        <>
          <h3 className="m-label">{t('company.asked')}</h3>
          <ul className="rt-interview">
            {asked.map((q) => (
              <li key={q}>{q}</li>
            ))}
          </ul>
        </>
      ) : null}
    </details>
  );
}
