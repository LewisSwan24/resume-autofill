// Keeps the home-screen widget in step with the applications: a second after a change, and again whenever the app
// comes back, since a widget may have been put on the home screen meanwhile.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { translate, type Language } from '../../../../src/i18n';
import { agendaOf } from '../../../../src/tracker/events';
import { WIDGET_MAX_ITEMS, WIDGET_MAX_TEXT, type AgendaWidgetPlugin, type WidgetPayload } from '../native/agendaWidget';
import type { AppState } from '../store/appStateStore';
import { defaultTimeZone, formatDate, localDate, localTime } from './model/dates';

const DEBOUNCE_MS = 1000;

export function widgetPayload(state: AppState, language: Language, now: number, zone: string): WidgetPayload {
  const t = (key: string) => translate(language, key);
  const items = agendaOf(state.applications, `${localDate(now, zone)}T${localTime(now, zone)}`)
    .filter((i) => !i.past)
    .slice(0, WIDGET_MAX_ITEMS)
    .map((i) => ({
      recordId: i.recordId,
      date: i.date,
      day: formatDate(i.date, language, now, zone),
      time: i.time ?? '',
      text: [i.name, i.title || t(`tracker.kind.${i.kind}`)].join(' · ').slice(0, WIDGET_MAX_TEXT),
    }));
  return { v: 1, heading: t('tracker.agenda.title'), none: t('widget.none'), today: t('tracker.day.today'), tomorrow: t('tracker.day.tomorrow'), items };
}

export interface AgendaWidgetState {
  placed: boolean;
  canPin: boolean;
  pin: () => Promise<boolean>;
}

export function useAgendaWidget(o: { native: AgendaWidgetPlugin | null; appState: AppState | null; language: Language; now?: (() => number) | undefined }): AgendaWidgetState | null {
  const { native, appState, language } = o;
  const nowRef = useRef(o.now ?? Date.now);
  nowRef.current = o.now ?? Date.now;
  const [status, setStatus] = useState<{ placed: boolean; canPin: boolean } | null>(null);
  /** Counts returns to the app: the day may have changed, or the widget. */
  const [seen, setSeen] = useState(0);

  useEffect(() => {
    if (!native) return;
    let live = true;
    const read = () => {
      if (document.visibilityState !== 'visible') return;
      native.status().then(
        (s) => {
          if (!live) return;
          setStatus(s);
          setSeen((n) => n + 1);
        },
        () => undefined,
      );
    };
    read();
    document.addEventListener('visibilitychange', read);
    return () => {
      live = false;
      document.removeEventListener('visibilitychange', read);
    };
  }, [native]);

  const placed = status?.placed ?? false;
  const payload = useMemo(() => (placed && appState ? widgetPayload(appState, language, nowRef.current(), defaultTimeZone()) : null), [placed, appState, language, seen]);
  const sent = useRef<string | null>(null);
  useEffect(() => {
    if (!placed) sent.current = null;
    if (!native || !payload) return;
    const key = JSON.stringify(payload);
    if (key === sent.current) return;
    const timer = setTimeout(() => {
      native.sync(payload).then(
        (r) => {
          sent.current = r.placed ? key : null;
        },
        () => {
          sent.current = null;
        },
      );
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [native, placed, payload]);

  const pin = useCallback(async () => (native ? (await native.pin().catch(() => ({ asked: false }))).asked : false), [native]);
  return native && status ? { ...status, pin } : null;
}
