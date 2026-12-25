// The open offers one under the other, best first by the person's own ratings and what matters to them.
import { useId, useMemo, useState } from 'react';
import { useLanguage } from '../../../../src/i18n';
import { DEFAULT_WEIGHTS, WEIGHT_KEYS, WEIGHT_MAX, compareOffers, formatPay } from '../../../../src/tracker/offers';
import { wallClock } from '../../../../src/tracker/events';
import { readTerms, takeHome } from '../../../../src/tracker/takeHome';
import { OFFER_CRITERIA } from '../../../../src/tracker/schema';
import { Notice } from '../dialogs';
import { useMT } from '../i18n';
import type { ApplicationRecord } from '../store/appStateStore';
import { Sheet } from '../ui';
import { formatDate } from './model/dates';
import { displayName } from './model/records';

export interface OffersSheetProps {
  open: boolean;
  records: readonly ApplicationRecord[];
  now: number;
  timeZone: string;
  onOpenDetail: (id: string) => void;
  onClose: () => void;
}

export function OffersSheet({ open, records, now, timeZone, onOpenDetail, onClose }: OffersSheetProps) {
  const t = useMT();
  const language = useLanguage();
  const ids = useId();
  const [weights, setWeights] = useState(DEFAULT_WEIGHTS);
  const { columns, counted, missing, mixedCurrency } = useMemo(() => compareOffers(records, weights), [records, weights]);
  const names = (keys: readonly (typeof WEIGHT_KEYS)[number][]) => keys.map((k) => t(`offer.${k}`)).join(language === 'zh' ? '、' : ', ');
  return (
    <Sheet open={open} title={t('offer.compare')} onClose={onClose}>
      <div className="m-sheet-stack">
        <ul className="m-card rt-list">
          {columns.map((c) => {
            const left = takeHome(c.offer, readTerms(), wallClock(now).slice(0, 10));
            const lines = [
              c.year === null ? '' : `${t('offer.year')} ${formatPay(c.year, c.offer.currency, language)}`,
              c.firstYear === null || c.firstYear === c.year ? '' : `${t('offer.firstYear')} ${formatPay(c.firstYear, c.offer.currency, language)}`,
              left ? `${t('takeHome.row')} ${formatPay(left.net, c.offer.currency, language)}` : '',
              c.reply ? `${t('offer.reply')} ${formatDate(c.reply, language, now, timeZone)}` : '',
              [c.record.job?.city, c.offer.hours].filter(Boolean).join(' · '),
              OFFER_CRITERIA.flatMap((k) => (c.offer.ratings[k] === undefined ? [] : [`${t(`offer.${k}`)} ${c.offer.ratings[k]}`])).join(' · '),
            ].filter(Boolean);
            return (
              <li key={c.record.id} className="rt-event">
                <button type="button" className="rt-row__open" onClick={() => onOpenDetail(c.record.id)}>
                  <span className="rt-row__head">
                    <span className="rt-row__name">{[displayName(c.record), c.record.position].filter(Boolean).join(' · ')}</span>
                    {c.score === null ? null : <span className="rt-status">{t('offer.scoreOf', { n: c.score })}</span>}
                  </span>
                  {lines.map((line) => (
                    <span key={line} className="rt-row__line">
                      {line}
                    </span>
                  ))}
                </button>
              </li>
            );
          })}
        </ul>
        {counted.length > 0 ? <p className="m-help">{t('offer.counted', { list: names(counted) })}</p> : null}
        {missing.length > 0 ? <p className="m-help">{t('offer.missing', { list: names(missing) })}</p> : null}
        {mixedCurrency ? <Notice tone="warning">{t('offer.mixed')}</Notice> : null}
        <p className="m-label">{t('offer.weights')}</p>
        {WEIGHT_KEYS.map((key) => (
          <div className="m-field" key={key}>
            <label className="m-label" htmlFor={`${ids}-${key}`}>
              {t(`offer.${key}`)}
            </label>
            <select id={`${ids}-${key}`} className="m-input" value={weights[key]} onChange={(e) => setWeights({ ...weights, [key]: Number(e.target.value) })}>
              {Array.from({ length: WEIGHT_MAX + 1 }, (_, n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>
        ))}
      </div>
    </Sheet>
  );
}
