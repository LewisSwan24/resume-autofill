// Questions with a name in them, and lists read by what they mean: answered from the resume when it says so, and left alone
// when it does not. A blank is fine here; a wrong answer never is.
import { describe, expect, it } from 'vitest';
import { planFill } from '../../../src/engine/plan';
import { scanDocument } from '../../../src/engine/scan';
import { ResumeSchema, type Resume } from '../../../src/schema';

const base = (over: Record<string, unknown>): Resume => ResumeSchema.parse({ id: 'r', title: 'r', locale: 'en-AU', ...over });

const en = base({
  basics: { familyName: 'Harper', givenName: 'Mia', birthDate: '2003-05' },
  contact: { phoneCountryCode: '+61', phone: '0412345678', address: { country: 'Australia', city: 'Perth' } },
  education: [{ id: 'e', school: 'Example University', degree: 'bachelor', major: 'Computer Science', startDate: '2022-02', endDate: '2025-11' }],
  skills: [{ id: 's1', name: 'Python', years: 4 }, { id: 's2', name: 'Figma' }],
  languages: [{ id: 'l1', language: 'English', proficiency: 'native' }, { id: 'l2', language: 'French', proficiency: 'basic' }],
});
const zh = base({
  locale: 'zh-CN',
  basics: { familyName: '林', givenName: '知远', politicalStatus: 'league_member' },
  contact: { phoneCountryCode: '+86', phone: '13800138000' },
  education: [{ id: 'e', school: '示例大学', country: '中国', degree: 'bachelor', major: '统计学', startDate: '2020-09', endDate: '2024-06' }],
  languages: [{ id: 'l', language: '英语', tests: [{ test: 'cet4', score: '560', date: '' }] }],
});

/** What a list with these options would be set to; null when it is left alone. */
function pick(resume: Resume, question: string, options: string[]): string | null {
  document.body.innerHTML = `<form><label for="q">${question}</label><select id="q"><option></option>${options.map((o) => `<option>${o}</option>`).join('')}</select></form>`;
  const { contexts, classifications } = scanDocument(document);
  const intent = planFill(contexts, classifications, resume, {}, { now: new Date('2026-12-25T00:00:00Z') }).steps[0]?.intent;
  if (intent?.kind !== 'choice') return null;
  const m = intent.match(options.map((label) => ({ label })));
  return m.status === 'matched' ? options[m.index]! : null;
}
const YES_NO = ['Yes', 'No'];
const SHI_FOU = ['是', '否'];

describe('a question that names something', () => {
  it.each([
    ['Do you have experience with Python?', 'Yes'],
    ['Do you have a bachelor\'s degree?', 'Yes'],
    ['Are you fluent in English?', 'Yes'],
  ])('%s is %s when the resume says so', (question, expected) => {
    expect(pick(en, question, YES_NO)).toBe(expected);
  });

  it.each([
    // Not on the resume is not the same as no, and basic French is not fluent.
    ['Do you have experience with Kubernetes?', 'Yes'],
    ['Do you have experience with JavaScript and Python?', 'Yes'],
    ['Do you have a PhD?', 'Yes'],
    ['Are you fluent in French?', 'Yes'],
    ['Are you fluent in German?', 'Yes'],
    ['Do you have a bachelor\'s degree in nursing?', 'Yes'],
    ['Do you have 10 years of experience with Python?', 'Yes'],
  ])('%s is never %s', (question, wrong) => {
    expect(pick(en, question, YES_NO)).not.toBe(wrong);
  });

  it.each([['是否通过英语四级', '是']])('%s：%s', (question, expected) => {
    expect(pick(zh, question, SHI_FOU)).toBe(expected);
  });

  it.each(['是否为中共党员', '是否通过英语六级', '是否具有硕士学位'])('%s 不会答「是」', (question) => {
    expect(pick(zh, question, SHI_FOU)).not.toBe('是');
  });
});

describe('a list read by what it means', () => {
  it.each([
    [['四年', '五年'], '四年'],
    [['3年制', '4年制'], '4年制'],
    [['3年以下', '4年以上'], null],
    [['约4年', '5年'], null],
  ])('学制 among %j is %s', (options, expected) => {
    expect(pick(zh, '学制', options)).toBe(expected);
  });

  it.each([
    [['Home', 'Mobile'], 'Mobile'],
    [['Work mobile', 'Home phone'], null],
    [['Family member\'s mobile', 'Landline'], null],
  ])('Phone type among %j is %s', (options, expected) => {
    expect(pick(en, 'Phone type', options)).toBe(expected);
  });
});
