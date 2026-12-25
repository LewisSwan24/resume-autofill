// The times of an ordinary week someone can work, a row for each day, and what follows from them for the questions
// that ask for days or hours. Shared by the extension and the phone app.
import { useId, useState } from 'react';
import { useLanguage, useT } from '../i18n';
import { WEEKDAYS } from '../schema/questions';
import { SPANS_A_DAY, dayName, daysIn, hoursIn, spansOf, weekText, withDay, type Weekday } from '../editor/week';

interface Props {
  week: readonly string[] | undefined;
  /** Works on a student visa: the fortnight has a limit. */
  studentVisa: boolean;
  classes: { box: string; field?: string; label: string; input: string; button: string; note: string; row: string; list: string };
  onChange: (week: string[]) => void;
  /** Days, hours a week and weekends into the answers forms ask for one by one. */
  onAnswers: (answers: { availableDays: string[]; hoursPerWeek: number; weekendWork: boolean }) => void;
}

/** What a student visa allows while the course is running, in Australia. */
const FORTNIGHT = 48;

export function WeekTimes({ week, studentVisa, classes: c, onChange, onAnswers }: Props) {
  const t = useT();
  const language = useLanguage() === 'zh' ? 'zh' : 'en';
  const id = useId();
  // A time being typed can be half there, or end before it starts; it is kept here until it says something.
  const [typed, setTyped] = useState<{ day: Weekday; at: number; from: string; to: string } | null>(null);
  const [said, setSaid] = useState('');
  const spans = spansOf(week);
  const hours = hoursIn(week);
  const days = daysIn(week);
  const change = (day: Weekday, times: { from: string; to: string }[]) => onChange(withDay(week, day, times));
  const own = (day: Weekday) => spans.filter((s) => s.day === day);
  return (
    <details className="raf-marks">
      <summary>{hours > 0 ? t('week.titleHours', { n: hours }) : t('week.title')}</summary>
      <div className={c.box}>
        <p className={c.note}>{t('week.lead')}</p>
        <ul className={c.list}>
          {WEEKDAYS.map((day) => {
            const rows = own(day);
            const name = dayName(day, language);
            const shown = [...rows.map((r) => ({ from: r.from, to: r.to })), ...(typed?.day === day && typed.at === rows.length ? [{ from: typed.from, to: typed.to }] : [])];
            const edit = (at: number, part: 'from' | 'to', value: string) => {
              const next = { ...(typed?.day === day && typed.at === at ? { from: typed.from, to: typed.to } : { from: shown[at]!.from, to: shown[at]!.to }), [part]: value };
              const end = next.to === '00:00' ? '24:00' : next.to;
              if (next.from && next.to && next.from < end) {
                setTyped(null);
                change(day, [...rows.filter((_, k) => k !== at), next]);
              } else setTyped({ day, at, ...next });
            };
            return (
              <li key={day}>
                <span className={c.label}>{name}</span>
                {shown.map((r, at) => {
                  const value = typed?.day === day && typed.at === at ? typed : r;
                  return (
                    <div key={at} className={c.row}>
                      <input id={`${id}-${day}-${at}`} className={c.input} type="time" step={900} aria-label={t('week.from', { day: name })} value={value.from} onChange={(e) => edit(at, 'from', e.target.value)} />
                      <input className={c.input} type="time" step={900} aria-label={t('week.to', { day: name })} value={value.to === '24:00' ? '00:00' : value.to} onChange={(e) => edit(at, 'to', e.target.value)} />
                      <button
                        type="button"
                        className={c.button}
                        aria-label={t('week.removeOf', { day: name })}
                        onClick={() => {
                          setTyped(null);
                          if (at < rows.length) change(day, rows.filter((_, k) => k !== at));
                        }}
                      >
                        {t('week.remove')}
                      </button>
                    </div>
                  );
                })}
                <div className={c.row}>
                  {shown.length < SPANS_A_DAY && !(typed?.day === day && typed.at === rows.length) ? (
                    <button
                      type="button"
                      className={c.button}
                      aria-label={t('week.addTo', { day: name })}
                      onClick={() => (rows.length === 0 ? change(day, [{ from: '09:00', to: '17:00' }]) : setTyped({ day, at: rows.length, from: '', to: '' }))}
                    >
                      {t(rows.length === 0 ? 'week.add' : 'week.addMore')}
                    </button>
                  ) : null}
                  {day === 'mon' && rows.length > 0 ? (
                    <button type="button" className={c.button} onClick={() => onChange((['tue', 'wed', 'thu', 'fri'] as const).reduce((w, d) => withDay(w, d, rows), [...(week ?? [])]))}>
                      {t('week.copyMonday')}
                    </button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
        {hours > 0 ? (
          <>
            <p className={c.note}>{weekText(week, language)}</p>
            {studentVisa && hours * 2 > FORTNIGHT ? <p className={c.note}>{t('week.visa', { n: hours * 2, max: FORTNIGHT })}</p> : null}
            <div className={c.row}>
              <button
                type="button"
                className={c.button}
                onClick={() => {
                  onAnswers({ availableDays: days, hoursPerWeek: hours, weekendWork: days.includes('sat') || days.includes('sun') });
                  setSaid(t('week.answered'));
                }}
              >
                {t('week.answers')}
              </button>
              <button
                type="button"
                className={c.button}
                onClick={() =>
                  navigator.clipboard.writeText(weekText(week, language)).then(
                    () => setSaid(t('review.copied')),
                    () => setSaid(t('review.copyFailed')),
                  )
                }
              >
                {t('week.copy')}
              </button>
            </div>
          </>
        ) : null}
        <p role="status" className={c.note}>
          {said}
        </p>
      </div>
    </details>
  );
}
