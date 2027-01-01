// A job passed on as text. Made-up companies only.
import { expect, it } from 'vitest';
import { readJobPost } from '../../../src/answers/jobPost';

const read = (text: string) => {
  const job = readJobPost(text, '2026-12-28');
  return job && [job.company, job.position, job.deadline?.date, job.url];
};

it('reads a job told on one line, with its closing date and link', () => {
  expect(read('示例科技有限公司 招聘 新媒体运营 截止日期：2027年1月20日 网申链接 https://jobs.example.com/apply/123')).toEqual(['示例科技有限公司', '新媒体运营', '2027-01-20', 'https://jobs.example.com/apply/123']);
});

it('reads one told on lines of their own', () => {
  expect(read('公司：示例银行\n岗位：客户经理\n截止：2027年1月20日\nhttps://jobs.example.com/1')).toEqual(['示例银行', '客户经理', '2027-01-20', 'https://jobs.example.com/1']);
});
