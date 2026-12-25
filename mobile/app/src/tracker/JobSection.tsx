// What the job page said: city, pay and the description, folded away until wanted. Saved when a box is left.
import { useId, useState } from 'react';
import { JOB_TEXT_MAX, type JobInfo } from '../../../../src/tracker/schema';
import { TextFromFile } from '../../../../src/ui/TextFromFile';
import { useMT } from '../i18n';
import { readFileText } from '../resumeImport/readFileText';
import type { AppState, ApplicationRecord } from '../store/appStateStore';
import { setJob } from './model/records';

export interface JobSectionProps {
  record: ApplicationRecord;
  save: (change: (s: AppState) => AppState) => Promise<boolean>;
  now: () => number;
}

const EMPTY: Omit<JobInfo, 'savedAt'> = { text: '', city: '', salary: '' };

export function JobSection({ record, save, now }: JobSectionProps) {
  const t = useMT();
  const ids = useId();
  const stored = record.job;
  const [draft, setDraft] = useState({ ...EMPTY, ...stored });
  const [seen, setSeen] = useState(stored?.savedAt);
  // Saved from the page while this was open: show it.
  if (stored?.savedAt !== seen) {
    setSeen(stored?.savedAt);
    setDraft({ ...EMPTY, ...stored });
  }

  const store = () => {
    const next = { text: draft.text.trim(), city: draft.city.trim(), salary: draft.salary.trim() };
    if (next.text === (stored?.text ?? '') && next.city === (stored?.city ?? '') && next.salary === (stored?.salary ?? '')) return;
    void save((s) => setJob(s, record.id, next.text || next.city || next.salary ? { ...next, savedAt: now() } : null, now()));
  };

  return (
    <details className="rt-section">
      <summary className="rt-section__title">{t('tracker.job.title')}</summary>
      <div className="m-sheet-stack">
        {(['city', 'salary'] as const).map((field) => (
          <div key={field} className="m-field">
            <label className="m-label" htmlFor={`${ids}-${field}`}>
              {t(`tracker.job.${field}`)}
            </label>
            <input id={`${ids}-${field}`} className="m-input" maxLength={80} value={draft[field]} onChange={(e) => setDraft((d) => ({ ...d, [field]: e.target.value }))} onBlur={store} />
          </div>
        ))}
        <div className="m-field">
          <label className="m-label" htmlFor={`${ids}-text`}>
            {t('tracker.job.text')}
          </label>
          <textarea
            id={`${ids}-text`}
            className="m-input m-textarea rt-job__text"
            maxLength={JOB_TEXT_MAX}
            aria-describedby={`${ids}-help`}
            value={draft.text}
            onChange={(e) => setDraft((d) => ({ ...d, text: e.target.value }))}
            onBlur={store}
          />
          <p id={`${ids}-help`} className="m-help">
            {t('tracker.job.help')}
          </p>
          <TextFromFile
            read={readFileText}
            onText={(raw) => {
              const next = { ...draft, text: raw.slice(0, JOB_TEXT_MAX) };
              setDraft(next);
              void save((s) => setJob(s, record.id, { text: next.text, city: next.city.trim(), salary: next.salary.trim(), savedAt: now() }, now()));
            }}
            classes={{ button: 'm-button m-button--small', note: 'm-help' }}
          />
        </div>
      </div>
    </details>
  );
}
