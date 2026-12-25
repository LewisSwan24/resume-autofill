// One figure of pay said by the hour, the day, the month and the year, before tax. By the hours a week and the monthly
// pays a year that go with it; in China by the 21.75 paid days a month that wages there are worked out on. Pure.

export type PayUnit = 'hour' | 'day' | 'month' | 'year';
export const PAY_UNITS: readonly PayUnit[] = ['hour', 'day', 'month', 'year'];

export interface PayTerms {
  hoursPerWeek: number;
  daysPerWeek: number;
  /** 13 薪: how many monthly pays a year has. */
  monthsPerYear: number;
  /** Paid days counted to a month in mainland China; otherwise 52 weeks are shared over twelve months. */
  china: boolean;
}

export const TERMS_ZH: PayTerms = { hoursPerWeek: 40, daysPerWeek: 5, monthsPerYear: 12, china: true };
export const TERMS_AU: PayTerms = { hoursPerWeek: 38, daysPerWeek: 5, monthsPerYear: 12, china: false };

const PAID_DAYS = 21.75;
const WEEKS = 52;

export const goodTerms = (t: PayTerms): boolean => t.hoursPerWeek > 0 && t.hoursPerWeek <= 100 && t.daysPerWeek > 0 && t.daysPerWeek <= 7 && t.monthsPerYear >= 1 && t.monthsPerYear <= 36;

/** Null when a figure makes no sense. Rounded to the cent under a hundred, and to whole amounts above. */
export function convertPay(amount: number, unit: PayUnit, terms: PayTerms): Record<PayUnit, number> | null {
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000_000 || !goodTerms(terms)) return null;
  const { hoursPerWeek, daysPerWeek, monthsPerYear, china } = terms;
  const hoursPerDay = hoursPerWeek / daysPerWeek;
  // A five-day week has 21.75 paid days a month; another length of week has its share of that.
  const daysPerMonth = china ? (PAID_DAYS * daysPerWeek) / 5 : (WEEKS * daysPerWeek) / 12;
  const month = unit === 'month' ? amount : unit === 'year' ? amount / monthsPerYear : unit === 'day' ? amount * daysPerMonth : amount * hoursPerDay * daysPerMonth;
  const day = month / daysPerMonth;
  const round = (n: number): number => (n < 100 ? Math.round(n * 100) / 100 : Math.round(n));
  return {
    hour: unit === 'hour' ? amount : round(day / hoursPerDay),
    day: unit === 'day' ? amount : round(day),
    month: unit === 'month' ? amount : round(month),
    year: unit === 'year' ? amount : round(month * monthsPerYear),
  };
}
