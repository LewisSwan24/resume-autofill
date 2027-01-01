import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FieldReport } from '../../../src/engine/types';
import { setLanguage } from '../../../src/i18n';
import { batchOf, compareBatch, otherJobs, unlikeOthers, type Sent } from '../../../src/tracker/batch';
import { ApplicationRecordSchema } from '../../../src/tracker/schema';
import { CompareSent } from '../../../src/ui/CompareSent';
import { SentCopyView } from '../../../src/ui/SentCopyView';

const DAY = 86_400_000;
const NOW = Date.now();
const row = (fieldId: string, label: string, over: Partial<FieldReport> = {}): FieldReport => ({ fieldId, label, fieldKey: null, section: null, outcome: 'filled', confidence: 1, ...over });
const holds = (values: Record<string, string>) => Object.entries(values).map(([fieldId, value]) => ({ frameId: 0, fieldId, value }));
const rows = (all: Record<string, string>) => Object.entries(all).map(([label, value]) => ({ label, value }));
const record = (id: string, position: string, answers: Record<string, string> | null, over: object = {}) =>
  ApplicationRecordSchema.parse({
    id, url: `https://jobs.example.com/${id}`, host: 'jobs.example.com', company: '北辰海洋科技', position, status: 'submitted', statusAt: 1, createdAt: 1, openedAt: 1, updatedAt: 1,
    ...(answers ? { sent: { rows: rows(answers), updatedAt: NOW - DAY } } : {}), ...over,
  }) as Sent;
const about = { position: '后端开发工程师', titles: [] };

beforeEach(() => setLanguage('zh'));
afterEach(cleanup);

describe('batchOf', () => {
  it('is the same company, kept, within two weeks, and not this very application', () => {
    const old = record('old', '测试工程师', null, { sent: { rows: rows({ a: '1' }), updatedAt: NOW - 14 * DAY } });
    const all = [record('me', '后端', { a: '1' }), record('two', '前端', { a: '1' }), record('bare', '算法', null), old, record('else', '前端', { a: '1' }, { company: '青禾银行' })];
    expect(batchOf(all, '北辰海洋科技有限公司', NOW, 'me').map((r) => r.id)).toEqual(['two']);
    expect(batchOf(all, '', NOW)).toEqual([]);
  });
});

describe('compareBatch', () => {
  it('counts what is the same, and lists new questions, empty ones as well, and other answers', () => {
    const fields = [row('a', '期望月薪'), row('b', '到岗时间*'), row('c', '代码仓库'), row('d', '能否出差'), row('e', '为什么想来')];
    const batch = [record('x', '数据分析师', { 期望月薪: '12000', 到岗时间: '2027年3月', 为什么想来: '旧'.repeat(80) }), record('y', '算法工程师', { 期望月薪: '15,000' })];
    const found = compareBatch(fields, holds({ a: '15000', b: '2027-03-01', c: 'https://example.com', d: '', e: '新'.repeat(80) }), batch, about);
    expect(found).toMatchObject({ same: 1, longer: 1, repeated: 0, carried: [] });
    expect(found.fresh.map((r) => [r.label, r.now])).toEqual([['代码仓库', 'https://example.com'], ['能否出差', '']]);
    // The same as on one of them and not on the other is not the same.
    expect(found.differs.map((d) => [d.label, d.now, d.before, d.job])).toEqual([['期望月薪', '15000', '12000', '数据分析师']]);
  });

  it('points at an answer that names the other job, but not at the applicant’s own past', () => {
    const fields = [row('a', '应聘岗位'), row('b', '自我介绍'), row('c', '职位', { fieldKey: 'work.position' as FieldReport['fieldKey'] })];
    const values = holds({ a: '数据分析师', b: '我很想做 数据分析师 这份工作', c: '数据分析师' });
    const batch = [record('x', '数据分析师', { 应聘岗位: '数据分析师' })];
    expect(compareBatch(fields, values, batch, about).carried.map((r) => [r.label, r.job])).toEqual([['应聘岗位', '数据分析师'], ['自我介绍', '数据分析师']]);
    expect(otherJobs(batch, '高级数据分析师', [])).toEqual([]);
    expect(otherJobs(batch, '后端开发工程师', ['数据分析师（实习）'])).toEqual([]);
    // This job's own name is not known: whether a name belongs here cannot be told.
    expect(otherJobs(batch, '', [])).toEqual([]);
    expect(otherJobs([record('x', '产品', { a: '1' })], '后端开发工程师', [])).toEqual([]);
  });

  it('says nothing of a box that did not answer, of two boxes of one name, or of what may never be kept', () => {
    const fields = [row('a', '开始时间'), row('b', '开始时间'), row('c', '电话'), row('d', '登录密码')];
    const found = compareBatch(fields, holds({ a: '2020-09', b: '2024-07', d: '1' }), [record('x', '算法工程师', { 开始时间: '2019-09', 电话: '1' })], about);
    expect(found).toEqual({ same: 0, fresh: [], differs: [], longer: 0, repeated: 2, carried: [] });
  });
});

it('a phone number left out of a copy is not said to be a question nobody else asked', () => {
  const fields = [row('a', '手机号码'), row('b', '家庭住址'), row('c', '期望月薪')];
  const now = holds({ a: '13900000000', b: '示例路 1 号', c: '1' });
  expect(compareBatch(fields, now, [record('x', '算法工程师', { 期望月薪: '1' })], about)).toMatchObject({ same: 1, fresh: [], differs: [] });
  // Kept because the person asked for it: then it is compared like any other.
  expect(compareBatch(fields, now, [record('x', '算法工程师', { 手机号码: '13800000000' })], about).differs.map((d) => d.label)).toEqual(['手机号码']);
  const copy = { rows: rows({ 手机号码: '13900000000', 期望月薪: '1' }), updatedAt: NOW };
  expect(unlikeOthers(copy, [record('x', '算法工程师', { 期望月薪: '2' })]).rows.map((r) => r.label)).toEqual(['期望月薪']);
});

it('unlikeOthers keeps the rows that are not the same on every copy', () => {
  const copy = { rows: [...rows({ 期望月薪: '15000', 学校: '示例大学', 代码仓库: 'x' }), { label: '证书', value: 'a' }, { label: '证书', value: 'b' }], updatedAt: NOW };
  const found = unlikeOthers(copy, [record('x', '数据分析师', { 期望月薪: '12000', 学校: '示例大学', 证书: 'a' })]);
  expect([found.same, found.repeated]).toEqual([1, 2]);
  expect(found.rows).toEqual([
    { label: '期望月薪', value: '15000', others: [{ job: '数据分析师', value: '12000' }] },
    { label: '代码仓库', value: 'x', others: [{ job: '数据分析师', value: null }] },
  ]);
});

describe('on the form', () => {
  const classes = { box: '', note: '', row: '', button: '', list: '', link: '' };
  const start = (records: Sent[], position = '后端开发工程师') => {
    const fill = vi.fn((_: FieldReport, _text: string) => Promise.resolve(true));
    const read = vi.fn((_: unknown, _blank?: boolean) => Promise.resolve(holds({ a: '15000', b: '' })));
    render(<CompareSent fields={[row('a', '期望月薪'), row('b', '能否出差')]} url="https://jobs.example.com/new" company="北辰海洋科技" position={position} records={records} read={read} fill={fill} classes={classes} onSay={() => undefined} />);
    return { fill, read };
  };
  it('shows only what differs, and takes the other answer over and back', async () => {
    const { fill, read } = start([record('x', '数据分析师', { 期望月薪: '12000' })]);
    const card = screen.getByRole('region', { name: '同一批岗位' });
    expect(read).not.toHaveBeenCalled();
    fireEvent.click(within(card).getByRole('button', { name: '只看不同的' }));
    await within(card).findByText('还空着');
    expect(read.mock.calls[0]![1]).toBe(true);
    fireEvent.click(within(card).getByRole('button', { name: '改成那边的 期望月薪' }));
    await within(card).findByText('这张：12000');
    fireEvent.click(within(card).getByRole('button', { name: '改回来 期望月薪' }));
    await waitFor(() => expect(fill.mock.calls.map((x) => x[1])).toEqual(['12000', '15000']));
  });
  it('an application of months ago is compared as before', () => {
    start([record('x', '数据分析师', null, { sent: { rows: rows({ 期望月薪: '12000' }), updatedAt: NOW - 90 * DAY } })]);
    expect(screen.queryByRole('region', { name: '同一批岗位' })).toBeNull();
    expect(screen.getByRole('region', { name: '和上次填的对一对' })).toBeTruthy();
  });
});

it('in a record, the kept copy can be cut down to what the other jobs were not told', () => {
  const copy = { rows: rows({ 期望月薪: '15000', 学校: '示例大学' }), updatedAt: NOW };
  render(<SentCopyView copy={copy} others={[record('x', '数据分析师', { 期望月薪: '12000', 学校: '示例大学' })]} classes={{ input: '', button: '' }} onSay={() => undefined} onForget={() => undefined} />);
  expect(screen.getByText('示例大学')).toBeTruthy();
  fireEvent.click(screen.getByRole('checkbox', { name: '只看和“数据分析师”不一样的' }));
  expect(screen.queryByText('示例大学')).toBeNull();
  expect(screen.getByText('数据分析师：12000')).toBeTruthy();
  cleanup();
  render(<SentCopyView copy={copy} classes={{ input: '', button: '' }} onSay={() => undefined} onForget={() => undefined} />);
  expect(screen.queryByRole('checkbox')).toBeNull();
});
