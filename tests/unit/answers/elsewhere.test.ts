import { describe, expect, it } from 'vitest';
import { answeredElsewhere, travels } from '../../../src/library/elsewhere';

const given = (site: string, question: string, answer: string, at = 1) => ({ site, question, answer, at });

describe('a question another employer asked in the same words', () => {
  it('shows the last answer first, each once', () => {
    const list = [given('a.example.com', '是否接受出差', '可以', 1), given('b.example.com', '是否接受出差？', '偶尔可以', 5), given('c.example.com 青禾', '是否接受出差', '可以', 3)];
    expect(answeredElsewhere('* 是否接受出差', list, 'd.example.com').map((a) => [a.answer, a.host])).toEqual([['偶尔可以', 'b.example.com'], ['可以', 'c.example.com']]);
  });
  it('stays silent when this employer was answered before, or the words differ', () => {
    const list = [given('a.example.com', 'Can you work shifts?', 'Yes'), given('b.example.com', 'Can you work shifts?', 'No', 2)];
    expect(answeredElsewhere('Can you work shifts?', list, 'a.example.com')).toEqual([]);
    expect(answeredElsewhere('Can you work night shifts?', list, 'c.example.com')).toEqual([]);
    expect(answeredElsewhere('Can you work shifts?', undefined, 'c.example.com')).toEqual([]);
    expect(answeredElsewhere('Can you work shifts?', list, null)).toHaveLength(2);
  });
});

it.each(['是否接受出差', '是否接受倒班', '每周可实习天数', '实习时长', 'Can you work shifts?', 'Are you willing to travel?', 'How did you hear about this opening?'])('goes along: %s', (q) => expect(travels(q)).toBe(true));
it.each(['是否有亲属在我司任职', '为什么选择申请', '意向门店', '最想加入的小组', '意向工作城市', 'Preferred office location', '是否服从调剂', '内推码', '推荐人工号', '面试城市', '身份证号码', '请说明', 'Have you worked for us before?', 'Which team interests you?', 'Why do you want this job?', 'Who referred you?', 'Bank account number', 'If yes, which one'])('never goes along: %s', (q) => expect(travels(q)).toBe(false));
