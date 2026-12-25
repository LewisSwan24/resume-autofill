// The search over everything kept on this computer; a result opens where it is.
import { useEffect, useMemo, useState } from 'react';
import { findEverywhere, type Hit } from '../../src/editor/find';
import { useT, type MessageKey } from '../../src/i18n';
import type { Profile } from '../../src/schema';
import { loadApplications, type ApplicationRecord } from '../../src/tracker';
import { Input } from './ui/controls';

const GROUPS: readonly { kind: Hit['kind']; title: MessageKey }[] = [
  { kind: 'application', title: 'options.tab.tracker' },
  { kind: 'answer', title: 'options.tab.library' },
  { kind: 'resume', title: 'options.tab.editor' },
];

export function FindBox({ profile, onOpen }: { profile: Profile; onOpen: (hit: Hit) => void }) {
  const t = useT();
  const [query, setQuery] = useState('');
  const [records, setRecords] = useState<readonly ApplicationRecord[]>([]);
  const searching = query.trim() !== '';
  useEffect(() => {
    if (searching) void loadApplications().then(setRecords, () => undefined);
  }, [searching]);
  const { hits, more } = useMemo(() => findEverywhere(query, profile.resumes, profile.answerLibrary ?? [], records), [query, profile, records]);
  const open = (hit: Hit) => {
    setQuery('');
    onOpen(hit);
  };
  return (
    <search className="raf-find">
      <Input
        type="search"
        aria-label={t('find.label')}
        placeholder={t('find.label')}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setQuery('');
          else if (e.key === 'Enter' && hits[0]) open(hits[0]);
        }}
      />
      {searching ? (
        <div className="raf-card raf-find__results">
          <p className="raf-caption" role="status">
            {hits.length === 0 ? t('find.none') : more ? t('find.more') : t('find.count', { n: hits.length })}
          </p>
          {GROUPS.map(({ kind, title }) => {
            const own = hits.filter((h) => h.kind === kind);
            return own.length === 0 ? null : (
              <section key={kind} aria-label={t(title)}>
                <h2 className="raf-caption">{t(title)}</h2>
                <ul>
                  {own.map((h) => (
                    <li key={h.id}>
                      <button type="button" onClick={() => open(h)}>
                        <strong>{h.kind === 'resume' ? `${h.resumeTitle || '—'} · ${t(h.moduleKey)} · ${t(h.labelKey)}` : h.kind === 'answer' ? h.question : h.name}</strong>
                        {h.text ? <span className="raf-caption">{h.text}</span> : null}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      ) : null}
    </search>
  );
}
