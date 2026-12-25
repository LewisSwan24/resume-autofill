// What one offer gives, on the phone. Closed until an offer is there to note down.
import { useId, useState } from 'react';
import { useLanguage } from '../../../../src/i18n';
import { emptyOffer, firstYearPay, formatPay, replyBy, withReplyBy, yearlyPay } from '../../../../src/tracker/offers';
import { OFFER_CRITERIA, TASKS_MAX, type Offer } from '../../../../src/tracker/schema';
import { wallClock } from '../../../../src/tracker/events';
import { withDueTask } from '../../../../src/tracker/tasks';
import { NoticeDays } from '../../../../src/ui/NoticeDays';
import { TakeHome } from '../../../../src/ui/TakeHome';
import { OfferText } from '../../../../src/ui/OfferText';
import { Icon } from '../Icon';
import { useMT } from '../i18n';
import type { AppState, ApplicationRecord } from '../store/appStateStore';
import { setEvents, setOffer, setOutcome, setTasks } from './model/records';

export interface OfferSectionProps {
  record: ApplicationRecord;
  /** The notice period of the resume this was applied with. */
  notice?: string;
  save: (change: (s: AppState) => AppState) => Promise<boolean>;
  now: () => number;
}

const CURRENCIES = ['CNY', 'AUD', 'USD', 'EUR', 'GBP', 'HKD', 'SGD', 'JPY', 'NZD', 'CAD'] as const;
const newId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `e-${Date.now().toString(36)}`);
const amountOf = (text: string): number | undefined => {
  const n = Number(text);
  return text.trim() !== '' && Number.isFinite(n) && n >= 0 && n <= 1_000_000_000 ? n : undefined;
};

export function OfferSection(props: OfferSectionProps) {
  const t = useMT();
  const [opened, setOpened] = useState(false);
  return (
    <details className="rt-section" onToggle={(e) => e.currentTarget.open && setOpened(true)}>
      <summary className="rt-section__title">{t('offer.title')}</summary>
      {opened ? <Body {...props} /> : null}
    </details>
  );
}

function Body({ record, notice = '', save, now }: OfferSectionProps) {
  const t = useMT();
  const language = useLanguage();
  const ids = useId();
  const offer = record.offer;
  // The boxes below take their first value once, so they start afresh when a letter fills them.
  const [filled, setFilled] = useState(0);
  const reader = (
    <OfferText
      today={wallClock(now()).slice(0, 10)}
      currency={offer?.currency ?? emptyOffer(language, 0).currency}
      classes={{ box: 'm-sheet-stack', label: 'm-label', input: 'm-input m-textarea', button: 'm-button m-button--small', note: 'm-help', list: 'rt-sources', row: 'm-row-actions' }}
      onUse={({ change, reply }, notes) => {
        const id = newId();
        void save((s) => {
          const held = s.applications.find((r) => r.id === record.id)?.offer;
          const from = held ?? emptyOffer(language, now());
          const next = setOffer(s, record.id, { ...from, ...change, notes: [from.notes, notes].filter(Boolean).join('\n').slice(0, 4000), updatedAt: now() }, now());
          const told = held ? next : setOutcome(next, record.id, 'offer', now());
          return reply ? setEvents(told, record.id, (events) => withReplyBy(events ? { events } : {}, reply, id), now()) : told;
        });
        setFilled((n) => n + 1);
      }}
    />
  );
  if (!offer) {
    return (
      <div className="m-sheet-stack">
        <p className="m-help">{t('offer.lead')}</p>
        {reader}
        <button
          type="button"
          className="m-button m-button--wide"
          onClick={() => void save((s) => setOutcome(setOffer(s, record.id, emptyOffer(language, now()), now()), record.id, 'offer', now()))}
        >
          <Icon name="plus-lg" />
          <span>{t('offer.add')}</span>
        </button>
      </div>
    );
  }
  // Read from the state being changed: two boxes left quickly one after the other both count.
  const set = (change: Partial<Offer>) =>
    void save((s) => {
      const current = s.applications.find((r) => r.id === record.id)?.offer;
      return current ? setOffer(s, record.id, { ...current, ...change, updatedAt: now() }, now()) : s;
    });
  const year = yearlyPay(offer);
  const first = firstYearPay(offer);
  const money = (key: 'base' | 'bonus' | 'allowance' | 'stock' | 'signOn') => (
    <div className="m-field" key={key}>
      <label className="m-label" htmlFor={`${ids}-${key}`}>
        {t(`offer.${key}`)}
      </label>
      <input
        id={`${ids}-${key}`}
        className="m-input"
        type="number"
        inputMode="decimal"
        min={0}
        step="any"
        defaultValue={offer[key] ?? ''}
        onBlur={(e) => amountOf(e.target.value) !== offer[key] && set({ [key]: amountOf(e.target.value) })}
      />
    </div>
  );
  return (
    <div className="m-sheet-stack">
      <p className="m-help">{t('offer.lead')}</p>
      {reader}
      <div key={filled} className="m-sheet-stack">
      <div className="m-field">
        <label className="m-label" htmlFor={`${ids}-currency`}>
          {t('offer.currency')}
        </label>
        <select id={`${ids}-currency`} className="m-input" value={offer.currency} onChange={(e) => set({ currency: e.target.value })}>
          {[...new Set([...CURRENCIES, offer.currency])].map((code) => (
            <option key={code} value={code}>
              {code}
            </option>
          ))}
        </select>
      </div>
      <div className="m-field">
        <label className="m-label" htmlFor={`${ids}-period`}>
          {t('offer.period')}
        </label>
        <select id={`${ids}-period`} className="m-input" value={offer.period} onChange={(e) => set({ period: e.target.value as Offer['period'] })}>
          <option value="month">{t('offer.period.month')}</option>
          <option value="year">{t('offer.period.year')}</option>
        </select>
      </div>
      {money('base')}
      {offer.period === 'month' ? (
        <div className="m-field">
          <label className="m-label" htmlFor={`${ids}-months`}>
            {t('offer.months')}
          </label>
          <input
            id={`${ids}-months`}
            className="m-input"
            type="number"
            inputMode="decimal"
            min={1}
            max={36}
            step="any"
            defaultValue={offer.months}
            onBlur={(e) => {
              const n = amountOf(e.target.value);
              if (n !== undefined && n >= 1 && n <= 36 && n !== offer.months) set({ months: n });
            }}
          />
        </div>
      ) : null}
      {(['bonus', 'allowance', 'stock', 'signOn'] as const).map(money)}
      {year !== null ? (
        <p className="m-row__name" role="status">
          {t('offer.year')} {formatPay(year, offer.currency, language)}
          {first !== null && first !== year ? ` · ${t('offer.firstYear')} ${formatPay(first, offer.currency, language)}` : ''}
        </p>
      ) : null}
      <TakeHome offer={offer} today={wallClock(now()).slice(0, 10)} classes={{ box: 'm-sheet-stack', field: 'm-field', label: 'm-label', input: 'm-input', note: 'm-help', list: 'rt-sources' }} />
      <div className="m-field">
        <label className="m-label" htmlFor={`${ids}-reply`}>
          {t('offer.reply')}
        </label>
        <input
          id={`${ids}-reply`}
          className="m-input"
          type="date"
          value={replyBy(record)?.date ?? ''}
          onChange={(e) => {
            const date = e.target.value;
            const id = newId();
            void save((s) => setEvents(s, record.id, (events) => withReplyBy(events ? { events } : {}, date, id), now()));
          }}
        />
      </div>
      <div className="m-field">
        <label className="m-label" htmlFor={`${ids}-start`}>
          {t('offer.start')}
        </label>
        <input id={`${ids}-start`} className="m-input" type="date" value={offer.startDate} onChange={(e) => set({ startDate: e.target.value })} />
      </div>
      <NoticeDays
        start={offer.startDate}
        notice={notice}
        today={wallClock(now()).slice(0, 10)}
        china={offer.currency === 'CNY'}
        classes={{ box: 'm-sheet-stack', label: 'm-label', input: 'm-input', button: 'm-button m-button--small', note: 'm-help', row: 'm-row-actions' }}
        onTask={(record.tasks?.length ?? 0) < TASKS_MAX ? (text, due) => void save((s) => setTasks(s, record.id, (tasks) => withDueTask(tasks, text, newId(), due), now())) : undefined}
      />
      <div className="m-field">
        <label className="m-label" htmlFor={`${ids}-hours`}>
          {t('offer.hours')}
        </label>
        <input id={`${ids}-hours`} className="m-input" maxLength={200} defaultValue={offer.hours} onBlur={(e) => e.target.value !== offer.hours && set({ hours: e.target.value })} />
      </div>
      <div className="m-field">
        <label className="m-label" htmlFor={`${ids}-notes`}>
          {t('offer.notes')}
        </label>
        <textarea id={`${ids}-notes`} className="m-input m-textarea" rows={3} maxLength={4000} defaultValue={offer.notes} onBlur={(e) => e.target.value !== offer.notes && set({ notes: e.target.value })} />
      </div>
      <label className="m-check">
        <input type="checkbox" checked={offer.accepted === true} onChange={(e) => set({ accepted: e.target.checked })} /> {t('offer.accepted')}
      </label>
      <p className="m-help">{t('offer.rate')}</p>
      {OFFER_CRITERIA.map((key) => (
        <div className="m-field" key={key}>
          <label className="m-label" htmlFor={`${ids}-${key}`}>
            {t(`offer.${key}`)}
          </label>
          <select
            id={`${ids}-${key}`}
            className="m-input"
            value={offer.ratings[key] ?? ''}
            onChange={(e) => {
              const { [key]: _old, ...rest } = offer.ratings;
              set({ ratings: e.target.value ? { ...rest, [key]: Number(e.target.value) } : rest });
            }}
          >
            <option value="">{t('offer.unrated')}</option>
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </div>
      ))}
      </div>
      <button type="button" className="m-button m-button--wide" onClick={() => void save((s) => setOffer(s, record.id, null, now()))}>
        <Icon name="trash" />
        <span>{t('offer.remove')}</span>
      </button>
    </div>
  );
}
