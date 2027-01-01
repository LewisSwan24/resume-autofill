// One search over everything kept: what an employer was told is found by its question or by its answer.
import { expect, it } from 'vitest';
import { findEverywhere } from '../../../src/editor/find';
import { ApplicationRecordSchema } from '../../../src/tracker/schema';

const record = (id: string, company: string, rows?: { label: string; value: string }[]) =>
  ApplicationRecordSchema.parse({ id, url: `https://jobs.example.com/${id}`, host: 'jobs.example.com', company, position: '后端', status: 'submitted', statusAt: 1, createdAt: 1, openedAt: 1, updatedAt: 1, ...(rows ? { sent: { rows, updatedAt: 1 } } : {}) });

it('what was filled in for a company is found again, and shown with its question', () => {
  const records = [record('a', '北辰海洋科技', [{ label: '期望月薪', value: '15000' }]), record('b', '青禾银行', [{ label: '期望月薪', value: '12000' }]), record('c', '云帆物流')];
  const found = (query: string) => findEverywhere(query, [], [], records).hits.map((h) => [h.id, h.text]);
  expect(found('期望月薪')).toEqual([['a', '期望月薪：15000'], ['b', '期望月薪：12000']]);
  expect(found('北辰 月薪')).toEqual([['a', '期望月薪：15000']]);
  expect(found('12000')).toEqual([['b', '期望月薪：12000']]);
  expect(found('到岗')).toEqual([]);
});
