import { describe, expect, it } from 'vitest';
import { answeredBefore, earlierAnswers, firstChoice, travels } from '../../../src/library/elsewhere';

const given = (site: string, question: string, answer: string, at = 1) => ({ site, question, answer, at });
const line = { takes: 'line' as const, options: [] };
const list = (...options: string[]) => ({ takes: 'list' as const, options });

describe('a question answered before, on another employer’s form or in the book', () => {
  it('shows the last answer first, each once', () => {
    const siteAnswers = [given('a.example.com', '是否接受出差', '可以', 1), given('b.example.com', '是否接受出差？', '偶尔可以', 5), given('c.example.com 青禾', '是否接受出差', '可以', 3)];
    expect(earlierAnswers('* 是否接受出差', line, { siteAnswers }, 'd.example.com').map((a) => [a.answer, a.host])).toEqual([['偶尔可以', 'b.example.com'], ['可以', 'c.example.com']]);
  });
  it('stays silent when this employer was answered before, or the question is another one', () => {
    const siteAnswers = [given('a.example.com', 'Can you work shifts?', 'Yes'), given('b.example.com', 'Can you work shifts?', 'No', 2)];
    expect(earlierAnswers('Can you work shifts?', line, { siteAnswers }, 'a.example.com')).toEqual([]);
    expect(earlierAnswers('Can you work night shifts?', line, { siteAnswers }, 'c.example.com')).toEqual([]);
    expect(earlierAnswers('Can you work shifts?', line, null, 'c.example.com')).toEqual([]);
    expect(earlierAnswers('Can you work shifts?', line, { siteAnswers }, null)).toHaveLength(2);
  });
  it('turns the answer into this box’s own option, and says how it was asked then', () => {
    const commonAnswers = [{ id: '1', question: '能否接受倒班', answer: '可以', also: [], at: 1 }];
    expect(earlierAnswers('是否愿意轮班', list('是', '否'), { commonAnswers }, null)).toEqual([{ answer: '是', said: '可以', how: 'close', asked: '能否接受倒班', host: null, at: 1 }]);
    expect(earlierAnswers('是否愿意轮班', list('长期', '短期'), { commonAnswers }, null)).toEqual([]);
    expect(answeredBefore('是否愿意轮班', { commonAnswers }, null)).toBe(true);
    expect(answeredBefore('是否接受夜班', { commonAnswers }, null)).toBe(false);
  });
  it('starts from none when two different things were said to the same words', () => {
    const siteAnswers = [given('a.example.com', '是否接受出差', '可以'), given('b.example.com', '是否接受出差', '不可以')];
    expect(firstChoice(earlierAnswers('是否接受出差', line, { siteAnswers }, null))).toBeNull();
    const commonAnswers = [{ id: '1', question: '能否出差', answer: '不可以', also: [], at: 9 }];
    expect(firstChoice(earlierAnswers('是否接受出差', line, { siteAnswers: siteAnswers.slice(0, 1), commonAnswers }, null))?.answer).toBe('可以');
  });
});

it.each(['是否接受出差', '是否接受倒班', '每周可实习天数', '实习时长', 'Can you work shifts?', 'Are you willing to travel?', 'How did you hear about this opening?'])('goes along: %s', (q) => expect(travels(q)).toBe(true));
it.each(['是否有亲属在我司任职', '为什么选择申请', '意向门店', '最想加入的小组', '意向工作城市', 'Preferred office location', '是否服从调剂', '内推码', '推荐人工号', '面试城市', '身份证号码', '请说明', 'Have you worked for us before?', 'Which team interests you?', 'Why do you want this job?', 'Who referred you?', 'Bank account number', 'If yes, which one'])('never goes along: %s', (q) => expect(travels(q)).toBe(false));
