// Which referee a part of a form means: the wrong one is worse than none.
import { beforeEach, describe, expect, it } from 'vitest';
import { planFill } from '../../../src/engine/plan';
import { refereeAsked } from '../../../src/engine/refereeKind';
import { scanDocument } from '../../../src/engine/scan';
import type { Resume } from '../../../src/schema';
import { createSampleProfile } from '../../../src/schema/samples';

let resume: Resume;
beforeEach(() => {
  document.body.innerHTML = '';
  resume = structuredClone(createSampleProfile().resumes.find((r) => r.id === 'sample-en')!);
});

/** Headings with boxes under them, filled: [heading, label, value]. */
function filled(parts: Record<string, string[]>): string[] {
  document.body.innerHTML = `<form>${Object.entries(parts).map(([title, labels]) => `<section><h2>${title}</h2>${labels.map((l) => `<div><label>${l}<input type="text"></label></div>`).join('')}</section>`).join('')}</form>`;
  const { contexts, classifications } = scanDocument(document);
  const { steps } = planFill(contexts, classifications, resume, {}, { now: new Date('2026-12-29') });
  return contexts.map((c) => {
    const intent = steps.find((s) => s.fieldId === c.control.id)?.intent;
    return intent?.kind === 'text' ? intent.text : '';
  });
}
const YOU = { 'Your details': ['Full name', 'Email'] };
const [LECTURER, MANAGER] = ['Dr Emily Carter', 'Michael Brown'];

describe('the referee a form asks for', () => {
  it('is told by the words', () => {
    expect(refereeAsked('Academic referee')).toBe('academic');
    expect(refereeAsked('Professional reference')).toBe('work');
    expect(refereeAsked('Referee 1 (your current or most recent line manager)')).toBe('now');
    expect(refereeAsked('Reference 2 - previous employer')).toBe('before');
    expect(refereeAsked('Character referee (not a relative or employer)')).toBe('personal');
    expect(refereeAsked('推荐人（导师）')).toBe('academic');
    for (const [said, kind] of [['专业推荐人', 'work'], ['职业推荐人姓名', 'work'], ['雇主推荐人姓名', 'work'], ['品格推荐人', 'personal'], ['学术推荐人', 'academic']] as const) expect(refereeAsked(said), said).toBe(kind);
    // The referee's own subject, and a choice of kinds, name no kind.
    for (const any of ['推荐人专业', '学术或专业推荐人', '证明人', '所学专业', '个人信息']) expect(refereeAsked(any), any).toBeNull();
    // Either will do, or nothing is said.
    for (const any of ['Academic or professional referee', 'Referee 1', '推荐人', 'Current manager']) expect(refereeAsked(any), any).toBeNull();
  });

  it('is somebody from work for a professional one, and the lecturer for an academic one', () => {
    expect(filled({ ...YOU, 'Professional referee': ['Name', 'Email'] }).slice(2)).toEqual([MANAGER, 'michael.brown@example.com']);
    expect(filled({ ...YOU, 'Referee 1 (line manager)': ['Name', 'Email'], 'Referee 2 (academic)': ['Name', 'Email'] }).slice(2)).toEqual([MANAGER, 'michael.brown@example.com', LECTURER, 'emily.carter@example.com']);
    expect(filled({ ...YOU, References: ['Academic referee name', 'Employer referee name'] }).slice(2)).toEqual([LECTURER, MANAGER]);
  });

  it('is told in Chinese as well: no teacher for 专业推荐人, nobody for 品格推荐人, and no company for a name', () => {
    resume = structuredClone(createSampleProfile().resumes.find((r) => r.id === 'sample-zh')!);
    resume.referees = [
      { ...resume.referees[0]!, id: 't', name: '周老师', title: '副教授', company: '浙江大学', relationship: '导师', phone: '13600136001' },
      { ...resume.referees[0]!, id: 'm', name: '陈经理', title: '技术经理', company: '字节跳动', relationship: '直属上级', phone: '13600136002' },
    ];
    const ME = { 基本信息: ['姓名', '邮箱'] };
    expect(filled({ ...ME, 专业推荐人: ['姓名', '电话'] }).slice(2)).toEqual(['陈经理', '13600136002']);
    expect(filled({ ...ME, 品格推荐人: ['姓名', '电话'] }).slice(2)).toEqual(['', '']);
    expect(filled({ ...ME, 推荐人: ['学术推荐人姓名', '雇主推荐人姓名'] }).slice(2)).toEqual(['周老师', '陈经理']);
    resume.referees = resume.referees.slice(0, 1);
    expect(filled({ ...ME, 专业推荐人: ['姓名', '电话'] }).slice(2)).toEqual(['', '']);
  });

  it('is the manager of the job still held for a current employer, and nobody for a former one', () => {
    expect(filled({ ...YOU, 'Reference 1 - current employer': ['Name', 'Phone'], 'Reference 2 - previous employer': ['Name', 'Phone'] }).slice(2)).toEqual([MANAGER, resume.referees[1]!.phone, '', '']);
    for (const w of resume.work) if (w.company === 'ByteDance') Object.assign(w, { current: false, endDate: '2024-02' });
    resume.work.push({ ...resume.work[0]!, id: 'now', company: 'Other Works', current: true, endDate: null });
    expect(filled({ ...YOU, 'Reference 1 - current employer': ['Name'], 'Reference 2 - previous employer': ['Name'] }).slice(2)).toEqual(['', MANAGER]);
  });

  it('is nobody when the resume shows only others, and never the same person twice', () => {
    expect(filled({ ...YOU, 'Character referee (not a relative or employer)': ['Name'] })[2]).toBe('');
    expect(filled({ ...YOU, 'Referee 1 (academic)': ['Name'], 'Referee 2 (academic)': ['Name'] }).slice(2)).toEqual([LECTURER, '']);
    // Someone the resume says nothing about may well be the one.
    resume.referees = [{ ...resume.referees[0]!, title: '', company: '', relationship: '' }];
    expect(filled({ ...YOU, 'Professional referee': ['Name'] })[2]).toBe(LECTURER);
  });
});
