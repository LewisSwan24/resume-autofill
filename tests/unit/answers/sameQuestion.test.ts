import { describe, expect, it } from 'vitest';
import { fitAnswer, spanOf, yesOrNo } from '../../../src/library/fitAnswer';
import { alike } from '../../../src/library/sameQuestion';

describe('one thing asked in other words', () => {
  it.each([
    ['能否接受倒班', '是否愿意轮班'], ['是否接受出差？', '您能不能适应出差'], ['每周可实习天数', '一周能实习几天'], ['能否接受倒班', 'Are you willing to work rotating shifts?'],
    ['Can you work weekends?', 'Are you available to work on weekends?'], ['Do you smoke?', '是否吸烟'], ['最快到岗时间多久', '最早入职多久时间'].slice(0, 2) as [string, string],
    ['Are you able to lift heavy items?', 'Are you comfortable with heavy lifting?'], ['是否自备电脑', '有没有自带笔记本电脑'], ['How long is your commute?', '通勤多久'],
  ])('%s = %s', (a, b) => expect(alike(a, b)).toBe('close'));

  it('word for word is told apart from other words', () => expect(alike('* 是否接受出差', '是否接受出差？')).toBe('same'));

  it.each([
    // The other way round, another figure, one more condition, another subject.
    ['能否接受倒班', '能否接受夜班'], ['是否接受加班', '是否不接受加班'], ['Can you work weekends?', "Can't you work weekends?"], ['能否出差3个月', '能否出差6个月'],
    ['是否接受出差', '是否接受长期出差'], ['是否接受出差', '可接受的出差比例'], ['是否需要住宿', '是否接受住宿'], ['是否有倒班经验', '是否接受倒班'],
    ['Do you require accommodation?', 'Are you happy with accommodation?'], ['Can you travel?', 'How often can you travel?'], ['每周可实习天数', '每周可实习小时数'],
    ['Can you work weekends?', 'Can you work weekends and public holidays?'], ['是否接受外派', '是否接受搬迁'], ['是否可以', '能否接受'], ['是否会粤语', '是否会普通话'],
    // What is so, and what they would do.
    ['Do you live in Australia?', 'Would you be willing to live in Australia?'], ['是否有纹身', '是否接受纹身'], ['是否有工作许可', '能否有工作许可'],
  ])('%s ≠ %s', (a, b) => expect(alike(a, b)).toBeNull());
});

describe('an answer in the terms of the box', () => {
  const list = (...options: string[]) => ({ takes: 'list' as const, options });
  it.each([
    ['可以', list('是', '否'), '是'], ['不能接受', list('Yes', 'No'), 'No'], ['Yes, I can', list('可以接受', '不能接受', '视情况'), '可以接受'],
    ['4', list('1-2天', '3-4天', '5天及以上'), '3-4天'], ['5天', list('3天', '4天', '5天'), '5天'], ['6个月', list('3个月', '3-5个月', '6个月以上'), '6个月以上'], ['40', { takes: 'line' as const, options: [] }, '40'],
    ['2027-03-09', { takes: 'month' as const, options: [] }, '2027-03'],
  ])('%s → %s', (answer, box, taken) => expect(fitAnswer(answer, box, '问题')).toBe(taken));
  it.each([
    // It says more, there is no one place, only one side is there, other units.
    ['可以，但需提前通知', list('是', '否')], ['可以', list('是，且可长期', '是，仅短期', '否')], ['可以', list('是', '视情况')], ['4', list('3-4天', '4-5天')], ['4小时', list('3-4天', '5天以上')],
    ['三天左右', list('3天', '4天')], ['下周', { takes: 'day' as const, options: [] }], ['a\nb', { takes: 'line' as const, options: [] }],
  ])('%s has no place', (answer, box) => expect(fitAnswer(answer, box, '问题')).toBeNull());
  it('a line in the other language takes a yes or a figure, never a sentence', () => {
    const line = { takes: 'line' as const, options: [] };
    expect(fitAnswer('可以', line, 'Can you travel?')).toBe('Yes');
    expect(fitAnswer('四十分钟左右', line, 'How long is your commute?')).toBeNull();
    expect(fitAnswer('Yes', line, '能否出差')).toBe('是');
  });
  it('reads plain words only', () => {
    expect(['是的', 'Yes.', '不愿意', 'maybe', '无所谓', '有条件接受'].map(yesOrNo)).toEqual(['yes', 'yes', 'no', null, null, null]);
    expect(spanOf('2026年')?.unit ?? null).toBe('year');
    expect(spanOf('第3天')).toBeNull();
  });
});
