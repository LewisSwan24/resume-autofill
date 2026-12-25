// By which day to give notice at the job held now, for the start day of an offer. Shared by both apps.
import { useId, useState } from 'react';
import { useT } from '../i18n';
import { noticeDays, readNotice, type Notice, type NoticeUnit } from '../tracker/noticeDays';

interface Props {
  /** The offer's start day; nothing is shown without one. */
  start: string;
  /** What the resume says: "4 weeks", 30天. */
  notice: string;
  /** 'YYYY-MM-DD'. */
  today: string;
  /** Pay in CNY: the employment law of mainland China sets the length. */
  china: boolean;
  classes: { box: string; label: string; input: string; button: string; note: string; row: string };
  /** Adds a to-do with its day; leave out when there is no room for one. */
  onTask?: ((text: string, due: string) => void) | undefined;
}

const UNITS: readonly NoticeUnit[] = ['day', 'week', 'month'];

export function NoticeDays({ start, notice, today, china, classes: c, onTask }: Props) {
  const t = useT();
  const id = useId();
  const [own, setOwn] = useState<Notice | null>(null);
  const [rest, setRest] = useState(0);
  const [added, setAdded] = useState('');
  if (!start || start <= today) return null;
  const from = own ?? readNotice(notice) ?? { n: 0, unit: 'day' as const };
  const days = noticeDays(start, from, today, rest);
  if (!days) return null;
  const count = (text: string, most: number): number => Math.min(most, Math.max(0, Math.floor(Number(text) || 0)));
  return (
    <details>
      <summary>{t('notice.title')}</summary>
      <div className={c.box}>
        <div className={c.row}>
          <label className={c.label} htmlFor={`${id}-n`}>
            {t('notice.length')}
          </label>
          <input id={`${id}-n`} className={c.input} type="number" inputMode="numeric" min={0} max={365} value={from.n} onChange={(e) => setOwn({ ...from, n: count(e.target.value, 365) })} />
          <select className={c.input} aria-label={t('notice.unit')} value={from.unit} onChange={(e) => setOwn({ ...from, unit: e.target.value as NoticeUnit })}>
            {UNITS.map((u) => (
              <option key={u} value={u}>
                {t(`notice.unit.${u}`)}
              </option>
            ))}
          </select>
        </div>
        <div className={c.row}>
          <label className={c.label} htmlFor={`${id}-rest`}>
            {t('notice.rest')}
          </label>
          <input id={`${id}-rest`} className={c.input} type="number" inputMode="numeric" min={0} max={90} value={rest} onChange={(e) => setRest(count(e.target.value, 90))} />
        </div>
        {from.n > 0 || rest > 0 ? (
          <>
            <p>
              <strong>{days.left >= 0 ? t('notice.by', { day: days.handIn, n: days.left }) : t('notice.late', { free: days.free })}</strong>
            </p>
            {days.left >= 0 ? <p className={c.note}>{t('notice.today', { last: days.lastDay, free: days.free })}</p> : null}
            {days.left >= 0 && onTask ? (
              <button
                type="button"
                className={c.button}
                disabled={added === days.handIn}
                onClick={() => {
                  onTask(t('notice.task'), days.handIn);
                  setAdded(days.handIn);
                }}
              >
                {added === days.handIn ? t('notice.added') : t('notice.add')}
              </button>
            ) : null}
          </>
        ) : (
          <p className={c.note}>{t('notice.fill')}</p>
        )}
        <p className={c.note}>{t(china ? 'notice.china' : 'notice.contract')}</p>
      </div>
    </details>
  );
}
