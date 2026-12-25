// The applications' dates on a month. A line opens its application.
import { useMemo, useState } from 'react';
import { useLanguage, useT } from '../../../src/i18n';
import { monthName, monthOf, shiftMonth, wallClock, weekdayNames, type ApplicationRecord } from '../../../src/tracker';
import { Button, IconButton } from '../ui/controls';
import { AGENDA_KEY } from './labels';

export function MonthView({ records, onOpen }: { records: readonly ApplicationRecord[]; onOpen: (id: string) => void }) {
  const t = useT();
  const language = useLanguage();
  const today = wallClock().slice(0, 10);
  const [month, setMonth] = useState(today.slice(0, 7));
  const weeks = useMemo(() => monthOf(records, month), [records, month]);
  const names = weekdayNames(language);
  return (
    <section className="raf-form-stack" aria-label={t('tracker.view.month')}>
      <div className="raf-row">
        <IconButton icon="arrow-left" label={t('month.before')} onClick={() => setMonth(shiftMonth(month, -1))} />
        <h4 className="raf-subheading" aria-live="polite">
          {monthName(month, language)}
        </h4>
        <IconButton icon="arrow-right" label={t('month.after')} onClick={() => setMonth(shiftMonth(month, 1))} />
        {month !== today.slice(0, 7) ? <Button onClick={() => setMonth(today.slice(0, 7))}>{t('month.now')}</Button> : null}
      </div>
      <div className="raf-month-scroll">
        <table className="raf-month">
          <thead>
            <tr>
              {names.map((name) => (
                <th key={name} scope="col">
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {weeks.map((week) => (
              <tr key={week[0]!.date}>
                {week.map((day) => (
                  <td key={day.date} className={[day.inside ? '' : 'is-outside', day.date === today ? 'is-today' : ''].filter(Boolean).join(' ') || undefined} aria-current={day.date === today ? 'date' : undefined}>
                    <span className="raf-month__day">{Number(day.date.slice(8))}</span>
                    {day.items.map((item) => (
                      <button key={item.key} type="button" className={`raf-month__item${item.done ? ' is-done' : ''}`} onClick={() => onOpen(item.recordId)}>
                        {item.time ? `${item.time} ` : ''}
                        {item.name} · {item.title || t(AGENDA_KEY[item.kind])}
                        {item.clash ? <strong> {t('month.clash')}</strong> : null}
                      </button>
                    ))}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
