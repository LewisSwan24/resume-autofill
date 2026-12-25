// The people from all applications in one list, with their addresses, and the account used on each site. Shared by both apps.
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useT } from '../i18n';
import { accounts, everyone, findPeople } from '../tracker/peopleBook';
import type { ApplicationRecord } from '../tracker/schema';

const SHOWN = 40;

interface Props {
  records: readonly ApplicationRecord[];
  /** 'YYYY-MM-DD'. */
  today: string;
  classes: { box?: string; title?: string; stack?: string; input: string; button: string; note?: string; row?: string };
  onOpen: (id: string) => void;
  /** Come from a company's page: opened at its people. */
  company?: string | null | undefined;
  onShown?: (() => void) | undefined;
}

export function PeopleBook({ records, today, classes: c, onOpen, company, onShown }: Props) {
  const t = useT();
  const id = useId();
  const [query, setQuery] = useState('');
  const [said, setSaid] = useState('');
  const copy = (text: string) => {
    navigator.clipboard.writeText(text).then(
      () => setSaid(t('book.copied', { what: text })),
      () => setSaid(t('book.noCopy')),
    );
  };
  const box = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (!company || !box.current) return;
    setQuery(company);
    box.current.open = true;
    box.current.scrollIntoView?.({ block: 'start' });
    onShown?.();
  }, [company, onShown]);
  const people = useMemo(() => everyone(records, today), [records, today]);
  const logins = useMemo(() => accounts(records), [records]);
  const found = useMemo(() => findPeople(people, query), [people, query]);
  if (people.length === 0 && logins.length === 0) return null;
  return (
    <details ref={box} className={c.box}>
      <summary className={c.title}>{t('book.title', { n: people.length })}</summary>
      <div className={c.stack}>
        <p className={c.note}>{t('book.lead')}</p>
        {people.length > 5 || query ? <input id={`${id}-find`} className={c.input} type="search" aria-label={t('book.find')} placeholder={t('book.find')} value={query} maxLength={80} onChange={(e) => setQuery(e.target.value)} /> : null}
        {people.length > 0 && found.length === 0 ? <p className={c.note}>{t('book.none')}</p> : null}
        {found.slice(0, SHOWN).map((p) => (
          <div key={p.key} className={c.stack}>
            <strong>{[p.name || p.role || t('book.nameless'), p.name ? p.role : ''].filter(Boolean).join(' · ')}</strong>
            <div className={c.row}>
              {[p.email, p.phone].filter(Boolean).map((way) => (
                <button key={way} type="button" className={c.button} aria-label={t('book.copy', { what: way })} onClick={() => copy(way)}>
                  {way}
                </button>
              ))}
              {p.at.slice(0, 4).map((a) => (
                <button key={a.id} type="button" className={c.button} onClick={() => onOpen(a.id)}>
                  {[a.company, a.position].filter(Boolean).join(' · ') || t('book.open')}
                </button>
              ))}
            </div>
            {p.last || p.next ? <span className={c.note}>{[p.last ? t('book.last', { day: p.last }) : '', p.next ? t('book.next', { day: p.next }) : ''].filter(Boolean).join(' · ')}</span> : null}
          </div>
        ))}
        <p className={c.note} role="status">
          {said}
        </p>
        {found.length > SHOWN ? <p className={c.note}>{t('book.more', { n: found.length - SHOWN })}</p> : null}
        {logins.length > 0 ? (
          <>
            <strong>{t('book.accounts')}</strong>
            {logins.map((a) => (
              <div key={`${a.id} ${a.login}`} className={c.row}>
                <button type="button" className={c.button} onClick={() => onOpen(a.id)}>
                  {a.site || a.company || t('book.open')}
                </button>
                <span className={c.note}>{a.login}</span>
              </div>
            ))}
          </>
        ) : null}
      </div>
    </details>
  );
}
