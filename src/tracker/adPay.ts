// What the jobs an applicant saved say they pay: 15-25K·14薪, 200-300/天, "$75,000 – $85,000 p.a.", "$32.50 per hour".
// Read from the applicant's own list, and set beside the pay they hope for. Pure.
import type { JobIntention } from '../schema';
import type { ApplicationRecord } from './schema';

export type AdUnit = 'hour' | 'day' | 'month' | 'year';
export interface AdPay {
  currency: string;
  unit: AdUnit;
  low: number;
  high: number;
}

const TIMES: Record<string, number> = { k: 1000, 千: 1000, 万: 10000, w: 10000 };
const FIGURE = '(\\d+(?:\\.\\d+)?)\\s*(k|千|万|w)?';
const RANGE = new RegExp(`${FIGURE}\\s*(?:元|/[年月天时])?\\s*(?:[-–—~～至到]|to\\b)\\s*(?:[A-Z]{0,3}\\s?[$¥£€])?\\s*${FIGURE}`, 'i');
const ONE = new RegExp(FIGURE, 'i');

function currencyOf(text: string): string {
  if (/US\$|\bUSD\b|美元/i.test(text)) return 'USD';
  if (/NZ\$|\bNZD\b/i.test(text)) return 'NZD';
  if (/HK\$|\bHKD\b|港币|港元/i.test(text)) return 'HKD';
  if (/S\$|\bSGD\b/i.test(text)) return 'SGD';
  if (/£|\bGBP\b/i.test(text)) return 'GBP';
  if (/€|\bEUR\b/i.test(text)) return 'EUR';
  if (/\$|\bAUD\b|super/i.test(text)) return 'AUD';
  return 'CNY';
}

/** Null where it names no figure (面议), or one that could mean anything. */
export function adPay(raw: string): AdPay | null {
  const text = raw.normalize('NFKC').replace(/(\d)[,，](?=\d{3}(?!\d))/g, '$1').trim();
  const range = RANGE.exec(text);
  const one = range ? null : ONE.exec(text);
  if (!range && !one) return null;
  const figure = (n: string, unit: string | undefined): number => Number(n) * (TIMES[(unit ?? '').toLowerCase()] ?? 1);
  // 15-25K, 1.5-2.5万: the unit is written once for both.
  const low = range ? figure(range[1]!, range[2] ?? range[4]) : figure(one![1]!, one![2]);
  const high = range ? figure(range[3]!, range[4] ?? (Number(range[3]) < 1000 ? range[2] : undefined)) : low;
  if (!(low > 0) || high < low || high > low * 20) return null;
  const currency = currencyOf(text);
  // A bare number is a year or a count as often as it is pay.
  if (one && !one[2] && !/[$¥£€元薪月时天年]|\b(?:AUD|USD|CNY|RMB|per|a|an|p\.?a|p\.?h|salary|pay|package)\b/i.test(text)) return null;
  if (one && /^\D{0,3}(?:19|20)\d{2}\s*(?:年|届)/.test(text)) return null;
  const china = currency === 'CNY';
  const unit: AdUnit | null = /时|hour|\bhr\b|\bp\.?h\b/i.test(text)
    ? 'hour'
    : /天|日|\bday\b|daily/i.test(text)
      ? 'day'
      : /月|month/i.test(text)
        ? 'month'
        : /年|year|annum|annual|\bp\.?a\b|package/i.test(text)
          ? 'year'
          : // Nothing says how often: only a size that fits one of them.
            china
            ? low >= 1500 && high < 100_000
              ? 'month'
              : low >= 100_000
                ? 'year'
                : null
            : low >= 20_000
              ? 'year'
              : high <= 200 && low >= 15
                ? 'hour'
                : null;
  return unit ? { currency, unit, low, high } : null;
}

export interface PayGroup {
  currency: string;
  unit: AdUnit;
  jobs: { id: string; company: string; position: string; city: string; low: number; high: number }[];
  /** The one in the middle of all the lowest and of all the highest figures. */
  low: number;
  high: number;
  least: number;
  most: number;
  /** How many reach the least the applicant hopes for; null where they gave none, or in another currency. */
  reach: number | null;
  /** The least hoped for, in this group's unit. */
  hoped: number | null;
}

const middle = (list: number[]): number => {
  const s = [...list].sort((a, b) => a - b);
  const at = Math.floor(s.length / 2);
  return s.length % 2 ? s[at]! : (s[at - 1]! + s[at]!) / 2;
};

const IN_TEXT = /(?:薪资|薪酬|月薪|年薪|日薪|时薪|工资|待遇|salary|remuneration|pay rate|hourly rate|package)[^\n]{0,10}?[:：\s]\s*([^\n]{2,60})/i;

/** Monthly and yearly figures of one currency are one group: by the month in China, by the year elsewhere. */
export function payGroups(records: readonly ApplicationRecord[], hope: Pick<JobIntention, 'salaryMin' | 'salaryCurrency' | 'salaryPeriod'> | null): PayGroup[] {
  const groups = new Map<string, Omit<PayGroup, 'low' | 'high' | 'least' | 'most' | 'reach' | 'hoped'>>();
  for (const r of records) {
    const pay = adPay(r.job?.salary || (IN_TEXT.exec(r.job?.text ?? '')?.[0] ?? ''));
    if (!pay) continue;
    const china = pay.currency === 'CNY';
    const unit = pay.unit === 'month' || pay.unit === 'year' ? (china ? 'month' : 'year') : pay.unit;
    const by = unit === pay.unit ? 1 : unit === 'month' ? 1 / 12 : 12;
    const key = `${pay.currency} ${unit}`;
    const group = groups.get(key) ?? { currency: pay.currency, unit, jobs: [] };
    group.jobs.push({ id: r.id, company: r.company, position: r.position, city: r.job?.city ?? '', low: Math.round(pay.low * by), high: Math.round(pay.high * by) });
    groups.set(key, group);
  }
  return [...groups.values()]
    .map((g): PayGroup => {
      const own = hope?.salaryMin && hope.salaryCurrency === g.currency ? { amount: hope.salaryMin, period: hope.salaryPeriod } : null;
      const hoped = !own || !own.period ? null : own.period === g.unit ? own.amount : own.period === 'month' && g.unit === 'year' ? own.amount * 12 : own.period === 'year' && g.unit === 'month' ? Math.round(own.amount / 12) : null;
      return {
        ...g,
        jobs: [...g.jobs].sort((a, b) => b.high - a.high || b.low - a.low),
        low: middle(g.jobs.map((j) => j.low)),
        high: middle(g.jobs.map((j) => j.high)),
        least: Math.min(...g.jobs.map((j) => j.low)),
        most: Math.max(...g.jobs.map((j) => j.high)),
        reach: hoped === null ? null : g.jobs.filter((j) => j.high >= hoped).length,
        hoped,
      };
    })
    .sort((a, b) => b.jobs.length - a.jobs.length);
}

/** Towns with two jobs or more, the best paid first. */
export function byCity(group: PayGroup): { city: string; n: number; low: number; high: number }[] {
  const cities = new Map<string, PayGroup['jobs']>();
  for (const j of group.jobs) {
    const city = j.city.split(/[·・\-/,，、\s]/)[0]?.replace(/市$/, '').trim();
    if (city) cities.set(city, [...(cities.get(city) ?? []), j]);
  }
  return [...cities]
    .filter(([, jobs]) => jobs.length >= 2)
    .map(([city, jobs]) => ({ city, n: jobs.length, low: middle(jobs.map((j) => j.low)), high: middle(jobs.map((j) => j.high)) }))
    .sort((a, b) => b.high - a.high);
}
