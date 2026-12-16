// What a form should get out of everything a file lists. Every name here is made up.
import { describe, expect, it } from 'vitest';
import { MAX_CHOSEN_SKILLS, withChosenSkills } from '../../../src/import/choose';
import { draftToResume, refusedPaths } from '../../../src/import/draft';
import type { Draft } from '../../../src/import/parse';
import { updateFromFile } from '../../../src/import/updateFromFile';
import { ResumeSchema, type Resume } from '../../../src/schema';

const field = (path: string, value: string, line = 0, skip?: boolean) => ({ path, value, certainty: 'check' as const, line, ...(skip ? { skip } : {}) });
const skills = (...groups: string[][]): Draft => ({
  locale: 'zh-CN',
  fields: groups.flatMap((g, line) => g.map((name) => [name, line] as const)).map(([name, line], i) => field(`skills.${i}.name`, name, line)),
});
const chosen = (d: Draft) => d.fields.filter((f) => !f.skip).map((f) => f.value);
const resume = (over: Record<string, unknown> = {}): Resume => ResumeSchema.parse({ id: 'r1', title: '我的简历', locale: 'zh-CN', ...over });

describe('the skills a form gets', () => {
  it('takes a few from every group, the first of each first', () => {
    const d = withChosenSkills(skills(['访谈', '观察', '编码', '评估'], ['流程', '线框', '架构'], ['Figma', 'Miro', 'HTML', 'CSS']), null);
    expect(chosen(d)).toEqual(['访谈', '观察', '编码', '流程', '线框', '架构', 'Figma', 'Miro']);
    expect(d.fields).toHaveLength(11);
  });

  it('keeps a short list whole', () => {
    expect(chosen(withChosenSkills(skills(['访谈', '流程', 'Figma']), null))).toHaveLength(3);
  });

  it('keeps the choice made last time, and not a list that was never cut down', () => {
    const d = skills(Array.from({ length: 12 }, (_, i) => `技能${i}`));
    expect(chosen(withChosenSkills(d, resume({ skills: [{ name: '技能9' }, { name: '技能3' }, { name: '手写的' }] })))).toEqual(['技能3', '技能9']);
    const long = resume({ skills: Array.from({ length: 12 }, (_, i) => ({ name: `技能${i}` })) });
    expect(chosen(withChosenSkills(d, long))).toHaveLength(MAX_CHOSEN_SKILLS);
  });
});

describe('what was left out', () => {
  const draft: Draft = {
    locale: 'zh-CN',
    fields: [
      field('projects.0.name', '风车', 0, true), field('projects.0.startDate', 'not a date', 0, true),
      field('projects.1.name', '纸船'),
      field('skills.0.name', 'Miro', 0, true), field('skills.1.name', 'Figma'),
    ],
  };

  it('is not saved, and cannot stop a save', () => {
    const r = draftToResume(draft, { id: 'x', title: 't' });
    expect(r.projects.map((p) => p.name)).toEqual(['纸船']);
    expect(r.skills.map((s) => s.name)).toEqual(['Figma']);
    expect(refusedPaths(draft, { id: 'x', title: 't' })).toEqual([]);
  });

  it('leaves a resume that is updated', () => {
    const after = updateFromFile(resume({ projects: [{ name: '风车' }, { name: '纸船' }], skills: [{ name: 'Miro' }] }), draft);
    expect(after.projects.map((p) => p.name)).toEqual(['纸船']);
    expect(after.skills.map((s) => s.name)).toEqual(['Figma']);
  });
});

describe('a project the file gives one line', () => {
  const written = '问题：河岸太长，没有人走完。\n做法：把一条河折进一张图，每一段都能点开看照片。\n结果：两轮测试后，大家都能找到自己住的那一段。';

  it('keeps what was written out for it', () => {
    const before = resume({ projects: [{ name: '纸船', description: written, startDate: '2025-03' }] });
    const draft: Draft = { locale: 'zh-CN', fields: [field('projects.0.name', '纸船'), field('projects.0.description', '个人项目，2025 · 用一张图记录河流')] };
    expect(updateFromFile(before, draft).projects[0]).toMatchObject({ description: written, startDate: '2025-03' });
  });

  it('gives way to a file that tells it in full', () => {
    const before = resume({ projects: [{ name: '纸船', description: written }] });
    const draft: Draft = { locale: 'zh-CN', fields: [field('projects.0.name', '纸船'), field('projects.0.startDate', '2025-03'), field('projects.0.description', '新的介绍')] };
    expect(updateFromFile(before, draft).projects[0]!.description).toBe('新的介绍');
  });
});
