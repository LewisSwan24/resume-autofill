// What is left of an offer after tax, with the few things it depends on. Shared by the extension and the phone app.
import { useId, useState } from 'react';
import { useLanguage, useT } from '../i18n';
import { formatPay } from '../tracker/offers';
import type { Offer } from '../tracker/schema';
import { keepTerms, parseTerms, readTerms, takeHome, type TakeHomeTerms } from '../tracker/takeHome';

interface Props {
  offer: Offer;
  /** A local YYYY-MM-DD. */
  today: string;
  classes: { box: string; field?: string; label: string; input: string; note: string; list?: string };
}

export function TakeHome({ offer, today, classes: c }: Props) {
  const t = useT();
  const language = useLanguage();
  const id = useId();
  const [terms, setTerms] = useState(readTerms);
  const left = takeHome(offer, terms, today);
  if (!left) return null;
  const set = (change: Partial<TakeHomeTerms>) => {
    const next = parseTerms({ ...terms, ...change });
    setTerms(next);
    keepTerms(next);
  };
  const money = (n: number) => formatPay(n, offer.currency, language);
  const number = (key: 'housingFund' | 'insurance' | 'contributionBase' | 'deductions', max: number) => (
    <div className={c.field}>
      <label className={c.label} htmlFor={`${id}-${key}`}>
        {t(`takeHome.${key}`)}
      </label>
      <input
        id={`${id}-${key}`}
        className={c.input}
        type="number"
        inputMode="decimal"
        min={0}
        max={max}
        step="any"
        defaultValue={terms[key] ?? ''}
        onBlur={(e) => {
          const text = e.target.value.trim();
          const n = Number(text);
          if (text === '') set({ [key]: key === 'contributionBase' ? null : 0 });
          else if (Number.isFinite(n) && n >= 0 && n <= max) set({ [key]: n });
          else e.target.value = String(terms[key] ?? '');
        }}
      />
    </div>
  );
  return (
    <details className="raf-marks">
      <summary>{t('takeHome.title', { pay: money(left.net), year: left.year })}</summary>
      <div className={c.box}>
        <ul className={c.list} role="status">
          <li>{t('takeHome.month', { pay: money(left.netMonth) })}</li>
          <li>{t('takeHome.tax', { pay: money(left.tax) })}</li>
          {left.place === 'china' ? <li>{t('takeHome.contributions', { pay: money(left.contributions) })}</li> : <li>{t('takeHome.super', { pay: money(left.superPaid) })}</li>}
          {left.bonusAlone === null ? null : <li>{t(left.bonusAlone ? 'takeHome.bonusAlone' : 'takeHome.bonusTogether')}</li>}
        </ul>
        {left.place === 'china' ? (
          <>
            {number('housingFund', 12)}
            {number('insurance', 20)}
            {number('contributionBase', 1_000_000)}
            {number('deductions', 100_000)}
          </>
        ) : (
          <label>
            <input type="checkbox" checked={terms.superInside} onChange={(e) => set({ superInside: e.target.checked })} /> {t('takeHome.superInside')}
          </label>
        )}
        <p className={c.note}>{t(left.place === 'china' ? 'takeHome.howChina' : 'takeHome.howAustralia')}</p>
      </div>
    </details>
  );
}
