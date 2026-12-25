// 「接下来」: tests, interviews and offers to answer across the applications, on Home and above the list. Deadlines have
// a list of their own on Home, so they are left out there.
import { useLanguage } from '../../../../src/i18n';
import { agendaOf, type AgendaItem } from '../../../../src/tracker/events';
import type { EventResult } from '../../../../src/tracker/schema';
import { useMT } from '../i18n';
import type { ApplicationRecord } from '../store/appStateStore';
import { formatDate, localDate, localTime } from './model/dates';
import './tracker.css';

export function dayWord(t: ReturnType<typeof useMT>, days: number): string {
  if (days === 0) return t('tracker.day.today');
  if (days === 1) return t('tracker.day.tomorrow');
  return days > 0 ? t('tracker.day.in', { n: days }) : t('tracker.day.ago', { n: -days });
}

export interface AgendaProps {
  records: readonly ApplicationRecord[];
  max: number;
  now: number;
  timeZone: string;
  onOpenDetail: (id: string) => void;
  onAnswer?: (item: AgendaItem, result: EventResult) => void;
}

export function eventAgenda(records: readonly ApplicationRecord[], now: number, timeZone: string): AgendaItem[] {
  return agendaOf(records, `${localDate(now, timeZone)}T${localTime(now, timeZone)}`).filter((i) => i.kind !== 'deadline');
}

export function Agenda({ records, max, now, timeZone, onOpenDetail, onAnswer }: AgendaProps) {
  const t = useMT();
  const language = useLanguage();
  const items = eventAgenda(records, now, timeZone).slice(0, max);
  if (items.length === 0) return null;
  return (
    <ul className="m-card rt-list">
      {items.map((item) => (
        <li key={item.key} className="rt-agenda">
          <button type="button" className="rt-row__open" onClick={() => onOpenDetail(item.recordId)}>
            <span className="rt-row__head">
              <span className="rt-row__name">{item.title || t(`tracker.kind.${item.kind}`)}</span>
              <span className={`rt-badge${item.days <= 1 && !item.past ? ' rt-badge--today' : item.past ? ' rt-badge--passed' : ''}`}>
                {dayWord(t, item.days)}
                {item.time ? ` ${item.time}` : ''}
              </span>
            </span>
            <span className="rt-row__line">
              {item.name}
              {item.position ? ` · ${item.position}` : ''}
            </span>
            <span className="rt-row__line">
              {formatDate(item.date, language, now, timeZone)}
              {item.place ? ` · ${item.place}` : ''}
            </span>
          </button>
          {item.past && onAnswer ? (
            <div className="rt-agenda__ask" role="group" aria-label={t('tracker.agenda.howDidItGo')}>
              <span className="rt-muted">{t('tracker.agenda.howDidItGo')}</span>
              {(['passed', 'failed', 'waiting'] as const).map((r) => (
                <button key={r} type="button" className="rt-chip" onClick={() => onAnswer(item, r)}>
                  {t(`tracker.result.${r}`)}
                </button>
              ))}
            </div>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
