// Every open offer side by side, with a score that follows what matters to the applicant.
import { useMemo, useState } from 'react';
import { useLanguage, useT } from '../../../src/i18n';
import { OFFER_CRITERIA, WEIGHT_KEYS, WEIGHT_MAX, compareOffers, formatPay, parseWeights, type ApplicationRecord, type OfferColumn, type OfferWeights } from '../../../src/tracker';
import { wallClock } from '../../../src/tracker/events';
import { readTerms, takeHome } from '../../../src/tracker/takeHome';
import { Field, Notice, SelectInput } from '../ui/controls';
import { formatDay, nameOf } from './labels';

const WEIGHTS_KEY = 'raf.offerWeights';

const readWeights = (): OfferWeights => {
  try {
    return parseWeights(JSON.parse(localStorage.getItem(WEIGHTS_KEY) ?? 'null'));
  } catch {
    return parseWeights(null);
  }
};

export function OffersView({ records, onOpen }: { records: readonly ApplicationRecord[]; onOpen: (id: string) => void }) {
  const t = useT();
  const language = useLanguage();
  const [weights, setWeights] = useState(readWeights);
  const { columns, counted, missing, mixedCurrency } = useMemo(() => compareOffers(records, weights), [records, weights]);
  const names = (keys: readonly (typeof WEIGHT_KEYS)[number][]) => keys.map((k) => t(`offer.${k}`)).join(language === 'zh' ? '、' : ', ');
  const pay = (n: number | null | undefined, c: OfferColumn) => (n === null || n === undefined ? '' : formatPay(n, c.offer.currency, language));
  const [terms] = useState(readTerms);
  const today = wallClock().slice(0, 10);
  const rows: { label: string; of: (c: OfferColumn) => string }[] = [
    { label: t('offer.year'), of: (c) => pay(c.year, c) },
    { label: t('offer.firstYear'), of: (c) => pay(c.firstYear, c) },
    { label: t('takeHome.row'), of: (c) => pay(takeHome(c.offer, terms, today)?.net, c) },
    { label: t('offer.base'), of: (c) => (c.offer.base === undefined ? '' : `${pay(c.offer.base, c)}${c.offer.period === 'month' ? ` × ${c.offer.months}` : ''}`) },
    { label: t('offer.bonus'), of: (c) => pay(c.offer.bonus, c) },
    { label: t('offer.allowance'), of: (c) => pay(c.offer.allowance, c) },
    { label: t('offer.stock'), of: (c) => pay(c.offer.stock, c) },
    { label: t('offer.signOn'), of: (c) => pay(c.offer.signOn, c) },
    { label: t('offer.reply'), of: (c) => (c.reply ? formatDay(c.reply, language) : '') },
    { label: t('offer.start'), of: (c) => (c.offer.startDate ? formatDay(c.offer.startDate, language) : '') },
    { label: t('tracker.job.city'), of: (c) => c.record.job?.city ?? '' },
    { label: t('offer.hours'), of: (c) => c.offer.hours },
    ...OFFER_CRITERIA.map((k) => ({ label: t(`offer.${k}`), of: (c: OfferColumn) => (c.offer.ratings[k] === undefined ? '' : `${c.offer.ratings[k]} / 5`) })),
    { label: t('offer.notes'), of: (c) => c.offer.notes },
  ];
  // A line nobody filled in says nothing.
  const shown = rows.filter((r) => columns.some((c) => r.of(c) !== ''));

  return (
    <div className="raf-form-stack">
      <fieldset className="raf-fieldset">
        <legend>{t('offer.weights')}</legend>
        <div className="raf-pair raf-pair--3">
          {WEIGHT_KEYS.map((key) => (
            <Field key={key} label={t(`offer.${key}`)}>
              {(c) => (
                <SelectInput
                  {...c}
                  value={weights[key]}
                  onChange={(e) => {
                    const next = { ...weights, [key]: Number(e.target.value) };
                    setWeights(next);
                    try {
                      localStorage.setItem(WEIGHTS_KEY, JSON.stringify(next));
                    } catch {
                      /* then only for this visit */
                    }
                  }}
                >
                  {Array.from({ length: WEIGHT_MAX + 1 }, (_, n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </SelectInput>
              )}
            </Field>
          ))}
        </div>
      </fieldset>
      {counted.length > 0 ? <p className="raf-caption">{t('offer.counted', { list: names(counted) })}</p> : null}
      {missing.length > 0 ? <p className="raf-caption">{t('offer.missing', { list: names(missing) })}</p> : null}
      {mixedCurrency ? <Notice>{t('offer.mixed')}</Notice> : null}
      <div className="raf-table-wrap" tabIndex={0} role="region" aria-label={t('offer.compare')}>
        <table className="raf-table">
          <thead>
            <tr>
              <th scope="col">{t('offer.item')}</th>
              {columns.map((c) => (
                <th key={c.record.id} scope="col">
                  <button type="button" onClick={() => onOpen(c.record.id)}>
                    {[nameOf(c.record), c.record.position].filter(Boolean).join(' · ')}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {counted.length > 0 ? (
              <tr>
                <th scope="row">{t('offer.score')}</th>
                {columns.map((c) => (
                  <td key={c.record.id}>
                    <strong>{c.score === null ? '' : t('offer.scoreOf', { n: c.score })}</strong>
                  </td>
                ))}
              </tr>
            ) : null}
            {shown.map((row) => (
              <tr key={row.label}>
                <th scope="row">{row.label}</th>
                {columns.map((c) => (
                  <td key={c.record.id}>{row.of(c) || <span className="raf-caption">{t('offer.none')}</span>}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
