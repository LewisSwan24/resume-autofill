import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FieldKey, FieldReport } from '../../../src/engine/types';
import { setLanguage } from '../../../src/i18n';
import { createSampleProfile } from '../../../src/schema';
import { answersVsJob, daysAnswer, jobOfForm, monthsAnswer, otherCity, payBeside, yesNo, type JobSaid } from '../../../src/tailor/answersVsJob';
import { ApplicationRecordSchema } from '../../../src/tracker/schema';
import { SendCheck } from '../../../src/ui/SendCheck';

const resume = createSampleProfile().resumes[0]!;
const TODAY = '2026-12-30';
const job = (over: Partial<JobSaid> = {}): JobSaid => ({ text: '', city: '', salary: '', ...over });
type Answer = [key: string | null, label: string, value: string];
const form = (...answers: Answer[]) => {
  const fields = answers.map(([fieldKey, label], i): FieldReport => ({ fieldId: `f${i}`, label, fieldKey: fieldKey as FieldKey | null, section: null, outcome: 'filled', confidence: 1 }));
  return [fields, answers.map(([, , value], i) => ({ frameId: 0, fieldId: `f${i}`, value }))] as const;
};
const check = (said: Partial<JobSaid>, ...answers: Answer[]) => {
  const got = answersVsJob(...form(...answers), job(said), resume, TODAY);
  return { looked: got.looked, clashes: got.clashes.map((c) => [c.kind === 'condition' ? c.condition.kind : c.kind, c.now]) };
};

beforeEach(() => setLanguage('zh'));
afterEach(cleanup);

describe('reading an answer', () => {
  it.each([['4天', '每周可实习天数', 4], ['3-4天', '每周可实习天数', 4], ['5', '每周可实习天数', 5], ['四天', '每周天数', 4], ['5 days', 'Days a week', 5], ['5', '每周出勤', null], ['周一至周五', '每周可实习天数', null], ['4天，考试周3天', '每周可实习天数', null], ['12', '每周可实习天数', null]] as const)('days: %s under %s is %s', (value, label, n) => expect(daysAnswer(value, label)).toBe(n));
  it.each([['3个月', '实习时长', 3], ['3-6个月', '实习时长', 6], ['6个月以上', '实习时长', 6], ['半年', '实习时长', 6], ['6', '可实习时长（月）', 6], ['6', '实习时长', null], ['到明年6月', '实习时长', null], ['8周', '实习时长', null], ['6月', '实习时长', null], ['至少3个月', '实习时长', 3]] as const)('months: %s under %s is %s', (value, label, n) => expect(monthsAnswer(value, label)).toBe(n));
  it.each([['是', true], ['Yes', true], ['否', false], ['不接受', false], ['No, but I can start later', false], ['不确定', null], ['看情况', null], ['Nominally', null], ['No preference', null], ['No.', false], ['无法接受', false], ['能接受', true], ['不需要', false], ['不介意', null]] as const)('%s is %s', (value, want) => expect(yesNo(value)).toBe(want));
});

describe('what goes against the job', () => {
  const INTERN = '任职要求：\n实习期间每周至少到岗4天，连续实习6个月以上\n能接受出差';
  it('names the answers that fall short and only those', () => {
    expect(check({ text: INTERN }, ['questions.internshipDaysPerWeek', '每周可实习天数', '3天'], ['questions.internshipMonths', '可实习时长（月）', '6'], ['questions.canTravel', '能否出差', '否'])).toEqual({
      looked: 3,
      clashes: [['days', '3天'], ['arrangement', '否']],
    });
  });
  it('is silent about a question this page does not ask, whatever the resume says', () => {
    const low = { ...resume, questions: { ...resume.questions, internshipDaysPerWeek: 2, canTravel: false } };
    expect(answersVsJob(...form(['basics.fullName', '姓名', '甲某']), job({ text: INTERN }), low, TODAY)).toEqual({ looked: 0, clashes: [] });
  });
  it('is silent about a wish, an answer that is no plain one, and a question asked twice', () => {
    expect(check({ text: '每周到岗4天以上者优先' }, ['questions.internshipDaysPerWeek', '每周可实习天数', '3天'])).toEqual({ looked: 0, clashes: [] });
    expect(check({ text: INTERN }, ['questions.canTravel', '能否出差', '看情况'])).toEqual({ looked: 0, clashes: [] });
    expect(check({ text: INTERN }, ['questions.internshipDaysPerWeek', '每周可实习天数', '3天'], ['questions.internshipDaysPerWeek', '每周到岗天数', '5天'])).toEqual({ looked: 0, clashes: [] });
  });
  it.each([
    ['负责公司员工出差报销审核', 'questions.canTravel'],
    ['开发出差管理系统', 'questions.canTravel'],
    ['提供加班费、出差补贴', 'questions.overtime'],
    ['提供加班费、出差补贴', 'questions.canTravel'],
    ['负责制定加班管理制度，统计加班时长', 'questions.overtime'],
    ['了解倒班制度', 'questions.shiftWork'],
    ['We pay for overtime', 'questions.overtime'],
    ['双休，不加班', 'questions.overtime'],
  ])('“%s” asks nobody to do it', (text, key) => expect(check({ text }, [key, '能否接受', '否'])).toEqual({ looked: 0, clashes: [] }));
  it.each([
    ['偶尔需要出差，差旅可报销', 'questions.canTravel'],
    ['能接受加班，有加班费', 'questions.overtime'],
    ['需适应三班倒', 'questions.shiftWork'],
    ['Willingness to travel interstate', 'questions.canTravel'],
    ['Overtime may be required', 'questions.overtime'],
  ])('“%s” does ask it', (text, key) => expect(check({ text }, [key, '能否接受', '否']).clashes).toEqual([['arrangement', '否']]));
  it('a question put the other way round is left alone', () => {
    for (const label of ['是否介意加班', '是否拒绝加班', 'Do you object to overtime?']) expect(check({ text: '能接受加班' }, ['questions.overtime', label, '否'])).toEqual({ looked: 0, clashes: [] });
  });
  it('what is said of the team, or of being kept on, is no demand', () => {
    expect(check({ text: '团队成员硕士以上学历占80%' }, ['education.degree', '学历', '本科'])).toEqual({ looked: 0, clashes: [] });
    expect(check({ text: '实习满6个月可申请转正' }, ['questions.internshipMonths', '实习时长', '3个月'])).toEqual({ looked: 0, clashes: [] });
  });
  it('a visa and the right to work', () => {
    const text = 'We are unable to offer visa sponsorship for this role.\nApplicants must have full working rights in Australia.';
    expect(check({ text }, ['workRights.requiresSponsorship', 'Will you require sponsorship?', 'Yes'], ['workRights.hasFullWorkRights', 'Do you have full working rights?', 'No']).clashes.map((c) => c[0])).toEqual(expect.arrayContaining(['sponsorship']));
    expect(check({ text }, ['workRights.requiresSponsorship', 'Will you require sponsorship?', 'No']).clashes).toEqual([]);
  });
  it('a visa asked the other way round', () => {
    expect(check({ text: 'We are unable to offer visa sponsorship for this role.' }, ['workRights.requiresSponsorship', 'Can you work here without sponsorship?', 'Yes'])).toEqual({ looked: 0, clashes: [] });
    expect(check({ text: 'Applicants must have full working rights in Australia.' }, ['workRights.hasFullWorkRights', 'Any restrictions on your work rights?', 'No'])).toEqual({ looked: 0, clashes: [] });
  });
  it('the highest degree on the page is the one that counts', () => {
    const text = '学历要求：硕士及以上学历';
    expect(check({ text }, ['education.degree', '学历', '本科']).clashes).toEqual([['degree', '本科']]);
    expect(check({ text }, ['education.degree', '学历', '本科'], ['education.degree', '学历', '硕士']).clashes).toEqual([]);
    expect(check({ text }, ['education.degree', '学历', '本科'], ['education.degree', '学历', '其他情况'])).toEqual({ looked: 0, clashes: [] });
  });
  it('places', () => {
    expect(otherCity('北京市', '上海')).toBe(true);
    expect(otherCity('北京、上海', '上海市/深圳市')).toBe(false);
    expect(otherCity('上海浦东新区', '上海')).toBe(false);
    expect(otherCity('Sydney CBD', 'Sydney, NSW')).toBe(false);
    expect(otherCity('Shanghai', '上海')).toBe(false);
    expect(otherCity('Melbourne', 'Sydney CBD, NSW, Australia')).toBe(true);
    expect(otherCity('北京市海淀区', '北京/朝阳区')).toBe(false);
    // A province, a district alone, a town not known here, or open to anything: cannot be told.
    for (const [mine, theirs] of [['浙江', '杭州'], ['杭州', '浙江省'], ['北京', '海淀区'], ['义乌', '杭州'], ['上海', '杭州、义乌'], ['Parramatta', 'Sydney'], ['不限', '上海'], ['北京', '全国'], ['', '上海'], ['北京', '']] as const) expect(otherCity(mine, theirs)).toBeNull();
    // A second choice is a choice.
    expect(check({ city: '上海' }, ['jobIntention.cities', '第一志愿城市', '北京'], ['jobIntention.cities', '第二志愿城市', '上海'])).toEqual({ looked: 1, clashes: [] });
  });
  it('pay, only of one kind and one size', () => {
    expect(payBeside('25000', '期望月薪（元）', '12-18K')).toBe('payAbove');
    expect(payBeside('8k', '期望薪资', '12-18K')).toBe('payBelow');
    expect(payBeside('15', '期望月薪（K）', '12-18K·14薪')).toBe('within');
    expect(payBeside('15k-20k', '期望薪资', '12-18K')).toBe('within');
    expect(payBeside('120000', 'Expected salary', '$85,000 - $95,000 p.a.')).toBe('payAbove');
    for (const [mine, label, ad] of [['15', '期望薪资', '12-18K'], ['300000', '期望年薪', '12-18K'], ['面议', '期望薪资', '12-18K'], ['20000', '期望薪资', '面议'], ['USD 90000', 'Expected salary', '$85,000 p.a.']] as const) expect(payBeside(mine, label, ad)).toBeNull();
  });
});

it('a least pay under the range is no quarrel, one above it is', () => {
  expect(check({ salary: '12-18K' }, ['jobIntention.salaryMin', '最低期望月薪', '8000'])).toEqual({ looked: 1, clashes: [] });
  expect(check({ salary: '12-18K' }, ['jobIntention.salaryMin', '最低期望月薪', '20000']).clashes).toEqual([['payAbove', '20000']]);
  expect(check({ salary: '12-18K' }, ['jobIntention.salaryRange', '期望月薪', '8000']).clashes).toEqual([['payBelow', '8000']]);
});

describe('which job the form is for', () => {
  const record = (id: string, over: object = {}) =>
    ApplicationRecordSchema.parse({ id, url: `https://jobs.example.com/${id}`, host: 'jobs.example.com', company: '北辰海洋科技', position: '后端', status: 'wish', statusAt: 1, createdAt: 1, openedAt: 1, updatedAt: 1, job: { text: '本科', city: '', salary: '', savedAt: 1 }, ...over });
  it('its own record, or the only one open there; never one of two', () => {
    expect(jobOfForm([record('a'), record('b', { position: '前端' })], 'https://jobs.example.com/b', '')?.name).toBe('北辰海洋科技 · 前端');
    expect(jobOfForm([record('a')], 'https://apply.example.com/x', '北辰海洋科技')?.name).toBe('北辰海洋科技 · 后端');
    expect(jobOfForm([record('a'), record('b')], 'https://apply.example.com/x', '北辰海洋科技')).toBeNull();
    expect(jobOfForm([record('a', { status: 'submitted' })], 'https://apply.example.com/x', '北辰海洋科技')).toBeNull();
    // The form's own record is for another job.
    expect(jobOfForm([record('a'), record('b', { position: '前端', job: undefined })], 'https://jobs.example.com/b', '')).toBeNull();
  });
});

it('the check before sending lists them with the job’s name, and leads to the box', async () => {
  const [fields, values] = form(['questions.internshipDaysPerWeek', '每周可实习天数', '3天']);
  const shown: string[] = [];
  const classes = { box: '', title: '', note: '', list: '', link: '', button: '', row: '' };
  const view = (withJob: boolean) =>
    render(
      <SendCheck check={async () => []} focus={async () => true} resume={resume} company="" records={[]} classes={classes} onSay={() => undefined} fields={fields} read={async () => values.map((v) => ({ ...v }))} show={(f) => shown.push(f.label)} job={withJob ? { name: '北辰海洋科技 · 后端', job: job({ text: '实习期间每周至少到岗4天' }) } : null} />,
    );
  view(true);
  fireEvent.click(screen.getByRole('button'));
  await screen.findByText('和“北辰海洋科技 · 后端”的岗位要求对不上（1）');
  expect(document.body.textContent).toContain('岗位写：每周到岗 4 天以上；你填的是：3天');
  expect(document.body.textContent).not.toContain('没发现问题');
  fireEvent.click(screen.getByRole('button', { name: '每周可实习天数' }));
  expect(shown).toEqual(['每周可实习天数']);
  cleanup();
  view(false);
  fireEvent.click(screen.getByRole('button'));
  await screen.findByRole('status');
  expect(document.body.textContent).not.toContain('岗位要求');
});
