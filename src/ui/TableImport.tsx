// A list of applications kept somewhere else, as a spreadsheet file or as cells pasted from one: what was understood of it
// is shown first, and only then does it come in.
import { useId, useMemo, useRef, useState } from 'react';
import { textOfFile } from '../import/text';
import { isZip } from '../import/unzip';
import { useT } from '../i18n';
import { readJobList } from '../answers/jobList';
import { bestTable, looksLikeTable, parseCsv, readTable, type TableSource } from '../tracker/csv';
import { APPLICATION_STATUSES, type ApplicationRecord } from '../tracker/schema';
import { readXlsx } from '../tracker/xlsx';

const FILE_MAX = 10 * 1024 * 1024;
const SHOWN = 40;
const STATUS_KEY = { wish: 'options.tracker.status.wish', filling: 'options.tracker.status.filling', submitted: 'options.tracker.status.submitted', interview: 'options.tracker.status.interview', closed: 'options.tracker.status.closed' } as const satisfies Record<(typeof APPLICATION_STATUSES)[number], string>;

export interface TableImportProps {
  /** Whether the page of a row already has a record here. */
  has: (url: string) => boolean;
  newId: () => string;
  /** A message already at hand, read at once. */
  start?: string;
  classes: { box: string; button: string; primary: string; input: string; area: string; note: string; list: string; row: string };
  onTake: (records: ApplicationRecord[]) => void;
  onClose: () => void;
}

const pad = (n: number): string => String(n).padStart(2, '0');
/** A table as it is, or a message with several jobs in it made into one. */
function asTable(text: string, now: number): TableSource {
  const rows = parseCsv(text);
  const day = new Date(now);
  return (looksLikeTable(rows) ? null : readJobList(text, `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`)) ?? { rows, links: [] };
}

export function TableImport({ has, newId, start = '', classes: c, onTake, onClose }: TableImportProps) {
  const t = useT();
  const id = useId();
  const file = useRef<HTMLInputElement>(null);
  const [now] = useState(() => Date.now());
  const [pasted, setPasted] = useState(start);
  const [table, setTable] = useState<TableSource | null>(() => (start.trim() ? asTable(start, now) : null));
  const [failed, setFailed] = useState(false);
  const [links, setLinks] = useState<ReadonlyMap<number, string>>(new Map());
  const read = useMemo(() => (table ? readTable(table, newId, now, links) : null), [table, newId, now, links]);

  const open = async (picked: File | undefined) => {
    if (!picked) return;
    setFailed(false);
    setLinks(new Map());
    try {
      if (picked.size > FILE_MAX) throw new Error('too large');
      const bytes = new Uint8Array(await picked.arrayBuffer());
      setTable(isZip(bytes) ? bestTable(await readXlsx(bytes)) : asTable(await textOfFile(picked), now));
    } catch {
      setTable(null);
      setFailed(true);
    }
  };

  const updates = read ? read.records.filter((r) => has(r.url)).length : 0;
  // A row given a link moves up into the list, so its box is kept by the row it came from.
  const missing = table ? readTable(table, () => 'x', now).withoutLink.slice(0, SHOWN) : [];

  return (
    <div className={c.box}>
      <p className={c.note}>{t('table.lead')}</p>
      <div className={c.row}>
        <input
          ref={file}
          type="file"
          accept=".xlsx,.csv,.tsv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv,text/tab-separated-values,text/comma-separated-values,text/plain"
          hidden
          onChange={(e) => {
            const picked = e.target.files?.[0];
            e.target.value = '';
            void open(picked);
          }}
        />
        <button type="button" className={table ? c.button : c.primary} onClick={() => file.current?.click()}>
          {t('table.pick')}
        </button>
        <button type="button" className={c.button} onClick={onClose}>
          {t('common.close')}
        </button>
      </div>
      {table ? null : (
        <>
          <label className={c.note} htmlFor={`${id}-cells`}>
            {t('table.paste')}
          </label>
          <textarea id={`${id}-cells`} className={c.area} rows={4} value={pasted} onChange={(e) => setPasted(e.target.value)} />
          <button
            type="button"
            className={c.button}
            disabled={pasted.trim() === ''}
            onClick={() => {
              setFailed(false);
              setLinks(new Map());
              setTable(asTable(pasted, now));
            }}
          >
            {t('table.read')}
          </button>
        </>
      )}
      {failed ? (
        <p className={c.note} role="alert">
          {t('table.failed')}
        </p>
      ) : null}
      {read ? (
        <div className={c.box} role="status">
          <p>
            <strong>{t('table.found', { n: read.records.length + read.withoutLink.length + read.skipped })}</strong>
          </p>
          {read.known.length > 0 ? <p className={c.note}>{t('table.known', { list: read.known.join(t('rec.and')) })}</p> : null}
          {read.toNotes.length > 0 ? <p className={c.note}>{t('table.toNotes', { list: read.toNotes.join(t('rec.and')) })}</p> : null}
          {read.skipped > 0 ? <p className={c.note}>{t('table.skipped', { n: read.skipped })}</p> : null}
          {read.records.length > 0 ? (
            <ul className={c.list}>
              {read.records.slice(0, SHOWN).map((r) => (
                <li key={r.url}>
                  {[r.company || r.host, r.position, t(STATUS_KEY[r.status]), r.deadline ? t('table.closes', { date: r.deadline.date }) : '', r.events?.length ? t('rec.dates', { n: r.events.length }) : '', has(r.url) ? t('table.has') : ''].filter(Boolean).join(' · ')}
                </li>
              ))}
            </ul>
          ) : null}
          {read.records.length > SHOWN ? <p className={c.note}>{t('table.more', { n: read.records.length - SHOWN })}</p> : null}
          {missing.length > 0 ? (
            <>
              <p className={c.note}>{t('table.noLink', { n: read.withoutLink.length })}</p>
              {missing.map((m) => (
                <label key={m.row} className={c.row}>
                  <span>{[m.company, m.position].filter(Boolean).join(' · ')}</span>
                  <input className={c.input} type="url" inputMode="url" placeholder="https://" value={links.get(m.row) ?? ''} onChange={(e) => setLinks(new Map(links).set(m.row, e.target.value.trim()))} />
                </label>
              ))}
            </>
          ) : null}
          {read.records.length === 0 && read.withoutLink.length === 0 ? <p className={c.note}>{t('table.nothing')}</p> : null}
          <div className={c.row}>
            <button type="button" className={c.primary} disabled={read.records.length === 0} onClick={() => onTake(read.records)}>
              {updates === 0 ? t('table.add', { n: read.records.length }) : t('table.addAndUpdate', { n: read.records.length - updates, m: updates })}
            </button>
            <button
              type="button"
              className={c.button}
              onClick={() => {
                setTable(null);
                setPasted('');
              }}
            >
              {t('table.other')}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
