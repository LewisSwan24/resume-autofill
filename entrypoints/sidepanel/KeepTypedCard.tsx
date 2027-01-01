// After the applicant filled the blanks by hand: read those boxes back, show where each value would go, and keep the
// ones they tick. The page is read only when they ask.
import { useState } from 'react';
import { keepTyped, rowsToRead, typedRows, type TypedRow } from '../../src/editor';
import { notTicked } from '../../src/editor/typed';
import { changedRows, rowsWritten } from '../../src/editor/changed';
import { keptNote, keptWords } from '../../src/ui/keptWords';
import { useCutRows } from '../../src/ui/ReachAsk';
import type { FieldReport } from '../../src/engine/types';
import { useLanguage, useT } from '../../src/i18n';
import { sendToBackground } from '../../src/messaging';
import { loadProfile, saveProfile } from '../../src/storage';

export function KeepTypedCard({ tabId, url, fields, company, onToast }: { tabId: number; url: string; fields: readonly FieldReport[]; company: string; onToast: (text: string) => void }) {
  const t = useT();
  const language = useLanguage();
  const [found, setFound] = useState<TypedRow[] | null>(null);
  const [left, setLeft] = useState<ReadonlySet<string>>(new Set());
  const cut = useCutRows({ note: 'raf-help', check: 'raf-help', input: 'raf-input' });
  const [busy, setBusy] = useState(false);
  const rows = [...rowsToRead(fields), ...rowsWritten(fields)];
  if (rows.length === 0) return null;

  const read = async () => {
    setBusy(true);
    try {
      const asked = rows.map((f) => ({ frameId: f.frameId ?? 0, fieldId: f.fieldId }));
      const values = await sendToBackground({ type: 'fields:read', tabId, fields: asked, blank: true });
      if (!Array.isArray(values)) throw new Error('no answer');
      const profile = await loadProfile();
      const typed = [...changedRows(fields, values, profile, profile.activeResumeId, language), ...typedRows(fields, values, profile, profile.activeResumeId, language, url)];
      setFound(typed);
      setLeft(notTicked(typed));
    } catch {
      onToast(t('typed.failed'));
    } finally {
      setBusy(false);
    }
  };

  const chosen = (found ?? []).filter((f) => !left.has(f.id)).map(cut.view);
  const save = async () => {
    setBusy(true);
    try {
      const profile = await loadProfile();
      await saveProfile(keepTyped(profile, chosen, profile.activeResumeId, company));
      onToast(t('typed.saved', { n: chosen.length }));
      setFound(null);
    } catch {
      onToast(t('job.failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="raf-overview" aria-label={t('typed.ask')}>
      {found === null ? (
        <>
          <p className="raf-help">{t('typed.ask')}</p>
          <div className="raf-job-actions">
            <button type="button" className="raf-btn raf-btn-small" disabled={busy} onClick={() => void read()}>
              {t('typed.read')}
            </button>
          </div>
        </>
      ) : found.length === 0 ? (
        <>
          <p className="raf-help" role="status">
            {t('typed.none')}
          </p>
          <div className="raf-job-actions">
            <button type="button" className="raf-btn raf-btn-small" disabled={busy} onClick={() => void read()}>
              {t('typed.read')}
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="raf-help">{t('typed.lead')}</p>
          <ul className="raf-typed">
            {found.map((row) => [row, cut.view(row)] as const).map(([row, view]) => [row, view, view] as const).map(([row, view, { id, label }]) => (
              <li key={id}>
                <label>
                  <input
                    type="checkbox"
                    checked={!left.has(id)}
                    onChange={(e) => {
                      const next = new Set(left);
                      if (e.target.checked) next.delete(id);
                      else next.add(id);
                      setLeft(next);
                    }}
                  />
                  <span>
                    <strong>{label}</strong>
                    <span className="raf-typed__value">{keptWords(view, t)}</span>
                    <span className="raf-help">{keptNote(view, t)}</span>
                  </span>
                </label>
                {cut.note(row)}
              </li>
            ))}
          </ul>
          <div className="raf-job-actions">
            <button type="button" className="raf-btn raf-btn-primary raf-btn-small" disabled={busy || chosen.length === 0} onClick={() => void save()}>
              {t('typed.save', { n: chosen.length })}
            </button>
            <button type="button" className="raf-btn raf-btn-small" onClick={() => setFound(null)}>
              {t('common.cancel')}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
