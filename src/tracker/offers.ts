// Offers side by side: a year's pay worked out the same way for each, and a score from the applicant's own ratings and
// what matters to them. Nothing is converted between currencies and nothing missing is guessed. Pure.
import { OFFER_CRITERIA, type ApplicationEvent, type ApplicationRecord, type Offer, type OfferCriterion } from './schema';
import { withEvent } from './events';

export type WeightKey = 'pay' | OfferCriterion;
export const WEIGHT_KEYS: readonly WeightKey[] = ['pay', ...OFFER_CRITERIA];
export const WEIGHT_MAX = 5;
export type OfferWeights = Record<WeightKey, number>;
export const DEFAULT_WEIGHTS: OfferWeights = { pay: 3, growth: 3, team: 3, balance: 3, place: 3, stability: 3 };

export function parseWeights(raw: unknown): OfferWeights {
  const from = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const out = { ...DEFAULT_WEIGHTS };
  for (const key of WEIGHT_KEYS) {
    const n = from[key];
    if (typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= WEIGHT_MAX) out[key] = n;
  }
  return out;
}

export const emptyOffer = (language: 'zh' | 'en', now: number): Offer => ({
  currency: language === 'zh' ? 'CNY' : 'AUD',
  period: language === 'zh' ? 'month' : 'year',
  months: 12,
  startDate: '',
  hours: '',
  notes: '',
  ratings: {},
  updatedAt: now,
});

/** What a usual year pays before tax, without the sign-on money; null until the base pay is known. */
export function yearlyPay(offer: Offer): number | null {
  if (offer.base === undefined) return null;
  const base = offer.period === 'month' ? offer.base * offer.months : offer.base;
  return base + (offer.bonus ?? 0) + (offer.allowance ?? 0) * 12 + (offer.stock ?? 0);
}

export const firstYearPay = (offer: Offer): number | null => {
  const year = yearlyPay(offer);
  return year === null ? null : year + (offer.signOn ?? 0);
};

export function formatPay(amount: number, currency: string, language: 'zh' | 'en'): string {
  try {
    return new Intl.NumberFormat(language === 'zh' ? 'zh-CN' : 'en-AU', { style: 'currency', currency, maximumFractionDigits: 0 }).format(amount);
  } catch {
    return `${currency} ${Math.round(amount).toLocaleString('en-US')}`;
  }
}

/** The day an answer is due: the application's open "offer" date. */
export const replyBy = (record: Pick<ApplicationRecord, 'events'>): ApplicationEvent | undefined => (record.events ?? []).find((e) => e.kind === 'offer' && !e.done);

/** That day changed; an empty one takes the date off the calendar. */
export function withReplyBy(record: Pick<ApplicationRecord, 'events'>, date: string, id: string): ApplicationEvent[] {
  const mine = replyBy(record);
  if (!date) return (record.events ?? []).filter((e) => e !== mine);
  return withEvent(record.events, mine ? { ...mine, date } : { id, kind: 'offer', date, title: '', place: '', notes: '', done: false });
}

export interface OfferColumn {
  record: ApplicationRecord;
  offer: Offer;
  year: number | null;
  firstYear: number | null;
  reply: string | null;
  /** 0 to 100 over the counted criteria; null when none can be counted. */
  score: number | null;
}

export interface OfferComparison {
  columns: OfferColumn[];
  /** What the score rests on: a criterion counts once every offer has it, so that a blank never costs an offer points. */
  counted: WeightKey[];
  /** Wanted by the applicant's weights but missing in at least one offer. */
  missing: WeightKey[];
  mixedCurrency: boolean;
}

export const hasOffer = (r: ApplicationRecord): r is ApplicationRecord & { offer: Offer } => r.offer !== undefined && r.outcome !== 'rejected' && r.outcome !== 'withdrawn';

export function compareOffers(records: readonly ApplicationRecord[], weights: OfferWeights): OfferComparison {
  const list = records.filter(hasOffer);
  const years = list.map((r) => yearlyPay(r.offer));
  const mixedCurrency = new Set(list.map((r) => r.offer.currency)).size > 1;
  const most = Math.max(0, ...years.map((y) => y ?? 0));
  const value = (i: number, key: WeightKey): number | null => {
    if (key !== 'pay') return list[i]!.offer.ratings[key] ?? null;
    const year = years[i] ?? null;
    return mixedCurrency || year === null || most === 0 ? null : (year / most) * 5;
  };
  const wanted = WEIGHT_KEYS.filter((k) => weights[k] > 0);
  const counted = list.length === 0 ? [] : wanted.filter((k) => list.every((_, i) => value(i, k) !== null));
  const total = counted.reduce((sum, k) => sum + weights[k], 0);
  const columns = list.map((record, i): OfferColumn => ({
    record,
    offer: record.offer,
    year: years[i] ?? null,
    firstYear: firstYearPay(record.offer),
    reply: replyBy(record)?.date ?? null,
    score: total === 0 ? null : Math.round((counted.reduce((sum, k) => sum + (value(i, k) ?? 0) * weights[k], 0) / total) * 20),
  }));
  columns.sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || (a.reply ?? '9').localeCompare(b.reply ?? '9'));
  return { columns, counted, missing: wanted.filter((k) => !counted.includes(k) && !(k === 'pay' && mixedCurrency)), mixedCurrency };
}
