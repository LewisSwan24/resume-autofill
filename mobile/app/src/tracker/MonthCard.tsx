// The applications' dates on a month, on the phone: a small calendar, and what is on the day that was tapped.
import { useMemo, useState } from 'react';
import { useLanguage } from '../../../../src/i18n';
import { monthName, monthOf, shiftMonth, weekdayNames } from '../../../../src/tracker/month';
import { useMT } from '../i18n';
import type { ApplicationRecord } from '../store/appStateStore';
import { IconButton } from '../ui';
import { formatDate, localDate } from './model/dates';

export function MonthCard({ records, now, timeZone, onOpenDetail }: { records: readonly ApplicationRecord[]; now: number; timeZone: string; onOpenDetail: (id: string) => void }) {
  const t = useMT();
  const language = useLanguage();
  const today = localDate(now, timeZone);
  const [month, setMonth] = useState(today.slice(0, 7));
  const [day, setDay] = useState(today);
  const weeks = useMemo(() => monthOf(records, month), [records, month]);
  const chosen = weeks.flat().find((d) => d.date === day);
  return (
    <details className="m-card m-card--padded rt-month">
      <summary className="m-label">{t('tracker.view.month')}</summary>
      <div className="rt-month__head">
        <IconButton icon="chevron-left" label={t('month.before')} onClick={() => setMonth(shiftMonth(month, -1))} />
        <strong aria-live="polite">{monthName(month, language)}</strong>
        <IconButton icon="chevron-right" label={t('month.after')} onClick={() => setMonth(shiftMonth(month, 1))} />
      </div>
      <div className="rt-month__grid">
        {weekdayNames(language).map((name) => (
          <span key={name} className="m-row__caption" aria-hidden="true">
            {name}
          </span>
        ))}
        {weeks.flat().map((d) => {
          const open = d.items.filter((i) => !i.done).length;
          return (
            <button
              key={d.date}
              type="button"
              className={`rt-month__day${d.inside ? '' : ' rt-month__day--outside'}${d.date === today ? ' rt-month__day--today' : ''}`}
              aria-pressed={d.date === day}
              aria-label={`${formatDate(d.date, language, now, timeZone)}${d.items.length > 0 ? `, ${t('month.count', { n: d.items.length })}` : ''}`}
              onClick={() => setDay(d.date)}
            >
              <span>{Number(d.date.slice(8))}</span>
              <span className={`rt-month__dot${open > 0 ? ' rt-month__dot--open' : d.items.length > 0 ? ' rt-month__dot--done' : ''}`} aria-hidden="true" />
            </button>
          );
        })}
      </div>
      {chosen ? (
        <div aria-live="polite">
          <p className="m-label">{formatDate(chosen.date, language, now, timeZone)}</p>
          {chosen.items.length === 0 ? (
            <p className="m-help">{t('month.nothing')}</p>
          ) : (
            <ul className="rt-month__list">
              {chosen.items.map((item) => (
                <li key={item.key}>
                  <button type="button" className="rt-row__open" onClick={() => onOpenDetail(item.recordId)}>
                    <span className="rt-row__name">
                      {item.time ? `${item.time} ` : ''}
                      {item.name}
                    </span>
                    <span className="rt-row__line">
                      {item.title || t(`tracker.kind.${item.kind}`)}
                      {item.clash ? ` · ${t('month.clash')}` : ''}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </details>
  );
}
