import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setLanguage } from '../../../src/i18n';
import { FIELD_SYNONYMS, allSynonyms } from '../../../src/dictionary/fields';
import type { FieldKey } from '../../../src/engine/types';
import type { FieldReport } from '../../../src/engine/types';
import { isReachable } from '../../../src/tracker/reach';
import { ApplicationRecordSchema, type ApplicationRecord, type SentCopy } from '../../../src/tracker/schema';
import { addSent, rowReaches, sentRows, withReach, withoutReach, type WithSent } from '../../../src/tracker/sent';
import { KeptPhones } from '../../../src/ui/KeptPhones';
import { SentCopyView } from '../../../src/ui/SentCopyView';

// An e-mail address, two links, a time of day and the town of a course.
const SHARED_NAMES = [
  ...['所在地', '所在地点', 'Location'].map((n) => `basics.currentLocation ${n}`),
  ...['国家', '国家/地区', '所在国家', '所在国家/地区', 'Country'].map((n) => `contact.addressCountry ${n}`),
  ...['城市', 'City'].map((n) => `contact.addressCity ${n}`),
  ...['所在地', 'City'].map((n) => `family.address ${n}`),
];
const KEPT_ON_PURPOSE = ['contact.email', 'contact.github', 'questions.contactTime', 'projects.link', 'training.city'];
beforeEach(() => setLanguage('zh'));
afterEach(cleanup);

describe('a phone number or an address, by the question alone', () => {
  it.each([
    '手机', '联系电话（必填）', '手机号码*', '紧急联系人电话：', '联系方式', '微信号', 'QQ', '家庭住址', '现居住地址', '通讯地址', '邮政编码', '户籍所在地', '现居城市', '姓名/电话', '邮箱地址 / 手机',
    '电话1', '电话 2（选填）', '手机号（国内）及区号', '家庭电话（是否与本人同住）', '紧急联系人姓名、关系及电话', '您的手机号是多少？', '你的家庭地址在哪里？', '微信（同手机号）', '微信号（是否同手机号）', '手机？', '地址（请说明楼层）', '宿舍地址和邮编',
    'Phone', 'Mobile number', 'Phone (mobile) *', 'Contact number', 'Contact details', 'Emergency contact phone', 'Tel', 'Tel.', 'Home address', 'Address', 'Address line 1', 'Address Line 2 (optional)', 'Postcode', 'Zip code', 'Suburb', 'Current location',
    'Phone1', 'Phone 2', 'Phone number including area code', 'Phone number with country code', 'Street name', 'Street number', 'Address2', 'Suburb / Town', 'What is your phone number?', 'What is your current address?', 'Email or phone', 'Residential address in Australia', 'phone_number', 'Address?', 'Postcode?', 'Mobile (which one do you use?)', 'What about a phone number',
  ])('%s', (label) => expect(isReachable({ label })).toBe(true));
  it.each([
    '是否接受电话面试', '请描述一款你常用的手机应用', '你怎么看微信的产品设计？', '微信公众号运营经验', '作品集地址', 'GitHub 地址', '邮箱地址', '个人网站地址', '意向城市', '工作地点', '紧急联系人', '手机品牌市场分析经历', '期望月薪', '姓名', '你为什么想加入我们？',
    'Email address', 'E-mail address', 'Website address', 'Emergency contact', 'Tell us about a mobile product you like', 'Preferred city', 'How should we address you?', 'Do you have a phone interview preference?', 'Describe a mobile app you built', 'How would you address a conflict in a team?', 'Hotel experience', 'Telling your story',
  ])('not %s', (label) => expect(isReachable({ label })).toBe(false));
  it('the resume’s own name for the box goes first, and a mobile number is one under any question', () => {
    expect(isReachable({ label: '其他', fieldKey: 'referees.phone' })).toBe(true);
    expect(isReachable({ label: '联系方式', fieldKey: 'contact.email' })).toBe(false);
    expect(isReachable({ label: '紧急联系人', fieldKey: 'emergencyContact.name' }, '甲某 13900000000')).toBe(true);
    for (const value of ['139 0000 0000', '+86 139-0000-0000', '0400 000 000', '+61 400 000 000', '甲某，母亲，13900000000', '139.0000.0000', '(0400) 000.000', '1390 000 0000', '+61 (0)400 000 000', '04 0000 0000', '139-000-00000']) expect(isReachable({ label: '备注' }, value)).toBe(true);
    for (const value of ['2026-07-01', '15000', '20210001234', '0', '3.8/4.0', '甲某', '2019.09 - 2023.06', '2026/07/01', '01-04-2026', 'https://example.com/1390000', `${'我做过的事。'.repeat(20)}13900000000`]) expect(isReachable({ label: '备注' }, value)).toBe(false);
  });
});

/** Every box the filler knows, by its own key: whatever its key or its words say of a phone number or a place to live. */
it('no phone number or address in the dictionary is missed', () => {
  const PLACE_OR_PHONE = /电话|手机|座机|微信|住址|(?<!邮箱|邮件|网站|网址|主页|作品|博客|链接|个人网页|领英)地址|邮编|邮政编码|\b(?:phone|mobile|telephone|wechat|postcode|zip code|street|suburb)\b|(?<!e-?mail |web |website |profile |site )\baddress\b/i;
  const kept = (Object.keys(FIELD_SYNONYMS) as FieldKey[]).filter((key) => {
    const words = [...allSynonyms(key)];
    return words.some((w) => PLACE_OR_PHONE.test(w)) && !isReachable({ label: words[0]!, fieldKey: key });
  });
  expect(kept.join(' ')).toBe(KEPT_ON_PURPOSE.join(' '));
});

const rows = (all: Record<string, string>) => Object.entries(all).map(([label, value]) => ({ label, value }));
const record = (id: string, company: string, sent?: SentCopy) =>
  ApplicationRecordSchema.parse({ id, url: `https://jobs.example.com/${id}`, host: 'jobs.example.com', company, position: '后端', status: 'submitted', statusAt: 1, createdAt: 1, openedAt: 1, updatedAt: 1, ...(sent ? { sent } : {}) });
const OLD = { rows: rows({ 姓名: '甲某', 手机: '13900000000', 家庭住址: '示例路 1 号', 期望月薪: '15000' }), updatedAt: 5 };

it('a copy says whether they were asked for, and once asked for stays so', () => {
  expect(addSent(undefined, rows({ 手机: '1' }), 1, true).phones).toBe(true);
  expect(addSent(undefined, rows({ 姓名: '1' }), 1).phones).toBeUndefined();
  expect(addSent({ rows: [], updatedAt: 1, phones: true }, rows({ 姓名: '1' }), 2).phones).toBe(true);
});

it('only copies that nobody asked to hold them are pointed at', () => {
  const all = [record('a', '北辰海洋科技', OLD), record('b', '青禾银行', { ...OLD, phones: true }), record('c', '云帆物流', { rows: rows({ 姓名: '甲某' }), updatedAt: 1 }), record('d', '无')];
  expect(withReach(all).map((r) => r.id)).toEqual(['a']);
  expect(withoutReach(OLD)).toEqual({ rows: rows({ 姓名: '甲某', 期望月薪: '15000' }), updatedAt: 5 });
  expect(withoutReach({ rows: rows({ 手机: '1' }), updatedAt: 1 })).toBeNull();
});

describe('the notice', () => {
  const start = (first: ApplicationRecord[]) => {
    let records = first;
    const undo: { current?: () => void } = {};
    const said: string[] = [];
    const change = vi.fn(async (how: (r: WithSent) => SentCopy | null, chosen: readonly WithSent[]) => {
      records = records.map((r) => (chosen.some((c) => c.id === r.id) ? record(r.id, r.company, how({ ...r, sent: r.sent ?? chosen.find((c) => c.id === r.id)!.sent }) ?? undefined) : r));
      view.rerender(ui());
      return true;
    });
    const ui = () => <KeptPhones records={records} change={change} classes={{ box: '', title: '', note: '', row: '', button: '' }} onSay={(text, back) => (said.push(text), back && (undo.current = back))} />;
    const view = render(ui());
    return { sent: () => records.map((r) => r.sent), undo, said, change };
  };
  it('changes nothing by itself, takes them out in one go, and puts them back', async () => {
    const only = { rows: rows({ 联系电话: '13900000000' }), updatedAt: 3 };
    const it = start([record('a', '北辰海洋科技', OLD), record('b', '青禾银行', only), record('c', '云帆物流')]);
    expect(screen.getByText(/以前留的 2 份里还有：北辰海洋科技、青禾银行/)).toBeTruthy();
    expect(it.change).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: '清掉电话和地址' }));
    await waitFor(() => expect(it.said).toEqual(['已清掉 2 份里的电话和地址']));
    expect(it.sent()).toEqual([{ rows: rows({ 姓名: '甲某', 期望月薪: '15000' }), updatedAt: 5 }, undefined, undefined]);
    expect(screen.queryByRole('region')).toBeNull();
    it.undo.current!();
    await waitFor(() => expect(it.sent()).toEqual([OLD, only, undefined]));
  });
  it('left as they are, they are not brought up again', async () => {
    const it = start([record('a', '北辰海洋科技', OLD)]);
    fireEvent.click(screen.getByRole('button', { name: '就这样留着' }));
    await waitFor(() => expect(screen.queryByRole('region')).toBeNull());
    expect(it.sent()).toEqual([{ ...OLD, phones: true }]);
  });
});

it('one copy has the button only while it holds any', () => {
  const clear = vi.fn();
  const view = (copy: SentCopy) => render(<SentCopyView copy={copy} classes={{ input: '', button: '' }} onSay={() => undefined} onForget={() => undefined} onClear={clear} />);
  view(OLD);
  fireEvent.click(screen.getByRole('button', { name: '清掉电话和地址' }));
  expect(clear).toHaveBeenCalledOnce();
  cleanup();
  view(withoutReach(OLD)!);
  expect(screen.queryByRole('button', { name: '清掉电话和地址' })).toBeNull();
});

it('a part of an address goes with the rest, whatever it is called on the page', () => {
  const field = (fieldId: string, label: string, fieldKey?: string) => ({ fieldId, label, ...(fieldKey ? { fieldKey } : {}) }) as unknown as FieldReport;
  const fields = [field('a', 'Suburb/City', 'contact.addressCity'), field('b', 'Where do you live?', 'contact.addressFull'), field('c', 'Preferred city', 'jobIntention.cities')];
  const values = fields.map((f) => ({ frameId: 0, fieldId: f.fieldId, value: 'Canberra' }));
  expect(sentRows(fields, values).map((r) => r.label)).toEqual(['Preferred city']);
  const kept = addSent(undefined, sentRows(fields, values, true), 1, true);
  expect(kept.rows.map((r) => r.reach === true)).toEqual([true, true, false]);
  expect(ApplicationRecordSchema.parse(record('a', 'x', kept)).sent).toEqual(kept);
  expect(withoutReach(kept)!.rows.map((r) => r.label)).toEqual(['Preferred city']);
});

it('a copy from before has no marks: every name the dictionary has for a phone number or an address is known', () => {
  const missed = (Object.keys(FIELD_SYNONYMS) as FieldKey[])
    .filter((key) => isReachable({ label: '', fieldKey: key }))
    .flatMap((key) => allSynonyms(key).filter((label) => !rowReaches({ label, value: 'x' })).map((label) => `${key} ${label}`));
  // A town or a country by itself, which other questions ask for as well.
  expect(missed).toEqual(SHARED_NAMES);
  for (const label of ['State', 'Suburb/City', '区号']) expect(rowReaches({ label, value: 'x' })).toBe(true);
  for (const label of ['期望城市', 'Preferred location', '学校', 'Company', '期望月薪', '姓名']) expect(rowReaches({ label, value: 'x' })).toBe(false);
});
