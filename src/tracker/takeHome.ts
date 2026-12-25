// What is left of an offer after tax, by the published rules for an employee whose only income is this job: mainland
// China (comprehensive income, the year-end bonus taxed on its own or with the rest) and Australia (a tax resident).
// An estimate to compare offers by. Shares, sign-on money and anything the applicant has not said are left out. Pure.
import type { Offer } from './schema';

export interface TakeHomeTerms {
  /** China: the applicant's own share of the housing fund, in per cent. */
  housingFund: number;
  /** China: pension, medical and unemployment insurance together, the applicant's own share in per cent. */
  insurance: number;
  /** China: the monthly amount contributions are worked out on; null for the monthly wage. */
  contributionBase: number | null;
  /** China: 专项附加扣除 a month, rent, parents, children. */
  deductions: number;
  /** Australia: the figure on the offer is a package with super inside it. */
  superInside: boolean;
}

export const DEFAULT_TERMS: TakeHomeTerms = { housingFund: 5, insurance: 10.5, contributionBase: null, deductions: 0, superInside: false };

const TERMS_KEY = 'raf.takeHome';

const within = (n: unknown, max: number, otherwise: number): number => (typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= max ? n : otherwise);

export function parseTerms(raw: unknown): TakeHomeTerms {
  const from = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  return {
    housingFund: within(from.housingFund, 12, DEFAULT_TERMS.housingFund),
    insurance: within(from.insurance, 20, DEFAULT_TERMS.insurance),
    contributionBase: from.contributionBase === null || from.contributionBase === undefined ? null : within(from.contributionBase, 1_000_000, 0) || null,
    deductions: within(from.deductions, 100_000, DEFAULT_TERMS.deductions),
    superInside: from.superInside === true,
  };
}

/** Kept on this device only; the terms hold no pay. */
export function readTerms(): TakeHomeTerms {
  try {
    return parseTerms(JSON.parse(localStorage.getItem(TERMS_KEY) ?? 'null'));
  } catch {
    return DEFAULT_TERMS;
  }
}

export function keepTerms(terms: TakeHomeTerms): void {
  try {
    localStorage.setItem(TERMS_KEY, JSON.stringify(terms));
  } catch {
    /* then only for this visit */
  }
}

export interface TakeHome {
  place: 'china' | 'australia';
  /** The tax year the rates used are for. */
  year: string;
  /** Before tax, with only what is counted here. */
  gross: number;
  contributions: number;
  tax: number;
  net: number;
  /** An ordinary month; the bonus is not spread over it. */
  netMonth: number;
  /** China: whether the bonus was taxed on its own, the cheaper of the two ways; null with no bonus. */
  bonusAlone: boolean | null;
  /** Australia: what the employer pays into super beside the pay. */
  superPaid: number;
}

/** Up to this much of taxable income, this rate, less this quick deduction. */
const CHINA_YEAR: readonly (readonly [number, number, number])[] = [
  [36_000, 0.03, 0],
  [144_000, 0.1, 2_520],
  [300_000, 0.2, 16_920],
  [420_000, 0.25, 31_920],
  [660_000, 0.3, 52_920],
  [960_000, 0.35, 85_920],
  [Infinity, 0.45, 181_920],
];
/** 综合所得税率表 by the month, for a bonus taxed on its own (财政部 税务总局公告2023年第30号, until the end of 2027). */
const CHINA_BONUS: readonly (readonly [number, number, number])[] = [
  [3_000, 0.03, 0],
  [12_000, 0.1, 210],
  [25_000, 0.2, 1_410],
  [35_000, 0.25, 2_660],
  [55_000, 0.3, 4_410],
  [80_000, 0.35, 7_160],
  [Infinity, 0.45, 15_160],
];
const CHINA_FREE = 60_000;
const BONUS_ALONE_UNTIL = '2027-12-31';

const chinaTax = (taxable: number): number => {
  if (taxable <= 0) return 0;
  const [, rate, off] = CHINA_YEAR.find(([to]) => taxable <= to)!;
  return taxable * rate - off;
};
const bonusTax = (bonus: number): number => {
  const [, rate, off] = CHINA_BONUS.find(([to]) => bonus / 12 <= to)!;
  return Math.max(0, bonus * rate - off);
};

const AU_NEXT = '2027-07-01';
/** Resident rates: 15% on the first band in 2026–27, 14% from 1 July 2027. */
const australiaTax = (income: number, today: string): number => {
  const first = today >= AU_NEXT ? 0.14 : 0.15;
  const bands: readonly (readonly [number, number, number])[] = [
    [18_200, 45_000, first],
    [45_000, 135_000, 0.3],
    [135_000, 190_000, 0.37],
    [190_000, Infinity, 0.45],
  ];
  const tax = bands.reduce((sum, [from, to, rate]) => sum + Math.max(0, Math.min(income, to) - from) * rate, 0);
  const offset = income <= 37_500 ? 700 : income <= 45_000 ? 700 - (income - 37_500) * 0.05 : Math.max(0, 325 - (income - 45_000) * 0.015);
  return Math.max(0, tax - offset);
};
const MEDICARE = 0.02;
const SUPER = 0.12;
/** Employers need pay super on no more than this much a year (ATO, 2026–27). */
const SUPER_BASE_MOST = 270_830;

/** `today` is a local YYYY-MM-DD. Null until the base pay is known, and for any other currency. */
export function takeHome(offer: Offer, terms: TakeHomeTerms, today: string): TakeHome | null {
  if (offer.base === undefined || offer.base <= 0) return null;
  const allowance = (offer.allowance ?? 0) * 12;
  if (offer.currency === 'CNY') {
    const month = offer.period === 'month' ? offer.base : offer.base / 12;
    const paidMonths = offer.period === 'month' ? Math.min(12, offer.months) : 12;
    const wage = month * paidMonths + allowance;
    // The thirteenth month and on is paid as a bonus.
    const bonus = (offer.period === 'month' ? Math.max(0, offer.months - 12) * month : 0) + (offer.bonus ?? 0);
    const contributions = ((terms.contributionBase ?? month) * paidMonths * (terms.housingFund + terms.insurance)) / 100;
    const taxable = wage - contributions - CHINA_FREE - terms.deductions * 12;
    const together = chinaTax(taxable + bonus);
    const apart = chinaTax(taxable) + bonusTax(bonus);
    const alone = bonus > 0 ? today <= BONUS_ALONE_UNTIL && apart < together : null;
    const tax = alone ? apart : together;
    return { place: 'china', year: '2026', gross: wage + bonus, contributions, tax, net: wage + bonus - contributions - tax, netMonth: (wage - contributions - chinaTax(taxable)) / paidMonths, bonusAlone: alone, superPaid: 0 };
  }
  if (offer.currency === 'AUD') {
    const paid = offer.period === 'month' ? offer.base * offer.months : offer.base;
    const base = terms.superInside ? paid / (1 + SUPER) : paid;
    const bonus = offer.bonus ?? 0;
    const income = base + allowance + bonus;
    const taxOf = (n: number): number => australiaTax(n, today) + n * MEDICARE;
    const tax = taxOf(income);
    const usual = base + allowance;
    return { place: 'australia', year: today >= AU_NEXT ? '2027–28' : '2026–27', gross: income, contributions: 0, tax, net: income - tax, netMonth: (usual - taxOf(usual)) / 12, bonusAlone: null, superPaid: Math.min(base, SUPER_BASE_MOST) * SUPER };
  }
  return null;
}
