import { describe, expect, it } from 'vitest';
import { guessCompany } from '../../../src/tracker/guessCompany';
import { addSent } from '../../../src/tracker/sent';

describe('the company in a page title', () => {
  it.each([
    ['Apply - Example Software', 'Example Software'],
    ['个人中心 - 北辰数据', '北辰数据'],
    ['我的简历 - 北辰数据', '北辰数据'],
    ['Step 2 of 5 - Example Software', 'Example Software'],
    ['后端开发工程师 - 北辰数据', '北辰数据'],
  ])('%s', (title, company) => expect(guessCompany(title, 'https://127.0.0.1/x')).toBe(company));
  it('a page that only says what it is for names nobody', () => expect(guessCompany('登录', 'https://127.0.0.1/x')).toBe(''));
});

describe('a copy of the answers', () => {
  const step1 = [{ label: 'Company', value: 'A' }, { label: 'Description', value: 'Built a shop' }];
  const step2 = [{ label: 'Project', value: 'P' }, { label: 'Role', value: 'Lead' }, { label: 'Description', value: 'Led four people' }];
  it('keeps an earlier step whose question has the same name', () => {
    const copy = addSent(addSent(undefined, step1, 1), step2, 2);
    expect(copy.rows.filter((r) => r.label === 'Description').map((r) => r.value)).toEqual(['Built a shop', 'Led four people']);
  });
  it('takes the newer answers of the same page', () => {
    const copy = addSent(addSent(undefined, step1, 1), [step1[0]!, { label: 'Description', value: 'Built two shops' }], 2);
    expect(copy.rows).toEqual([{ label: 'Company', value: 'A' }, { label: 'Description', value: 'Built two shops' }]);
  });
});
