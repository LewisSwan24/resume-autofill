import { describe, expect, it } from 'vitest';
import { readOffer } from '../../../src/tracker/offerText';
import { warningsOf } from '../../../src/tailor/warnings';
import { conditionsOf } from '../../../src/tailor/conditions';
import { createSampleProfile } from '../../../src/schema';

const read = (text: string) => readOffer(text, '2026-12-27');

describe('an offer letter', () => {
  it('in Chinese', () => {
    const r = read('一、税前月薪人民币18,000元，每年发放14薪。\n二、签字费20,000元。\n三、餐补每月500元。\n四、入职日期：2027年3月1日。\n五、请于2027年1月10日前回复是否接受。');
    expect(r.change).toMatchObject({ base: 18000, period: 'month', currency: 'CNY', months: 14, signOn: 20000, allowance: 500, startDate: '2027-03-01' });
    expect(r.reply).toBe('2027-01-10');
  });
  it('年底双薪 is a thirteenth month', () => expect(read('月薪12000元，年底双薪。').change.months).toBe(13));
  it('in English', () => {
    const r = read('Your base salary will be $82,000 per annum plus superannuation. Your employment starts on 1 February 2027. Location: Canberra ACT. Please sign and return by 15 January 2027.');
    expect(r.change).toMatchObject({ base: 82000, period: 'year', currency: 'AUD', startDate: '2027-02-01' });
    expect(r.reply).toBe('2027-01-15');
    expect(r.missing).not.toContain('place');
  });
});

describe('what should make someone stop', () => {
  it.each(['入职前需缴纳押金500元，离职退还。', 'Send your bank card and online banking password', '请提供银行卡密码和验证码', '试岗7天无工资。'])('%s', (text) => expect(warningsOf(text)).toHaveLength(1));
  it.each(['本公司不收取任何费用，谨防诈骗。', '负责公司培训费用的预算管理', '会计岗：熟悉押金、保证金的账务处理', 'ABN 12 345 678 901. Example Pty Ltd'])('nothing in: %s', (text) => expect(warningsOf(text)).toEqual([]));
});

it('years of a skill are years of work; years of study are not', () => {
  const resume = createSampleProfile().resumes[0]!;
  const years = (text: string) => conditionsOf(text, resume, '2026-12-27').filter((c) => c.kind === 'years').map((c) => c.asked);
  expect(years('2+ years of Python')).toEqual(['2']);
  expect(years('2+ years of university study')).toEqual([]);
});
