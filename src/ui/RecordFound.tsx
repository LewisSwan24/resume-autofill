// A pasted or shared text that holds an application from another device: what it says, and one button to take it.
import { useMemo } from 'react';
import { useT } from '../i18n';
import { guessCompany } from '../tracker/guessCompany';
import { readRecordCode } from '../tracker/recordCode';
import type { ApplicationRecord } from '../tracker/schema';

export interface RecordFoundProps {
  text: string;
  /** The record of the same page here, if there is one. */
  mineFor: (url: string) => ApplicationRecord | undefined;
  now: number;
  classes: { box: string; button: string; note: string };
  onTake: (got: ApplicationRecord) => void;
}

const newId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `q-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`);

export function RecordFound({ text, mineFor, now, classes: c, onTake }: RecordFoundProps) {
  const t = useT();
  const got = useMemo(() => readRecordCode(text, now, newId, (url) => guessCompany(undefined, url)), [text, now]);
  if (!got) {
    return (
      <p className={c.note} role="alert">
        {t('rec.broken')}
      </p>
    );
  }
  const mine = mineFor(got.url);
  const says = [
    got.deadline ? `${t('options.tracker.deadline')} ${got.deadline.date} ${got.deadline.time ?? ''}`.trim() : '',
    got.events?.length ? t('rec.dates', { n: got.events.length }) : '',
    got.tasks?.length ? t('rec.tasks', { n: got.tasks.length }) : '',
    got.notes ? t('rec.withNotes') : '',
  ].filter(Boolean);
  return (
    <div className={c.box} role="status">
      <p>
        <strong>{[got.company || got.host, got.position].filter(Boolean).join(' · ')}</strong>
      </p>
      <p className={c.note}>{got.host}</p>
      {says.length > 0 ? <p className={c.note}>{says.join(' · ')}</p> : null}
      {mine ? <p className={c.note}>{t('rec.have')}</p> : null}
      <button type="button" className={c.button} onClick={() => onTake(got)}>
        {t(mine ? 'rec.merge' : 'rec.add')}
      </button>
    </div>
  );
}
