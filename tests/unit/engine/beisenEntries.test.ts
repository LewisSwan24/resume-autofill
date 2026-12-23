// What one education and one project entry of a Beisen form is given, from a resume that holds everything it asks.
// The form and the resume are made up.
import { afterEach, describe, expect, it } from 'vitest';
import { buildResumeSubset } from '../../../src/background/subset';
import { planFill } from '../../../src/engine/plan';
import { scanDocument } from '../../../src/engine/scan';
import type { FillIntent } from '../../../src/drivers/types';
import { ResumeSchema, createSampleProfile, type Resume } from '../../../src/schema';
import { DATE, beisenSelect } from '../../shared/beisenForm';

const zh = createSampleProfile().resumes.find((r) => r.id === 'sample-zh')!;
const DESCRIPTION = '用三周做了一个示例工具。\n负责前端和数据整理。\n上线后有 200 人使用，整理时间缩短了 40%。';
const resumeWith = (over: Record<string, unknown> = {}): Resume =>
  ResumeSchema.parse({
    ...zh,
    education: [{ school: '示例大学', degree: 'bachelor', educationType: 'full_time', department: '示例学院', major: '示例工程', startDate: '2019-09', endDate: '2023-06', gpa: '3.7', gpaScale: '4.0', ranking: '5/120' }],
    projects: [{ name: '示例项目', role: '负责人', startDate: '2021-03', endDate: '2021-06', description: DESCRIPTION }],
    ...over,
  });

const INPUT = '<div class="phoenix-input"><input class="phoenix-input__input" type="text" placeholder="请输入"></div>';
const AREA = '<div class="phoenix-textarea"><textarea class="phoenix-textarea__textarea" placeholder="请输入"></textarea></div>';
const item = ([label, control]: readonly [string, string]) =>
  `<div class="form-item form-item--phoenix"><div class="form-item__title"><label class="form-item__text">${label}</label></div><div class="form-item__control">${control}</div></div>`;

afterEach(() => document.body.replaceChildren());

function ask(section: string, items: readonly (readonly [string, string])[], resume = resumeWith()) {
  document.body.innerHTML = `<div class="sc-form-root"><div class="sc-sect"><div class="sc-title">个人信息</div><div class="sc-body">${item(['姓名', INPUT])}</div></div>
    <div class="sc-sect"><div class="sc-title">${section}</div><div class="sc-body"><div class="sc-entry">${items.map(item).join('')}</div></div></div></div>`;
  const { contexts, classifications } = scanDocument(document);
  const { steps, reports } = planFill(contexts, classifications, resume, {});
  return {
    step: (label: string) => steps.find((s) => s.label === label),
    report: (label: string) => reports.find((r) => r.label === label),
  };
}
const words = (intent: FillIntent | undefined) => (intent?.kind === 'text' ? intent.text : intent?.kind === 'choice' ? intent.query : undefined);
const picked = (intent: FillIntent | undefined, ...labels: string[]) => {
  if (intent?.kind !== 'choice') return undefined;
  const m = intent.match(labels.map((label) => ({ label })));
  return m.status === 'matched' ? labels[m.index] : m.status;
};

describe('an education entry', () => {
  it.each(['成绩（GPA）', '成绩(GPA)', 'GPA（成绩）', '绩点（GPA）', '平均成绩/GPA'])('%s is the grade', (label) => {
    expect(words(ask('教育经历', [['学校名称', INPUT], [label, INPUT]]).step(label)?.intent)).toBe('3.7');
  });

  it('a rank goes under 专业排名, not under the 班级排名 asked before it', () => {
    const { step, report } = ask('教育经历', [['学校名称', INPUT], ['成绩（GPA）', INPUT], ['班级排名', beisenSelect()], ['专业排名', beisenSelect()]], resumeWith({ education: [{ school: '示例大学', gpa: '3.7', ranking: '前10%' }] }));
    expect(words(step('专业排名')?.intent)).toBe('前10%');
    expect(step('班级排名')).toBeUndefined();
    expect(report('班级排名')).toMatchObject({ outcome: 'unmatched' });
  });

  it('学位 is searched for by the name of the degree, 学历 by the level', () => {
    const { step } = ask('教育经历', [['学校名称', INPUT], ['学历', beisenSelect()], ['学位', beisenSelect()]]);
    expect(words(step('学历')?.intent)).toBe('本科');
    expect(words(step('学位')?.intent)).toBe('学士');
    expect(picked(step('学位')?.intent, '博士', '硕士', '学士')).toBe('学士');
  });

  it('below a bachelor’s there is no degree to name, so 学位 is asked for by the level', () => {
    const { step } = ask('教育经历', [['学校名称', INPUT], ['学位', beisenSelect()]], resumeWith({ education: [{ school: '示例学院', degree: 'associate' }] }));
    expect(words(step('学位')?.intent)).toBe('大专');
  });

  // 学习形式 on such a form asks where the schooling was as much as how.
  const MODES = ['全国普通高等院校全日制', '统招专升本', '海外留学生', '全国普通高等院校非全日制', '非统招专升本', '成人高等教育', '网络教育', '自学考试'];
  const mode = (educationType: string, country: string, ...labels: string[]) =>
    picked(ask('教育经历', [['学校名称', INPUT], ['学习形式', beisenSelect()]], resumeWith({ education: [{ school: '示例大学', educationType, country }] })).step('学习形式')?.intent, ...labels);

  it('学习形式 follows the country of the school', () => {
    expect(mode('full_time', '英国', ...MODES)).toBe('海外留学生');
    expect(mode('full_time', 'France', ...MODES)).toBe('海外留学生');
    expect(mode('full_time', '中国', ...MODES)).toBe('全国普通高等院校全日制');
    expect(mode('part_time', '中国', ...MODES)).toBe('全国普通高等院校非全日制');
  });

  it('a page that asks for one study mode is sent the country with it, and nothing else of where the school is', () => {
    const needs = { fieldKeys: ['education.educationType'], repeatSections: [], attachmentKeys: [] };
    const sent = buildResumeSubset(resumeWith({ education: [{ school: '示例大学', city: '示例市', educationType: 'full_time', country: '英国' }] }), needs).education[0]!;
    expect(sent).toMatchObject({ educationType: 'full_time', country: '英国', city: '' });
  });

  it('a degree from abroad is never put under the mainland’s own system', () => {
    expect(mode('full_time', '英国', '统招全日制', '非全日制')).toBe('none');
    expect(mode('full_time', '英国', '全国普通高等院校全日制', '全国普通高等院校非全日制')).toBe('none');
    expect(mode('full_time', '英国', '全日制', '非全日制')).toBe('全日制');
  });

  it('with no country, or a school in Hong Kong, a list that asks where is left to the applicant', () => {
    for (const country of ['', '中国香港']) {
      expect(mode('full_time', country, ...MODES)).toBe('ambiguous');
      expect(mode('full_time', country, '统招全日制', '非全日制', '海外留学')).toBe('ambiguous');
      expect(mode('full_time', country, '全日制', '非全日制')).toBe('全日制');
    }
    expect(mode('full_time', '', '统招全日制', '非全日制')).toBe('统招全日制');
  });

  it('what the list offered before a search narrowed it still counts', () => {
    const intent = ask('教育经历', [['学校名称', INPUT], ['学习形式', beisenSelect()]], resumeWith({ education: [{ school: '示例大学', educationType: 'full_time' }] })).step('学习形式')?.intent;
    expect(picked(intent, '统招全日制', '海外留学')).toBe('ambiguous');
    expect(picked(intent, '统招全日制')).toBe('ambiguous');
  });

  const BANDS = ['前5%', '前10%', '前20%', '前30%', '前50%', '其他'];
  const rank = (ranking: string, ...labels: string[]) =>
    picked(ask('教育经历', [['学校名称', INPUT], ['专业排名', beisenSelect()]], resumeWith({ education: [{ school: '示例大学', ranking }] })).step('专业排名')?.intent, ...labels);

  it.each([['5/120', '前5%'], ['6 / 120', '前5%'], ['7/120', '前10%'], ['第 30 名/共 120 人', '前30%'], ['前8%', '前10%'], ['Top 10%', '前10%'], ['前10%', '前10%'], ['60/120', '前50%']])(
    'a rank of %s is in the band %s', (ranking, band) => {
      expect(rank(ranking, ...BANDS)).toBe(band);
      expect(rank(ranking, ...[...BANDS].reverse())).toBe(band);
    },
  );

  it('a rank no band holds, or that does not say of how many, is left to the applicant', () => {
    for (const ranking of ['90/120', '第3名', '3', '130/120', '0/120', '优秀']) expect(rank(ranking, ...BANDS), ranking).toBe('none');
    expect(rank('20%', '前5%', '前10%')).toBe('none');
    expect(rank('5%', '前15%', '前25%')).toBe('前15%');
  });

  it('a band between two shares takes a rank out of a total, not one that is itself a band', () => {
    const between = ['5%以内', '5%-10%', '10%~30%', '30%以上'];
    expect(rank('10/120', ...between)).toBe('5%-10%');
    expect(rank('6/120', ...between)).toBe('5%以内');
    expect(rank('前8%', ...between)).toBe('none');
  });
});

describe('a project entry', () => {
  it('drafts 项目成果 from what the description says came of it, beside a box for the description', () => {
    const { step, report } = ask('项目经历', [['项目名称', INPUT], ['项目描述', AREA], ['项目中职责', AREA], ['项目成果', AREA]]);
    expect(words(step('项目描述')?.intent)).toBe(DESCRIPTION);
    expect(report('项目成果')).toMatchObject({
      fieldKey: 'projects.outcomes', outcome: 'needs_review', note: 'draft', value: '上线后有 200 人使用，整理时间缩短了 40%。', source: 'projects[0].description',
    });
  });

  it('says the resume has none when the description tells of no result', () => {
    const plain = resumeWith({ projects: [{ name: '示例项目', description: '做了一个示例工具。' }] });
    expect(ask('项目经历', [['项目名称', INPUT], ['项目描述', AREA], ['项目成果', AREA]], plain).report('项目成果')).toMatchObject({ fieldKey: 'projects.outcomes', outcome: 'no_data' });
  });

  it('takes the dates and the description where no box asks for the name', () => {
    const { step, report } = ask('项目经历', [['开始时间', DATE], ['结束时间', DATE], ['项目描述', AREA], ['项目中职责', AREA], ['项目成果', AREA]]);
    expect(step('开始时间')?.fieldKey).toBe('projects.startDate');
    expect(step('结束时间')?.fieldKey).toBe('projects.endDate');
    expect(words(step('项目描述')?.intent)).toBe(DESCRIPTION);
    expect(report('项目中职责')).toMatchObject({ note: 'draft' });
    expect(report('项目成果')).toMatchObject({ note: 'draft' });
  });

  it('fills 项目成果 with the description when nothing else asks for it, as before', () => {
    expect(words(ask('项目经历', [['项目名称', INPUT], ['项目成果', AREA]]).step('项目成果')?.intent)).toBe(DESCRIPTION);
  });
});
