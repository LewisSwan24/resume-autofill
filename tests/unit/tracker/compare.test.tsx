import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import type { FieldReport } from '../../../src/engine/types';
import { setLanguage } from '../../../src/i18n';
import { compareSent, lastSent, sameAnswer } from '../../../src/tracker/compare';
import { ApplicationRecordSchema, type SentRow } from '../../../src/tracker/schema';
import { CompareSent } from '../../../src/ui/CompareSent';

const row = (fieldId: string, label: string, over: Partial<FieldReport> = {}): FieldReport => ({ fieldId, label, fieldKey: null, section: null, outcome: 'filled', confidence: 1, ...over });
const holds = (values: Record<string, string>) => Object.entries(values).map(([fieldId, value]) => ({ frameId: 0, fieldId, value }));
const copy = (rows: Record<string, string> | SentRow[]) => ({ rows: Array.isArray(rows) ? rows : Object.entries(rows).map(([label, value]) => ({ label, value })), updatedAt: 5 });
const record = (id: string, company: string, sent?: ReturnType<typeof copy>) =>
  ApplicationRecordSchema.parse({ id, url: `https://jobs.example.com/${id}`, host: 'jobs.example.com', company, position: '后端', status: 'submitted', statusAt: 1, createdAt: 1, openedAt: 1, updatedAt: 1, ...(sent ? { sent } : {}) });

describe('sameAnswer', () => {
  it.each([
    ['2027-03-09', '2027年3月9日'],
    ['2027/3', '2027-03-09'],
    ['+86 138-0000-0001', '13800000001'],
    ['15,000', '15000'],
    ['5', '5天'],
    ['3 years', '3'],
    [' Example Labs, Inc ', 'example labs inc'],
  ])('%s is %s', (a, b) => expect(sameAnswer(a, b)).toBe(true));
  it.each([
    ['3.5', '35'],
    ['10-20', '1020'],
    ['10000-15000', '20000-15000'],
    ['2027-03-09', '2027-03-10'],
    ['2027-01', '2027-10-01'],
    ['是', '否'],
    ['-5', '5'],
    ['C', 'C++'],
    ['5天', '5个月'],
    ['15', '15k'],
    ['5', '6天'],
  ])('%s is not %s', (a, b) => expect(sameAnswer(a, b)).toBe(false));
});

describe('compareSent', () => {
  it('lists the short answers that differ, and only counts long ones', () => {
    const fields = [row('a', '期望月薪'), row('b', '到岗时间*'), row('c', '为什么想加入'), row('d', '新的问题')];
    const found = compareSent(fields, holds({ a: '15000', b: '2027-03-01', c: '新'.repeat(80), d: 'x' }), copy({ 期望月薪: '12,000', 到岗时间: '2027年3月', 为什么想加入: '旧'.repeat(80), 别的: 'y' }));
    expect(found.differences.map((d) => [d.label, d.now, d.before])).toEqual([['期望月薪', '15000', '12,000']]);
    expect(found).toMatchObject({ compared: 3, longer: 1, repeated: 0 });
  });

  it('does not guess which of two boxes of one name an answer belongs to', () => {
    const fields = [row('a', '开始时间'), row('b', '开始时间'), row('c', '电话')];
    const found = compareSent(fields, holds({ a: '2020-09', b: '2024-07', c: '1' }), copy([{ label: '开始时间', value: '2019-09' }, { label: '电话', value: '2' }, { label: '电话', value: '3' }]));
    expect(found).toEqual({ compared: 0, differences: [], longer: 0, repeated: 3 });
  });

  it('stays silent about an empty box and about what may never be kept', () => {
    const fields = [row('a', '期望月薪'), row('b', '登录密码'), row('c', '民族', { fieldKey: 'diversity.ethnicity' as FieldReport['fieldKey'] })];
    expect(compareSent(fields, holds({ b: 'q', c: '甲' }), copy({ 期望月薪: '1', 登录密码: 'w', 民族: '乙' })).differences).toEqual([]);
  });
});

it('takes the newest copy for this company, never the page’s own and never another company’s', () => {
  const newer = { ...copy({ a: '2' }), updatedAt: 9 };
  const all = [record('1', '北辰海洋科技', copy({ a: '1' })), record('2', '北京北辰海洋科技有限公司', newer), record('3', '青禾银行', { ...newer, updatedAt: 20 }), record('4', '北辰海洋科技')];
  expect(lastSent(all, '北辰海洋科技')?.id).toBe('2');
  expect(lastSent(all, '北辰海洋科技', '2')?.id).toBe('1');
  expect(lastSent(all, '南山物流')).toBeNull();
  expect(lastSent(all, '')).toBeNull();
});

it('changes a box only when pressed, and changes it back', async () => {
  setLanguage('zh');
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  const fill = vi.fn(() => Promise.resolve(true));
  const read = vi.fn(() => Promise.resolve(holds({ a: '15000' })));
  const classes = { box: '', note: '', row: '', button: '', list: '', link: '' };
  const field = row('a', '期望月薪');
  await act(async () => root.render(<CompareSent fields={[field]} url="https://jobs.example.com/9" company="北辰海洋科技" records={[record('1', '北辰海洋科技', copy({ 期望月薪: '12000' }))]} read={read} fill={fill} classes={classes} onSay={() => undefined} />));
  expect(read).not.toHaveBeenCalled();
  const press = (text: string) => act(async () => [...host.querySelectorAll('button')].find((b) => b.textContent === text)!.click());
  await press('和上次对一对');
  expect(host.textContent).toContain('这次：15000');
  expect(host.textContent).toContain('上次：12000');
  expect(fill).not.toHaveBeenCalled();
  await press('改成上次的');
  expect(fill).toHaveBeenLastCalledWith(field, '12000');
  await press('改回来');
  expect(fill).toHaveBeenLastCalledWith(field, '15000');
  act(() => root.unmount());
  host.remove();
});
