// What a wage by the hour comes to in a year, and the other way round: forms ask for one and people know the other.
// Shared by the extension and the phone app. Nothing here is kept unless it is put into the resume.
import { useId, useState } from 'react';
import { useLanguage, useT } from '../i18n';
import { formatPay } from '../tracker/offers';
import { PAY_UNITS, TERMS_AU, TERMS_ZH, convertPay, type PayTerms, type PayUnit } from '../tracker/payConvert';

interface Props {
  currency: string;
  /** Mainland China's way of counting, else 52 weeks a year. */
  china: boolean;
  classes: { box: string; field?: string; label: string; input: string; button: string; note: string; row: string; list?: string };
  /** Absent where there is nowhere to put it. */
  onUse?: ((amount: number, period: 'month' | 'year') => void) | undefined;
}

export function PayConvert({ currency, china, classes: c, onUse }: Props) {
  const t = useT();
  const language = useLanguage();
  const id = useId();
  const [amount, setAmount] = useState('');
  const [unit, setUnit] = useState<PayUnit>(china ? 'month' : 'hour');
  const [terms, setTerms] = useState<Pick<PayTerms, 'hoursPerWeek' | 'monthsPerYear'>>(china ? TERMS_ZH : TERMS_AU);
  const all = convertPay(Number(amount), unit, { ...(china ? TERMS_ZH : TERMS_AU), ...terms });
  const money = (n: number): string => (n < 100 ? `${new Intl.NumberFormat(language === 'zh' ? 'zh-CN' : 'en-AU', { style: 'currency', currency, maximumFractionDigits: 2 }).format(n)}` : formatPay(n, currency, language));
  const number = (key: 'hoursPerWeek' | 'monthsPerYear', max: number) => (
    <div className={c.field}>
      <label className={c.label} htmlFor={`${id}-${key}`}>
        {t(`pay.${key}`)}
      </label>
      <input id={`${id}-${key}`} className={c.input} type="number" inputMode="decimal" min={1} max={max} step="any" value={terms[key] || ''} onChange={(e) => setTerms((prev) => ({ ...prev, [key]: Number(e.target.value) }))} />
    </div>
  );
  return (
    <details className="raf-marks">
      <summary>{t('pay.title')}</summary>
      <div className={c.box}>
        <div className={c.field}>
          <label className={c.label} htmlFor={`${id}-amount`}>
            {t('pay.amount')}
          </label>
          <input id={`${id}-amount`} className={c.input} type="number" inputMode="decimal" min={0} step="any" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </div>
        <div className={c.field}>
          <label className={c.label} htmlFor={`${id}-unit`}>
            {t('pay.unit')}
          </label>
          <select id={`${id}-unit`} className={c.input} value={unit} onChange={(e) => setUnit(e.target.value as PayUnit)}>
            {PAY_UNITS.map((u) => (
              <option key={u} value={u}>
                {t(`pay.unit.${u}`)}
              </option>
            ))}
          </select>
        </div>
        {number('hoursPerWeek', 100)}
        {number('monthsPerYear', 36)}
        <div role="status">
          {all ? (
            <ul className={c.list}>
              {PAY_UNITS.filter((u) => u !== unit).map((u) => (
                <li key={u}>
                  {t(`pay.unit.${u}`)} {money(all[u])}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        <p className={c.note}>{t(china ? 'pay.howChina' : 'pay.how')}</p>
        {all && onUse ? (
          <div className={c.row}>
            {(['month', 'year'] as const).map((period) => (
              <button key={period} type="button" className={c.button} onClick={() => onUse(Math.round(all[period]), period)}>
                {t(period === 'month' ? 'pay.useMonth' : 'pay.useYear', { pay: money(Math.round(all[period])) })}
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </details>
  );
}
