// "The time I was given is another place's": pick the place, see it on this device's clock, and use that. Shared by the
// extension's pages and the phone app, which bring their own classes.
import { useId, useMemo, useState } from 'react';
import { useLanguage, useT } from '../i18n';
import { COMMON_ZONES, otherZones, toLocal } from '../tracker/zones';
import type { ApplicationEvent } from '../tracker/schema';

interface Props {
  date: string;
  time: string | undefined;
  /** What the text itself seems to mean. */
  guess?: string | null;
  classes: { box?: string; label?: string; select: string; button: string; note?: string };
  onUse: (change: Pick<ApplicationEvent, 'date' | 'time' | 'there'>) => void;
}

export function ZonePick({ date, time, guess, classes, onUse }: Props) {
  const t = useT();
  const language = useLanguage();
  const id = useId();
  const [chosen, setChosen] = useState<string | null>(null);
  const others = useMemo(otherZones, []);
  const zone = chosen ?? guess ?? '';
  const local = zone && date && time ? toLocal({ zone, date, time }) : null;
  const same = local !== null && local.date === date && local.time === time;
  return (
    <div className={classes.box}>
      <label className={classes.label} htmlFor={id}>
        {t('zone.label')}
      </label>
      <select id={id} className={classes.select} value={zone} onChange={(e) => setChosen(e.target.value)}>
        <option value="">{t('zone.here')}</option>
        {zone && !COMMON_ZONES.some((z) => z.zone === zone) && !others.includes(zone) ? <option value={zone}>{zone.replace(/^Etc\/GMT([+-])/, (_, s: string) => `UTC${s === '+' ? '-' : '+'}`)}</option> : null}
        {COMMON_ZONES.map((z) => (
          <option key={z.zone} value={z.zone}>
            {z[language]}
          </option>
        ))}
        <optgroup label={t('zone.more')}>
          {others.map((z) => (
            <option key={z} value={z}>
              {z.replace(/_/g, ' ')}
            </option>
          ))}
        </optgroup>
      </select>
      {zone && !time ? <p className={classes.note}>{t('zone.needsTime')}</p> : null}
      {same ? <p className={classes.note}>{t('zone.same')}</p> : null}
      {local && !same ? (
        <>
          <p className={classes.note} role="status">
            {t('zone.result', { time: `${local.date} ${local.time}` })}
          </p>
          <button
            type="button"
            className={classes.button}
            onClick={() => {
              onUse({ ...local, there: { zone, date, time: time! } });
              setChosen('');
            }}
          >
            {t('zone.use')}
          </button>
        </>
      ) : null}
    </div>
  );
}
