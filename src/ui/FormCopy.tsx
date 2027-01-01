// After a form file is saved: keep its answers with the application it was for, to read again before an interview.
// Which application is the person's to say. One is picked beforehand only when the form itself names its company.
import { useEffect, useId, useState } from 'react';
import { useT } from '../i18n';
import { recordsNamed } from '../tracker/invitation';
import { companyKey } from '../tracker/related';
import type { ApplicationRecord, SentRow } from '../tracker/schema';
import type { FormRow } from '../wordForm/copy';
import { cutRows, foundInRows } from '../tracker/sent';
import { Icon } from './Icon';
import { ReachAsk } from './ReachAsk';

export interface FormCopies {
  /** The applications as they are now. */
  load: () => Promise<readonly ApplicationRecord[]>;
  /** Adds the answers to what is kept with one. False when it could not be saved. */
  add: (recordId: string, rows: readonly SentRow[], withPhones: boolean) => Promise<boolean>;
}

export interface FormCopyProps {
  copies: FormCopies;
  rows: readonly FormRow[];
  /** What the form says of itself: its file name and headings, never the applicant's answers, which name other companies. */
  about: string;
  classes: { box: string; button: string; note: string; row: string; label: string; select: string; heading: string; field: string; pick?: string; check: string; tick?: string };
  onSay: (text: string) => void;
  onDone: () => void;
}

const nameOf = (r: ApplicationRecord): string => [r.company || r.host, r.position].filter(Boolean).join(' · ');

/** The one application whose company the form names, or null when there is none or more than one. */
export function formIsFor(records: readonly ApplicationRecord[], about: string): string | null {
  const text = companyKey(about);
  const named = recordsNamed(records, about).filter((r) => text.includes(companyKey(r.company)) && companyKey(r.company).length >= 2);
  return named.length === 1 ? named[0]!.id : null;
}

export function FormCopy({ copies, rows, about, classes: c, onSay, onDone }: FormCopyProps) {
  const t = useT();
  const id = useId();
  const [records, setRecords] = useState<readonly ApplicationRecord[]>([]);
  const [chosen, setChosen] = useState('');
  const [busy, setBusy] = useState(false);
  const [withPhones, setWithPhones] = useState(false);
  const [asking, setAsking] = useState(false);
  const { load } = copies;
  useEffect(() => {
    let gone = false;
    load().then(
      (all) => {
        if (gone) return;
        const open = all.filter((r) => r.status !== 'closed').sort((a, b) => b.updatedAt - a.updatedAt);
        setRecords(open);
        setChosen(formIsFor(open, about) ?? '');
      },
      () => undefined,
    );
    return () => {
      gone = true;
    };
    // Once for each saved form: a list that changes meanwhile must not change what was picked.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (records.length === 0 || rows.length === 0) return null;

  const chosenRows = rows.filter((r) => withPhones || !r.reach);
  const found = withPhones ? [] : foundInRows(chosenRows);
  const keep = async (kept: readonly SentRow[], whole: boolean) => {
    if (kept.length === 0) return onSay(t('sentCopy.nothing'));
    setBusy(true);
    const saved = await copies.add(chosen, kept, whole).catch(() => false);
    setBusy(false);
    onSay(saved ? t('sentCopy.saved', { n: kept.length }) : t('wordForm.failed'));
    if (saved) onDone();
  };
  return (
    <section className={c.box} aria-label={t('wordForm.copyTitle')}>
      <h3 className={c.heading}>{t('wordForm.copyTitle')}</h3>
      <p className={c.note}>{t('wordForm.copyLead')}</p>
      <div className={c.field}>
        <label className={c.label} htmlFor={id}>
          {t('wordForm.copyFor')}
        </label>
        <span className={c.pick}>
          <select id={id} className={c.select} value={chosen} onChange={(e) => setChosen(e.target.value)}>
            <option value="">{t('wordForm.copyChoose')}</option>
            {records.map((r) => (
              <option key={r.id} value={r.id}>
                {nameOf(r)}
              </option>
            ))}
          </select>
          {c.pick ? <Icon name="chevron-down" className={`${c.pick}__chevron`} /> : null}
        </span>
      </div>
      {rows.some((r) => r.reach) ? (
        <label className={c.check}>
          <input type="checkbox" className={c.tick} checked={withPhones} onChange={(e) => setWithPhones(e.target.checked)} /> {t('sentCopy.withPhones')}
        </label>
      ) : null}
      {asking && found.length > 0 ? (
        <ReachAsk found={found} busy={busy || !chosen} onChoose={(cut) => void keep(cut ? cutRows(chosenRows) : chosenRows, !cut)} classes={{ note: c.note, row: c.row, button: c.button }} />
      ) : (
        <div className={c.row}>
          <button type="button" className={c.button} disabled={busy || !chosen || chosenRows.length === 0} onClick={() => (found.length > 0 ? setAsking(true) : void keep(chosenRows, withPhones))}>
            {t('sentCopy.keep')}
          </button>
        </div>
      )}
    </section>
  );
}
