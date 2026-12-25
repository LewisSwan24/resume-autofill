// Which times to offer for an interview: free stretches of the coming days, ticked and put into the letter. Shared by the
// extension's pages and the phone app, which bring their own classes.
import { useId, useMemo, useState } from 'react';
import { useLanguage, useT } from '../i18n';
import { freeRanges, hasUntimed, rangeText, type FreeRange } from '../tracker/freeTimes';
import type { ApplicationRecord } from '../tracker/schema';
import { COMMON_ZONES } from '../tracker/zones';

interface Props {
  records: readonly ApplicationRecord[];
  /** This device's wall clock, 'YYYY-MM-DDTHH:MM'. */
  wall: string;
  /** Of the letter, which need not be the interface's. */
  letter: 'zh' | 'en';
  classes: { box: string; field: string; label: string; input: string; button: string; note: string; row: string };
  onUse: (times: string[]) => void;
}

const keyOf = (r: FreeRange) => `${r.date} ${r.from}`;
const MOST = 14;

export function FreeTimes({ records, wall, letter, classes: c, onUse }: Props) {
  const t = useT();
  const language = useLanguage();
  const id = useId();
  const [dayStart, setDayStart] = useState('09:00');
  const [dayEnd, setDayEnd] = useState('18:00');
  const [weekends, setWeekends] = useState(false);
  const [zone, setZone] = useState('');
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const ranges = useMemo(() => freeRanges(records, { wall, days: 14, dayStart, dayEnd, minutes: 60, weekends }).slice(0, MOST), [records, wall, dayStart, dayEnd, weekends]);
  const chosen = ranges.filter((r) => picked.has(keyOf(r)));
  return (
    <details>
      <summary>{t('free.title')}</summary>
      <div className={c.box}>
        <p className={c.note}>{t('free.lead')}</p>
        <div className={c.row}>
          <div className={c.field}>
            <label className={c.label} htmlFor={`${id}-from`}>
              {t('free.from')}
            </label>
            <input id={`${id}-from`} type="time" step={1800} className={c.input} value={dayStart} onChange={(e) => e.target.value && setDayStart(e.target.value)} />
          </div>
          <div className={c.field}>
            <label className={c.label} htmlFor={`${id}-to`}>
              {t('free.to')}
            </label>
            <input id={`${id}-to`} type="time" step={1800} className={c.input} value={dayEnd} onChange={(e) => e.target.value && setDayEnd(e.target.value)} />
          </div>
        </div>
        <label>
          <input type="checkbox" checked={weekends} onChange={(e) => setWeekends(e.target.checked)} /> {t('free.weekends')}
        </label>
        <div className={c.field}>
          <label className={c.label} htmlFor={`${id}-zone`}>
            {t('free.zone')}
          </label>
          <select id={`${id}-zone`} className={c.input} value={zone} onChange={(e) => setZone(e.target.value)}>
            <option value="">{t('free.zoneHere')}</option>
            {COMMON_ZONES.map((z) => (
              <option key={z.zone} value={z.zone}>
                {z[language]}
              </option>
            ))}
          </select>
        </div>
        {ranges.length === 0 ? <p className={c.note}>{t('free.none')}</p> : null}
        {ranges.map((r) => (
          <label key={keyOf(r)}>
            <input
              type="checkbox"
              checked={picked.has(keyOf(r))}
              onChange={(e) => {
                const next = new Set(picked);
                if (e.target.checked) next.add(keyOf(r));
                else next.delete(keyOf(r));
                setPicked(next);
              }}
            />{' '}
            {rangeText(r, language)}
            {hasUntimed(records, r.date) ? <span className={c.note}> · {t('free.sameDay')}</span> : null}
          </label>
        ))}
        <button type="button" className={c.button} disabled={chosen.length === 0} onClick={() => onUse(chosen.map((r) => rangeText(r, letter, zone)))}>
          {t('free.use', { n: chosen.length })}
        </button>
      </div>
    </details>
  );
}
