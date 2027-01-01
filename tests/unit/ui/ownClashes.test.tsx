import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dateOf, ownClashes } from '../../../src/answers/ownClashes';
import type { FieldKey, FieldReport } from '../../../src/engine/types';
import { setLanguage } from '../../../src/i18n';
import { SendCheck } from '../../../src/ui/SendCheck';

type Answer = [key: string, label: string, value: string, entry?: number];
const form = (...answers: Answer[]) =>
  [
    answers.map(([fieldKey, label, , entry], i): FieldReport => ({ fieldId: `f${i}`, label, fieldKey: fieldKey as FieldKey, section: null, outcome: 'filled', confidence: 1, ...(entry === undefined ? {} : { entry }) })),
    answers.map(([, , value], i) => ({ frameId: 0, fieldId: `f${i}`, value })),
  ] as const;
const found = (...answers: Answer[]) => ownClashes(...form(...answers), '2026-12-30').map((c) => [c.kind, c.label, c.now]);

beforeEach(() => setLanguage('zh'));
afterEach(cleanup);

it.each([['2023-09', [2023, 9]], ['2023.09.01', [2023, 9, 1]], ['2023年9月', [2023, 9]], ['2023年9月1日', [2023, 9, 1]], ['2023', [2023]], ['09/2023', [2023, 9]], ['25/12/2023', [2023, 12, 25]], ['12/25/2023', [2023, 12, 25]], ['2023-09-01T00:00:00.000Z', [2023, 9, 1]], ['03/04/2023', null], ['9月', null], ['至今', null], ['2023-13', null], ['20230901', null]])('%s', (text, date) => expect(dateOf(text)).toEqual(date));

describe('answers on one form that cannot both be true', () => {
  it.each<[string, Answer[], string[]]>([
    ['an end before its start', [['education.startDate', '入学时间', '2023-09', 0], ['education.endDate', '毕业时间', '2022-06', 0]], ['order', '毕业时间', '2022-06']],
    ['gone, and still there', [['work.endDate', '离职时间', '2025-06', 1], ['work.current', '目前在职', 'true', 1]], ['stillThere', '离职时间', '2025-06']],
    ['a first day that has passed', [['jobIntention.availableFrom', '到岗时间', '2026-07-01']], ['pastStart', '到岗时间', '2026-07-01']],
    ['the least above the most', [['jobIntention.salaryMin', '最低薪资', '20000'], ['jobIntention.salaryMax', '最高薪资', '15,000']], ['pay', '最低薪资', '20000']],
    ['an age that is not that of the birthday', [['basics.age', '年龄', '32'], ['basics.birthDate', '出生日期', '2003-05-01']], ['age', '年龄', '32']],
    ['fresh from school after years of work', [['questions.isFreshGraduate', '是否应届', '是'], ['questions.yearsExperience', '工作年限', '5年']], ['fresh', '工作年限', '5年']],
    ['typed twice, not the same', [['contact.email', '邮箱', 'a@example.com'], ['contact.email', '确认邮箱', 'b@example.com']], ['twice', '确认邮箱', 'b@example.com']],
  ])('%s', (_name, answers, clash) => expect(found(...answers)).toEqual([clash]));

  it.each<[string, Answer[]]>([
    ['the dates of two entries', [['education.startDate', '入学时间', '2023-09', 0], ['education.endDate', '毕业时间', '2022-06', 1]]],
    ['the same month', [['work.startDate', '开始', '2024-06', 0], ['work.endDate', '结束', '2024-06-30', 0]]],
    ['only a year on one side', [['work.startDate', '开始', '2024-06', 0], ['work.endDate', '结束', '2024', 0]]],
    ['until now', [['work.startDate', '开始', '2024-06', 0], ['work.endDate', '结束', '至今', 0], ['work.current', '在职', 'true', 0]]],
    ['a day of graduation ahead', [['education.endDate', '毕业时间', '2027-06', 0], ['education.current', '在读', 'true', 0]]],
    ['year and month in boxes of their own', [['work.startDate', '开始年', '2024', 0], ['work.startDate', '开始月', '9', 0], ['work.endDate', '结束年', '2023', 0], ['work.endDate', '结束月', '1', 0]]],
    ['a date that can be read two ways', [['work.startDate', 'Start', '05/04/2024', 0], ['work.endDate', 'End', '04/05/2024', 0]]],
    ['today, this month, or in words', [['jobIntention.availableFrom', '到岗时间', '2026-12-30']]],
    ['this month', [['jobIntention.availableFrom', '到岗时间', '2026-12']]],
    ['at once', [['jobIntention.availableFrom', '到岗时间', '随时']]],
    ['the most left at nought', [['jobIntention.salaryMin', '最低薪资', '15000'], ['jobIntention.salaryMax', '最高薪资', '0']]],
    ['figures in other units', [['jobIntention.salaryMin', '最低薪资', '15000'], ['jobIntention.salaryMax', '最高薪资', '20k']]],
    ['an age before this year’s birthday, or counted the old way', [['basics.age', '年龄', '24'], ['basics.birthDate', '出生日期', '2003-05-01']]],
    ['internships before the first job', [['questions.isFreshGraduate', '是否应届', '是'], ['questions.yearsExperience', '工作年限', '1']]],
    ['no longer fresh', [['questions.isFreshGraduate', '是否应届', '否'], ['questions.yearsExperience', '工作年限', '5']]],
    ['a phone number written in two ways', [['contact.phone', '手机', '139 1111 4444'], ['contact.phone', '确认手机', '13911114444']]],
    ['two e-mail boxes, neither to confirm the other', [['contact.email', '邮箱', 'a@example.com'], ['contact.email', '学校邮箱', 'b@example.com']]],
  ])('nothing about %s', (_name, answers) => expect(found(...answers)).toEqual([]));
});

it('is said in the check before sending, without a job kept, and leads to the box', async () => {
  const [fields, values] = form(['education.startDate', '入学时间', '2023-09', 0], ['education.endDate', '毕业时间', '2022-06', 0]);
  const show = vi.fn();
  render(<SendCheck check={async () => []} focus={async () => true} resume={null} fields={fields} read={async () => [...values]} show={show} company="" records={[]} classes={{ box: '', title: '', note: '', list: '', link: '', button: '', row: '' }} onSay={() => undefined} />);
  fireEvent.click(screen.getByRole('button'));
  expect(await screen.findByText('这张表自己前后对不上：1 处')).toBeTruthy();
  expect(screen.getByText('填的是 2022-06，比「入学时间」的 2023-09 还早')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '毕业时间' }));
  expect(show).toHaveBeenCalledWith(fields[1]);
});
