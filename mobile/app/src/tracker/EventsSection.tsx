// The dates of one application on its page: each opens for a change, has its own reminder switch, and says when
// notifications are off.
import { useState } from 'react';
import { useLanguage } from '../../../../src/i18n';
import { EVENTS_MAX, type ApplicationEvent } from '../../../../src/tracker/schema';
import { sortedEvents, statusWith, withEvent, withoutEvent } from '../../../../src/tracker/events';
import { thereOf } from '../../../../src/tracker/zones';
import { Icon } from '../Icon';
import { useMT } from '../i18n';
import type { AppState, ApplicationRecord } from '../store/appStateStore';
import { EventSheet } from './EventSheet';
import { formatDate } from './model/dates';
import { setEvents, setStatus } from './model/records';
import type { NotificationPermission } from './useNotificationPermission';

export interface EventsSectionProps {
  record: ApplicationRecord;
  records: readonly ApplicationRecord[];
  save: (change: (s: AppState) => AppState) => Promise<boolean>;
  permission: NotificationPermission;
  onDenied: () => void;
  now: () => number;
  timeZone: string;
}

const newId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `e-${Date.now().toString(36)}`);

export function EventsSection({ record, records, save, permission, onDenied, now, timeZone }: EventsSectionProps) {
  const t = useMT();
  const language = useLanguage();
  const [editing, setEditing] = useState<ApplicationEvent | null>(null);
  const events = sortedEvents(record);
  const isNew = editing !== null && !events.some((e) => e.id === editing.id);

  const store = (event: ApplicationEvent) => {
    const added = isNew;
    setEditing(null);
    void save((s) => {
      const next = setEvents(s, record.id, (list) => withEvent(list, event), now());
      const status = next.applications.find((r) => r.id === record.id)?.status;
      return added && status ? setStatus(next, record.id, statusWith(status, event.kind), now()) : next;
    });
  };
  const remind = async (event: ApplicationEvent, on: boolean) => {
    if (on) {
      const outcome = await permission.ensure();
      if (outcome === 'denied') onDenied();
      if (outcome !== 'granted') return;
    }
    void save((s) => setEvents(s, record.id, (list) => (list ?? []).map((e) => (e.id === event.id ? { ...e, remind: on } : e)), now()));
  };

  return (
    <section className="rt-section">
      <h2 className="rt-section__title">{t('tracker.events')}</h2>
      {events.length > 0 ? (
        <ul className="m-card rt-list">
          {events.map((e) => (
            <li key={e.id} className="rt-event">
              <button type="button" className="rt-row__open" onClick={() => setEditing(e)}>
                <span className="rt-row__head">
                  <span className="rt-row__name">{e.title || t(`tracker.kind.${e.kind}`)}</span>
                  <span className="rt-status">{t(e.result ? `tracker.result.${e.result}` : `tracker.kind.${e.kind}`)}</span>
                </span>
                <span className="rt-row__line">
                  {formatDate(e.date, language, now(), timeZone)}
                  {e.time ? ` ${e.time}` : ''}
                  {thereOf(e, language) ? ` (${t('zone.there', { time: thereOf(e, language)! })})` : ''}
                  {e.place ? ` · ${e.place}` : ''}
                </span>
                {e.notes ? <span className="rt-row__line rt-event__notes">{e.notes}</span> : null}
              </button>
              {e.done ? null : (
                <label className="rt-event__remind">
                  <Icon name="bell" />
                  <input
                    className="rt-switch"
                    type="checkbox"
                    role="switch"
                    aria-label={t('m.event.remind', { name: e.title || t(`tracker.kind.${e.kind}`) })}
                    checked={e.remind === true}
                    onChange={(ev) => void remind(e, ev.target.checked)}
                  />
                </label>
              )}
            </li>
          ))}
        </ul>
      ) : null}
      <button
        type="button"
        className="m-button"
        disabled={events.length >= EVENTS_MAX}
        onClick={() => setEditing({ id: newId(), kind: 'interview', date: '', minutes: 60, title: '', place: '', notes: '', done: false })}
      >
        <Icon name="plus-lg" />
        <span>{t('tracker.event.add')}</span>
      </button>
      <EventSheet
        event={editing}
        isNew={isNew}
        records={records}
        onClose={() => setEditing(null)}
        onSave={store}
        onDelete={(id) => {
          setEditing(null);
          void save((s) => setEvents(s, record.id, (list) => withoutEvent(list, id), now()));
        }}
      />
    </section>
  );
}
