// Putting a newer file into a resume that is already there. Every name here is made up.
import { describe, expect, it } from 'vitest';
import type { Draft } from '../../../src/import/parse';
import { updateFromFile } from '../../../src/import/updateFromFile';
import { ResumeSchema, type Resume } from '../../../src/schema';

const draft = (values: Record<string, string>, locale: Draft['locale'] = 'zh-CN'): Draft => ({
  locale,
  fields: Object.entries(values).map(([path, value]) => ({ path, value, certainty: 'check', line: 0 })),
});
const resume = (over: Record<string, unknown> = {}): Resume => ResumeSchema.parse({ id: 'r1', title: '我的简历', locale: 'zh-CN', ...over });

describe('updating a resume from a newer file', () => {
  it('replaces the projects with the ones in the file, in its order', () => {
    const before = resume({ projects: [{ id: 'p1', name: '纸船 用一张图记录河流', description: '旧的介绍' }, { id: 'p2', name: '旧风车' }] });
    const after = updateFromFile(before, draft({ 'projects.0.name': '潮汐钟', 'projects.1.name': '纸船', 'projects.1.description': '新的介绍' }));
    expect(after.projects.map((p) => [p.name, p.description])).toEqual([['潮汐钟', ''], ['纸船', '新的介绍']]);
    // A tailored version hides an entry by its id.
    expect(after.projects[1]!.id).toBe('p1');
  });

  it('keeps what was typed by hand where the file has nothing to say', () => {
    const before = resume({
      basics: { familyName: '林', givenName: '知远', idNumber: 'X0000000', gender: 'male' },
      contact: { email: 'old@example.com', wechat: 'lin-example' },
      education: [{ id: 'e1', school: '虚构大学', degree: 'master', major: '设计', gpa: '6.2', gpaScale: '7', startDate: '2023-01', endDate: '2025-01' }],
      skills: [{ name: 'Figma', level: '熟练' }, { name: 'Sketch' }],
      referees: [{ name: '推荐人甲' }],
      customAnswers: [{ question: '为什么', answer: '因为' }],
      work: [{ company: '虚构工作室', position: '实习生' }],
    });
    const after = updateFromFile(before, draft({
      'contact.email': 'new@example.com',
      'education.0.school': '虚构大学 Fictional University',
      'education.0.degree': 'master',
      'education.0.startDate': '2023-02',
      'education.0.endDate': '2025-11',
      'skills.0.name': 'figma',
      'skills.1.name': 'Arduino',
    }));
    expect(after.contact).toMatchObject({ email: 'new@example.com', wechat: 'lin-example' });
    expect(after.basics).toEqual(before.basics);
    expect(after.education).toHaveLength(1);
    expect(after.education[0]).toMatchObject({ id: 'e1', school: '虚构大学 Fictional University', major: '设计', gpa: '6.2', gpaScale: '7', startDate: '2023-02', endDate: '2025-11' });
    expect(after.skills.map((s) => [s.name, s.level])).toEqual([['figma', '熟练'], ['Arduino', '']]);
    expect(after.work).toEqual(before.work);
    expect(after.referees).toEqual(before.referees);
    expect(after.customAnswers).toEqual(before.customAnswers);
    expect([after.id, after.title, after.createdAt]).toEqual([before.id, before.title, before.createdAt]);
  });

  it('takes the dates of an entry together, so something finished is no longer current', () => {
    const before = resume({ projects: [{ name: '纸船', startDate: '2025-01', current: true }] });
    const ended = updateFromFile(before, draft({ 'projects.0.name': '纸船', 'projects.0.startDate': '2025-01', 'projects.0.endDate': '2025-06' }));
    expect(ended.projects[0]).toMatchObject({ endDate: '2025-06', current: false });
    const undated = updateFromFile(before, draft({ 'projects.0.name': '纸船' }));
    expect(undated.projects[0]).toMatchObject({ startDate: '2025-01', current: true });
  });

  it('tells two jobs at one company apart', () => {
    const before = resume({ work: [
      { id: 'w1', company: '虚构工作室', position: '实习生', kind: 'internship', department: '设计部' },
      { id: 'w2', company: '虚构工作室', position: '设计师', department: '产品部' },
    ] });
    const after = updateFromFile(before, draft({ 'work.0.company': '虚构工作室', 'work.0.position': '设计师', 'work.1.company': '虚构工作室', 'work.1.position': '实习生' }));
    expect(after.work.map((w) => [w.id, w.department, w.kind])).toEqual([['w2', '产品部', 'full_time'], ['w1', '设计部', 'internship']]);
  });

  it('adds languages and tests beside the ones already there', () => {
    const before = resume({ languages: [
      { id: 'l1', language: '英语', proficiency: 'fluent', tests: [{ test: 'ielts', score: '6', date: '2025-03' }, { test: 'cet6', score: '500' }] },
      { id: 'l2', language: '日语' },
    ] });
    const after = updateFromFile(before, draft({ 'languages.0.language': '英语', 'languages.0.tests.0.test': 'ielts', 'languages.0.tests.0.score': '7', 'languages.1.language': '中文', 'languages.1.proficiency': 'native' }));
    expect(after.languages.map((l) => [l.language, l.proficiency])).toEqual([['英语', 'fluent'], ['日语', null], ['中文', 'native']]);
    expect(after.languages[0]!.tests.map((x) => [x.test, x.score])).toEqual([['ielts', '7'], ['cet6', '500']]);
  });

  it('changes the country code with the number, and not without one', () => {
    const before = resume({ contact: { phone: '412345678', phoneCountryCode: '+61' } });
    expect(updateFromFile(before, draft({ 'contact.phone': '13800138000', 'contact.phoneCountryCode': '+86' })).contact).toMatchObject({ phone: '13800138000', phoneCountryCode: '+86' });
    expect(updateFromFile(before, draft({ 'contact.email': 'a@example.com' })).contact.phoneCountryCode).toBe('+61');
  });

  it('does not put a new town into a full address somewhere else', () => {
    const full = resume({ contact: { address: { city: '杭州', street: '示例路 1 号', province: '浙江' } } });
    expect(updateFromFile(full, draft({ 'contact.address.city': '墨尔本' })).contact.address).toEqual(full.contact.address);
    const bare = resume({ contact: { address: { city: '杭州' } } });
    expect(updateFromFile(bare, draft({ 'contact.address.city': '墨尔本' })).contact.address.city).toBe('墨尔本');
  });

  it('does not change the resume it was given', () => {
    const before = resume({ projects: [{ name: '纸船' }] });
    const copy = structuredClone(before);
    updateFromFile(before, draft({ 'projects.0.name': '潮汐钟' }));
    expect(before).toEqual(copy);
  });
});
