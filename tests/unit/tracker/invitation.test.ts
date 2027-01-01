import { expect, it } from 'vitest';
import { readInvitation } from '../../../src/tracker/invitation';

const read = (text: string) => readInvitation(text, '2026-12-27');

it('reads the day, the time and the length', () => {
  expect(read('诚邀您参加笔试，时间：1月5日（周二）19:00-21:00，请提前15分钟登录')).toMatchObject({ kind: 'test', date: '2027-01-05', time: '19:00', minutes: 120 });
  expect(read('We would like to invite you to a phone interview on Thursday 7 January at 2:30pm AEDT for about 30 minutes.')).toMatchObject({ kind: 'interview', date: '2027-01-07', time: '14:30', minutes: 30, zone: 'AEDT' });
  expect(read('请在2027年1月3日24:00前完成录制的AI面试')).toMatchObject({ date: '2027-01-03', time: '23:59', isDeadline: true });
});

it('a moved appointment has the new time, and keeps what it was', () => {
  expect(read('原定于12月30日14:00的面试因故改到1月4日上午10点半，地点不变。')).toMatchObject({ change: 'moved', date: '2027-01-04', time: '10:30', was: { date: '2026-12-30', time: '14:00' } });
});

it('a cancelled 二面 is not one to add', () => {
  expect(read('很抱歉，原定1月6日的二面取消，后续安排另行通知。').change).toBe('cancelled');
  expect(read('如需取消二面，请提前回复。二面时间1月6日14:00').change).toBeNull();
});

it('keeps the number of a Tencent meeting', () => {
  expect(read('一面安排在1月8日下午3点，腾讯会议：123-456-789，会议密码 1234').place).toContain('123-456-789');
});

it('reads a street address inside a sentence, and no old one', () => {
  const place = (t: string) => read(t).place;
  expect(place('Your interview on Thursday 7 January at 2:30pm is now in Level 4, 12 Example Street. See you then!')).toBe('Level 4, 12 Example Street');
  expect(place('Please come to our office at Suite 3, 40 Sample Road, Footscray VIC 3011 on Thursday 7 January at 2:30pm.')).toBe('Suite 3, 40 Sample Road, Footscray VIC 3011');
  expect(place('The interview on 7 January at 2:30pm will be held at 5 Harbour St on level one.')).toBe('5 Harbour St');
  expect(place('Your interview on 7 January at 2:30pm has moved from Level 2, 9 Old Road to 12 Example Street.')).toBe('12 Example Street');
  // A signature is no place to go to, and neither is a wait.
  expect(place('Your phone interview is on 7 January at 2:30pm.\nRegards,\nPat\nExample Pty Ltd\n12 Example Street, Hobart TAS 7000')).toBe('');
  expect(place('We will call you on 7 January at 2:30pm, in 2 weeks. By the way, bring your CV.')).toBe('');
});
