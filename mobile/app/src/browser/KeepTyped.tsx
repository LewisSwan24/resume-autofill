// Under the report: read back the boxes the person filled by hand, and keep the ones they tick in the resume or the
// answer library. The page is read only when they ask.
import { Fragment, useState } from 'react';
import { useCutRows } from '../../../../src/ui/ReachAsk';
import { changedRows, rowsWritten } from '../../../../src/editor/changed';
import { keptNote, keptWords } from '../../../../src/ui/keptWords';
import { notTicked, rowsToRead, typedRows, type TypedRow, type TypedValue } from '../../../../src/editor/typed';
import type { FieldReport } from '../../../../src/engine/types';
import { useLanguage } from '../../../../src/i18n';
import type { Profile } from '../../../../src/schema';
import { useMT } from '../i18n';

export interface KeepTypedProps {
  fields: readonly FieldReport[];
  profile: Profile;
  resumeId: string;
  /** The page's address. */
  url: string;
  read: (fields: readonly { frameId: number; fieldId: string }[]) => Promise<TypedValue[] | null>;
  onKeep: (rows: readonly TypedRow[]) => void;
  onSay: (text: string) => void;
}

export function KeepTyped({ fields, profile, resumeId, url, read, onKeep, onSay }: KeepTypedProps) {
  const t = useMT();
  const language = useLanguage();
  const [rows, setRows] = useState<TypedRow[] | null>(null);
  const [left, setLeft] = useState<ReadonlySet<string>>(new Set());
  const cut = useCutRows({ note: 'm-help', check: 'm-check', input: 'm-input' });
  const [busy, setBusy] = useState(false);
  const asked = [...rowsToRead(fields), ...rowsWritten(fields)];
  if (asked.length === 0) return null;

  const look = async () => {
    setBusy(true);
    const values = await read(asked.map((f) => ({ frameId: f.frameId ?? 0, fieldId: f.fieldId }))).catch(() => null);
    setBusy(false);
    if (!values) return onSay(t('typed.failed'));
    const found = [...changedRows(fields, values, profile, resumeId, language), ...typedRows(fields, values, profile, resumeId, language, url)];
    setLeft(notTicked(found));
    setRows(found);
  };

  const chosen = (rows ?? []).filter((r) => !left.has(r.id)).map(cut.view);
  if (!rows || rows.length === 0) {
    return (
      <div className="m-br-cta">
        <button type="button" className="m-button m-button--wide" disabled={busy} onClick={() => void look()}>
          {t('typed.read')}
        </button>
        <p className="m-help" role="status">
          {t(rows ? 'typed.none' : 'typed.ask')}
        </p>
      </div>
    );
  }
  return (
    <div className="m-card m-card--padded m-sheet-stack">
      <p className="m-help">{t('typed.lead')}</p>
      {rows.map((row) => [row, cut.view(row)] as const).map(([row, view]) => [row, view, view] as const).map(([row, view, { id, label }]) => (
        <Fragment key={id}>
        <label className="m-check">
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
          <span className="m-row__text">
            <span className="m-row__name">{label}</span>
            <span>{keptWords(view, t)}</span>
            <span className="m-row__caption">{keptNote(view, t)}</span>
          </span>
        </label>
        {cut.note(row)}
        </Fragment>
      ))}
      <button
        type="button"
        className="m-button m-button--primary m-button--wide"
        disabled={chosen.length === 0}
        onClick={() => {
          onKeep(chosen);
          setRows(null);
        }}
      >
        {t('typed.save', { n: chosen.length })}
      </button>
      <button type="button" className="m-button m-button--wide" onClick={() => setRows(null)}>
        {t('common.cancel')}
      </button>
    </div>
  );
}
