// Pay after tax, against figures worked out by hand from the published tables: ATO resident rates 2026–27 and 2027–28, low
// income offset, 2% levy, 12% super up to the yearly base; China's 综合所得税率表 and 财政部 税务总局公告2023年第30号.
import { describe, expect, it } from 'vitest';
import { OfferSchema } from '../../../src/tracker/schema';
import { DEFAULT_TERMS, takeHome } from '../../../src/tracker/takeHome';

const TODAY = '2026-12-25';
const aud = (base: number, today = TODAY) => takeHome(OfferSchema.parse({ base, period: 'year', currency: 'AUD', updatedAt: 0 }), DEFAULT_TERMS, today)!;
const cny = (over: Record<string, unknown>, today = TODAY) => takeHome(OfferSchema.parse({ base: 10_000, period: 'month', months: 12, currency: 'CNY', updatedAt: 0, ...over }), DEFAULT_TERMS, today)!;

describe('Australia', () => {
  it('takes the offset off the tax and adds the levy', () => {
    // 26,800 × 15% = 4,020, less the offset of 325, plus 900.
    expect(aud(45_000).tax).toBeCloseTo(4_595, 2);
    // 4,020 + 55,000 × 30% = 20,520, no offset left, plus 2,000.
    expect(aud(100_000).tax).toBeCloseTo(22_520, 2);
    expect(aud(100_000).year).toBe('2026–27');
  });

  it('uses 14% on the first band from 1 July 2027', () => {
    expect(aud(100_000, '2027-07-01').tax).toBeCloseTo(22_252, 2);
    expect(aud(100_000, '2027-07-01').year).toBe('2027–28');
  });

  it('counts super on no more than the yearly base', () => {
    expect(aud(100_000).superPaid).toBeCloseTo(12_000, 2);
    expect(aud(400_000).superPaid).toBeCloseTo(270_830 * 0.12, 2);
  });
});

describe('China', () => {
  it('taxes a year of wages after 60,000 and the contributions', () => {
    // 120,000 − 18,600 − 60,000 = 41,400 → 10% less 2,520.
    expect(cny({}).tax).toBeCloseTo(1_620, 2);
    expect(cny({}).year).toBe('2026');
  });

  it('takes the cheaper way with a bonus, until the end of 2027', () => {
    const both = cny({ base: 30_000, bonus: 36_000 });
    // 360,000 − 55,800 − 60,000 = 244,200 → 20% less 16,920 = 31,920; the bonus on its own 3% = 1,080.
    expect(both.tax).toBeCloseTo(33_000, 2);
    expect(both.bonusAlone).toBe(true);
    // With the rest: 280,200 → 39,120.
    expect(cny({ base: 30_000, bonus: 36_000 }, '2028-01-01').tax).toBeCloseTo(39_120, 2);
  });
});
