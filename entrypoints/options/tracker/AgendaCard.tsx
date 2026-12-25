// What is next across every application: deadlines, tests, interviews. What is over asks how it went, once.
import { useState } from 'react';
import { useLanguage, useT } from '../../../src/i18n';
import type { AgendaItem, EventResult } from '../../../src/tracker';
import { Icon } from '../../../src/ui/Icon';
import { Button } from '../ui/controls';
import { AGENDA_KEY, dayWord, formatDay, isLink } from './labels';

const SHOWN = 6;

interface Props {
  items: readonly AgendaItem[];
  onOpen: (recordId: string) => void;
  onAnswer: (item: AgendaItem, result: EventResult) => void;
}

export function AgendaCard({ items, onOpen, onAnswer }: Props) {
  const t = useT();
  const language = useLanguage();
  const [all, setAll] = useState(false);
  if (items.length === 0) return null;
  const shown = all ? items : items.slice(0, SHOWN);
  return (
    <section className="raf-agenda" aria-label={t('tracker.agenda.title')}>
      <h3 className="raf-agenda__title">{t('tracker.agenda.title')}</h3>
      <ul className="raf-agenda__list">
        {shown.map((item) => (
          <li key={item.key} className={`raf-agenda__row${item.past ? ' is-past' : item.days <= 1 ? ' is-near' : ''}`}>
            <span className="raf-agenda__when">
              <strong>{dayWord(t, item.days)}</strong>
              <span>
                {formatDay(item.date, language)}
                {item.time ? ` ${item.time}` : ''}
              </span>
            </span>
            <button type="button" className="raf-agenda__what" onClick={() => onOpen(item.recordId)}>
              <strong>
                {item.title || t(AGENDA_KEY[item.kind])}
                {item.title ? <span className="raf-agenda__kind">{t(AGENDA_KEY[item.kind])}</span> : null}
              </strong>
              <span>
                {item.name}
                {item.position ? ` · ${item.position}` : ''}
              </span>
            </button>
            <span className="raf-agenda__side">
              {item.past && item.kind !== 'deadline' ? (
                <>
                  <span className="raf-caption">{t('tracker.agenda.howDidItGo')}</span>
                  <Button onClick={() => onAnswer(item, 'passed')}>{t('tracker.result.passed')}</Button>
                  <Button onClick={() => onAnswer(item, 'failed')}>{t('tracker.result.failed')}</Button>
                  <Button onClick={() => onAnswer(item, 'waiting')}>{t('tracker.result.waiting')}</Button>
                </>
              ) : isLink(item.place) ? (
                <a className="raf-btn" href={item.place.trim()} target="_blank" rel="noreferrer">
                  <Icon name="box-arrow-up-right" />
                  {t('tracker.agenda.join')}
                </a>
              ) : item.place ? (
                <span className="raf-caption">{item.place}</span>
              ) : null}
            </span>
          </li>
        ))}
      </ul>
      {items.length > SHOWN ? (
        <Button icon={all ? 'chevron-up' : 'chevron-down'} onClick={() => setAll((v) => !v)}>
          {all ? t('tracker.agenda.less') : t('tracker.agenda.more', { n: items.length - SHOWN })}
        </Button>
      ) : null}
    </section>
  );
}
