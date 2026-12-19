// A draft written by a local model is checked against the resume: every number, year and name in it should be found
// there, or in the question. The people, schools and companies here are made up.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkDraftGrounding, generateReviewDraft, withoutUnsupported } from '../../../src/ai';
import { ResumeSchema } from '../../../src/schema';

afterEach(() => {
  vi.unstubAllGlobals();
});

const en = () =>
  ResumeSchema.parse({
    id: 'r-en',
    title: 'Design',
    locale: 'en-AU',
    work: [
      {
        company: 'Morning Studio',
        position: 'Design Intern',
        startDate: '2025-07',
        endDate: '2025-09',
        description: 'Ran usability tests with 12 visitors and cut the sign-up steps from 6 to 3. Cut load time by 42%.',
      },
    ],
    projects: [{ name: 'River Map', role: 'Designer', startDate: '2024-03', endDate: '2024-06', description: 'A walking map built in React for visitors to the river.' }],
    skills: [{ name: 'Figma' }],
  });

const zh = () =>
  ResumeSchema.parse({
    id: 'r-zh',
    title: '设计',
    locale: 'zh-CN',
    work: [{ company: '晨光设计工作室', position: '实习设计师', startDate: '2025-07', endDate: '2025-09', description: '组织 12 位访客参加可用性测试，把注册步骤从 6 步减到 3 步。' }],
  });

const claims = (draft: string, resume = en(), allowed: string[] = []) =>
  checkDraftGrounding(draft, resume, allowed).unsupported.map((c) => c.text);

describe('checkDraftGrounding', () => {
  it('passes a draft whose numbers, years and names all come from the resume', () => {
    const report = checkDraftGrounding('At Morning Studio I ran usability tests with 12 visitors in 2025. I cut the sign-up steps from 6 to 3.', en());
    expect(report.unsupported).toEqual([]);
    expect(report.ok).toBe(true);
  });

  it('flags a number and a year the resume does not hold', () => {
    const report = checkDraftGrounding('I ran tests with 40 visitors in 2023.', en());
    expect(report.unsupported).toEqual([
      { text: '40', kind: 'number' },
      { text: '2023', kind: 'year' },
    ]);
    expect(report.ok).toBe(false);
  });

  it('flags an employer or a tool the resume does not name, but not the word that starts a sentence', () => {
    expect(claims('During my time at Google I built River Map in Vue.')).toEqual(['Google', 'Vue']);
  });

  it('takes what the question says as known', () => {
    const question = 'In under 200 words, why do you want to join Harbour Labs?';
    expect(claims('I want to join Harbour Labs because River Map taught me to design for visitors, in 200 words or fewer.', en(), [question])).toEqual([]);
  });

  it('keeps a list number and a percentage the resume holds', () => {
    expect(claims('1. Cut load time by 42%.\n2. Ran usability tests with 12 visitors.')).toEqual([]);
  });

  it('flags a Chinese organisation the resume does not name, and keeps one it does', () => {
    expect(claims('我在晨光设计工作室组织了 12 位访客的可用性测试，后来加入星河科技有限公司。', zh())).toEqual(['星河科技有限公司']);
  });

  it('flags a Chinese number the resume does not hold', () => {
    expect(claims('我组织了 30 位访客参加测试。', zh())).toEqual(['30']);
  });

  it('names the resume entry each sentence comes from, and none for a sentence the resume does not support', () => {
    const report = checkDraftGrounding('I ran usability tests with 12 visitors. I enjoy long walks on weekends.', en());
    expect(report.sentences.map((s) => s.source)).toEqual(['Morning Studio', undefined]);
    expect(report.sources).toEqual(['Morning Studio']);
  });

  it('marks where each claim stands in the draft', () => {
    const draft = 'I led a team of 9 at Google.';
    const [sentence] = checkDraftGrounding(draft, en()).sentences;
    expect(sentence!.claims.map((c) => draft.slice(c.start, c.end))).toEqual(['9', 'Google']);
  });
});

describe('withoutUnsupported', () => {
  it('drops only the sentences holding a claim the resume does not support', () => {
    const report = checkDraftGrounding('I ran usability tests with 12 visitors. I led a team of 9. I built River Map.', en());
    expect(withoutUnsupported(report)).toBe('I ran usability tests with 12 visitors. I built River Map.');
  });

  it('keeps the lines of a list apart', () => {
    const report = checkDraftGrounding('1. Ran usability tests with 12 visitors.\n2. Led a team of 9.\n3. Built River Map.', en());
    expect(withoutUnsupported(report)).toBe('1. Ran usability tests with 12 visitors.\n3. Built River Map.');
  });
});

describe('generateReviewDraft', () => {
  it('returns the check of a model draft with it', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ response: 'I led a team of 9 at Google.' }), { status: 200 })));
    const outcome = await generateReviewDraft({
      questionLabel: 'Tell us about a team you led',
      resume: en(),
      settings: { aiLayerMode: 'ollama', ollamaEnabled: true },
    });
    expect(outcome?.source).toBe('ollama');
    expect(outcome?.grounding?.unsupported.map((c) => c.text)).toEqual(['9', 'Google']);
  });
});
