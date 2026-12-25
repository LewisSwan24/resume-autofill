// What the saved jobs say they pay, beside what the applicant hopes for. Shared by both apps.
import { useMemo } from 'react';
import { useLanguage, useT } from '../i18n';
import type { JobIntention } from '../schema';
import { byCity, payGroups } from '../tracker/adPay';
import type { ApplicationRecord } from '../tracker/schema';

const SHOWN = 8;

interface Props {
  records: readonly ApplicationRecord[];
  hope: Pick<JobIntention, 'salaryMin' | 'salaryCurrency' | 'salaryPeriod'> | null;
  classes: { box?: string; title?: string; list?: string; note?: string; button?: string };
  onOpen?: ((id: string) => void) | undefined;
}

export function AdPay({ records, hope, classes: c, onOpen }: Props) {
  const t = useT();
  const language = useLanguage();
  const groups = useMemo(() => payGroups(records, hope).filter((g) => g.jobs.length >= 2), [records, hope]);
  if (groups.length === 0) return null;
  const money = (n: number, currency: string): string =>
    new Intl.NumberFormat(language === 'zh' ? 'zh-CN' : 'en-AU', { style: 'currency', currency, maximumFractionDigits: n < 100 ? 2 : 0 }).format(n);
  return (
    <div className={c.box}>
      <strong className={c.title}>{t('adPay.title')}</strong>
      {groups.map((g) => {
        const span = (low: number, high: number): string => (low === high ? money(low, g.currency) : `${money(low, g.currency)}–${money(high, g.currency)}`);
        return (
          <div key={`${g.currency} ${g.unit}`} className={c.box}>
            <p className={c.note}>
              {t('adPay.middle', { n: g.jobs.length, pay: span(g.low, g.high), unit: t(`pay.unit.${g.unit}`), least: money(g.least, g.currency), most: money(g.most, g.currency) })}
            </p>
            {g.reach !== null && g.hoped !== null ? <p className={c.note}>{t('adPay.reach', { hoped: money(g.hoped, g.currency), n: g.reach, all: g.jobs.length })}</p> : null}
            {byCity(g).length > 0 ? (
              <ul className={c.list}>
                {byCity(g)
                  .slice(0, SHOWN)
                  .map((x) => (
                    <li key={x.city} className={c.note}>
                      {t('adPay.city', { city: x.city, n: x.n, pay: span(x.low, x.high) })}
                    </li>
                  ))}
              </ul>
            ) : null}
            <details>
              <summary className={c.note}>{t('adPay.jobs')}</summary>
              <ul className={c.list}>
                {g.jobs.slice(0, 30).map((j) => {
                  const words = `${[j.company, j.position].filter(Boolean).join(' · ')}  ${span(j.low, j.high)}`;
                  return (
                    <li key={j.id} className={c.note}>
                      {onOpen ? (
                        <button type="button" className={c.button} onClick={() => onOpen(j.id)}>
                          {words}
                        </button>
                      ) : (
                        words
                      )}
                    </li>
                  );
                })}
              </ul>
            </details>
          </div>
        );
      })}
      <p className={c.note}>{t('adPay.note')}</p>
    </div>
  );
}
