// What one offer gives: pay in all its parts, the day to answer by, hours, and the applicant's own ratings.
import { useState } from 'react';
import { useLanguage, useT } from '../../../src/i18n';
import { OFFER_CRITERIA, emptyOffer, firstYearPay, formatPay, replyBy, withReplyBy, yearlyPay, type ApplicationPatch, type ApplicationRecord, type Offer } from '../../../src/tracker';
import { wallClock } from '../../../src/tracker/events';
import { TASKS_MAX } from '../../../src/tracker/schema';
import { withDueTask } from '../../../src/tracker/tasks';
import { NoticeDays } from '../../../src/ui/NoticeDays';
import { TakeHome } from '../../../src/ui/TakeHome';
import { OfferText } from '../../../src/ui/OfferText';
import { Button, Field, Input, SelectInput, Textarea } from '../ui/controls';

const CURRENCIES = ['CNY', 'AUD', 'USD', 'EUR', 'GBP', 'HKD', 'SGD', 'JPY', 'NZD', 'CAD'] as const;
const PARTS = [
  ['bonus', 'offer.bonus'],
  ['allowance', 'offer.allowance'],
  ['stock', 'offer.stock'],
  ['signOn', 'offer.signOn'],
] as const;

interface Props {
  record: ApplicationRecord;
  /** The notice period of the resume this was applied with. */
  notice?: string;
  onPatch: (changes: ApplicationPatch) => void;
}

/** A typed amount; undefined when empty or not one. */
export const amountOf = (text: string): number | undefined => {
  const n = Number(text);
  return text.trim() !== '' && Number.isFinite(n) && n >= 0 && n <= 1_000_000_000 ? n : undefined;
};

export function OfferSection({ record, notice = '', onPatch }: Props) {
  const t = useT();
  const language = useLanguage();
  const offer = record.offer;
  // The boxes below take their first value once, so they start afresh when a letter fills them.
  const [filled, setFilled] = useState(0);
  const reader = (
    <OfferText
      today={wallClock().slice(0, 10)}
      currency={offer?.currency ?? emptyOffer(language, 0).currency}
      classes={{ box: 'raf-form-stack', label: 'raf-field__label', input: 'raf-input raf-textarea', button: 'raf-btn', note: 'raf-field__help', list: 'raf-list', row: 'raf-row' }}
      onUse={({ change, reply }, notes) => {
        const from = offer ?? emptyOffer(language, Date.now());
        onPatch({
          offer: { ...from, ...change, notes: [from.notes, notes].filter(Boolean).join('\n').slice(0, 4000), updatedAt: Date.now() },
          ...(offer ? {} : { outcome: 'offer' as const }),
          ...(reply ? { events: withReplyBy(record, reply, crypto.randomUUID()) } : {}),
        });
        setFilled((n) => n + 1);
      }}
    />
  );
  if (!offer) {
    return (
      <div className="raf-form-stack">
        <p className="raf-caption">{t('offer.lead')}</p>
        {reader}
        <div className="raf-row">
          <Button icon="plus-lg" onClick={() => onPatch({ offer: emptyOffer(language, Date.now()), outcome: 'offer' })}>
            {t('offer.add')}
          </Button>
        </div>
      </div>
    );
  }
  const set = (change: Partial<Offer>) => onPatch({ offer: { ...offer, ...change, updatedAt: Date.now() } });
  const year = yearlyPay(offer);
  const first = firstYearPay(offer);
  return (
    <div className="raf-form-stack">
      <p className="raf-caption">{t('offer.lead')}</p>
      {reader}
      <div key={filled} className="raf-form-stack">
      <div className="raf-pair raf-pair--3">
        <Field label={t('offer.base')}>
          {(c) => <Input {...c} type="number" inputMode="decimal" min={0} step="any" defaultValue={offer.base ?? ''} onBlur={(e) => amountOf(e.target.value) !== offer.base && set({ base: amountOf(e.target.value) })} />}
        </Field>
        <Field label={t('offer.period')}>
          {(c) => (
            <SelectInput {...c} value={offer.period} onChange={(e) => set({ period: e.target.value as Offer['period'] })}>
              <option value="month">{t('offer.period.month')}</option>
              <option value="year">{t('offer.period.year')}</option>
            </SelectInput>
          )}
        </Field>
        {offer.period === 'month' ? (
          <Field label={t('offer.months')}>
            {(c) => (
              <Input
                {...c}
                type="number"
                min={1}
                max={36}
                step="any"
                defaultValue={offer.months}
                onBlur={(e) => {
                  const n = amountOf(e.target.value);
                  if (n !== undefined && n >= 1 && n <= 36 && n !== offer.months) set({ months: n });
                }}
              />
            )}
          </Field>
        ) : null}
        <Field label={t('offer.currency')}>
          {(c) => (
            <SelectInput {...c} value={offer.currency} onChange={(e) => set({ currency: e.target.value })}>
              {[...new Set([...CURRENCIES, offer.currency])].map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </SelectInput>
          )}
        </Field>
      </div>
      <div className="raf-pair raf-pair--3">
        {PARTS.map(([key, label]) => (
          <Field key={key} label={t(label)}>
            {(c) => (
              <Input {...c} type="number" inputMode="decimal" min={0} step="any" defaultValue={offer[key] ?? ''} onBlur={(e) => amountOf(e.target.value) !== offer[key] && set({ [key]: amountOf(e.target.value) })} />
            )}
          </Field>
        ))}
      </div>
      {year !== null ? (
        <p>
          <strong>
            {t('offer.year')} {formatPay(year, offer.currency, language)}
          </strong>
          {first !== null && first !== year ? ` · ${t('offer.firstYear')} ${formatPay(first, offer.currency, language)}` : ''}
        </p>
      ) : null}
      <TakeHome offer={offer} today={wallClock().slice(0, 10)} classes={{ box: 'raf-form-stack', label: 'raf-field__label', input: 'raf-input', note: 'raf-field__help', list: 'raf-list' }} />
      <div className="raf-pair raf-pair--3">
        <Field label={t('offer.reply')}>
          {(c) => <Input {...c} type="date" value={replyBy(record)?.date ?? ''} onChange={(e) => onPatch({ events: withReplyBy(record, e.target.value, crypto.randomUUID()) })} />}
        </Field>
        <Field label={t('offer.start')}>{(c) => <Input {...c} type="date" value={offer.startDate} onChange={(e) => set({ startDate: e.target.value })} />}</Field>
        <Field label={t('offer.hours')}>{(c) => <Input {...c} maxLength={200} defaultValue={offer.hours} onBlur={(e) => e.target.value !== offer.hours && set({ hours: e.target.value })} />}</Field>
      </div>
      <NoticeDays
        start={offer.startDate}
        notice={notice}
        today={wallClock().slice(0, 10)}
        china={offer.currency === 'CNY'}
        classes={{ box: 'raf-form-stack', label: 'raf-field__label', input: 'raf-input', button: 'raf-btn', note: 'raf-field__help', row: 'raf-row' }}
        onTask={(record.tasks?.length ?? 0) < TASKS_MAX ? (text, due) => onPatch({ tasks: withDueTask(record.tasks, text, crypto.randomUUID(), due) }) : undefined}
      />
      <label>
        <input type="checkbox" checked={offer.accepted === true} onChange={(e) => set({ accepted: e.target.checked })} /> {t('offer.accepted')}
      </label>
      <Field label={t('offer.notes')}>{(c) => <Textarea {...c} rows={3} maxLength={4000} defaultValue={offer.notes} onBlur={(e) => e.target.value !== offer.notes && set({ notes: e.target.value })} />}</Field>
      <p className="raf-caption">{t('offer.rate')}</p>
      <div className="raf-pair raf-pair--3">
        {OFFER_CRITERIA.map((key) => (
          <Field key={key} label={t(`offer.${key}`)}>
            {(c) => (
              <SelectInput
                {...c}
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
              </SelectInput>
            )}
          </Field>
        ))}
      </div>
      </div>
      <div className="raf-row">
        <Button icon="trash" onClick={() => onPatch({ offer: undefined })}>
          {t('offer.remove')}
        </Button>
      </div>
    </div>
  );
}
