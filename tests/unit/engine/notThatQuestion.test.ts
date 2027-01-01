// Questions that look like one the resume answers and ask for something else. A wrong value is worse than an empty box.
import { afterEach, describe, expect, it } from 'vitest';
import { planFill } from '../../../src/engine/plan';
import { scanDocument } from '../../../src/engine/scan';
import { createSampleProfile } from '../../../src/schema';
import type { Resume } from '../../../src/schema';

afterEach(() => {
  document.body.innerHTML = '';
});

const sample = (id: 'sample-zh' | 'sample-en', change: (r: Resume) => void = () => {}): Resume => {
  const r = structuredClone(createSampleProfile().resumes.find((x) => x.id === id)!);
  change(r);
  return r;
};

/** What goes into each box under one heading: the text, the option picked, or null when it is left alone. */
function filled(resume: Resume, heading: string, labels: string[]): (string | null)[] {
  const box = (label: string, i: number) => {
    const [text, options] = label.split(' :: ');
    const control = options
      ? `<select id="q${i}"><option value="">请选择</option>${options.split(';').map((o) => `<option>${o}</option>`).join('')}</select>`
      : `<input id="q${i}" type="text">`;
    return `<div><label for="q${i}">${text}</label>${control}</div>`;
  };
  document.body.innerHTML = `<form><section><h3>${heading}</h3>${labels.map(box).join('')}</section></form>`;
  const { contexts, classifications } = scanDocument(document);
  const { steps } = planFill(contexts, classifications, resume, {}, { now: new Date('2026-12-27T00:00:00') });
  return contexts.map((c) => {
    const intent = steps.find((s) => s.fieldId === c.control.id)?.intent;
    if (!intent) return null;
    if (intent.kind === 'text') return intent.text;
    if (intent.kind !== 'choice') return 'display' in intent ? intent.display : 'checked' in intent ? String(intent.checked) : '';
    const picked = intent.match(c.control.options ?? []);
    return picked.status === 'matched' ? c.control.options![picked.index]!.label : null;
  });
}
const one = (resume: Resume, label: string, heading = '其他信息') => filled(resume, heading, [label])[0];

describe('a yes or no about something else', () => {
  const zh = sample('sample-zh', (r) => {
    r.questions.overseasExperience = true;
    r.questions.criminalRecord = false;
  });
  it.each(['是否有实习经历', '是否有竞赛经历', '是否有销售经验'])('leaves %s alone, which is not about time abroad', (label) => {
    expect(one(zh, `${label} :: 是;否`)).toBeNull();
  });
  it('still answers the question it knows, in other words too', () => {
    expect(one(zh, '是否有海外经历 :: 是;否')).toBe('是');
    expect(one(zh, '是否有海外学习经历 :: 是;否')).toBe('是');
    expect(one(zh, '能否接受出差 :: 是;否')).toBe('是');
  });
  it('does not answer a statement as if it were the question', () => {
    expect(one(zh, '无犯罪记录 :: 是;否')).toBeNull();
    expect(one(zh, '是否不服从调剂 :: 是;否')).toBeNull();
    expect(one(zh, '有无犯罪记录 :: 有;无')).toBe('无');
    expect(one(zh, '是否有违法犯罪记录 :: 是;否')).toBe('否');
  });
});

describe('a figure of another kind', () => {
  const en = sample('sample-en', (r) => {
    r.basics.height = 178;
    r.basics.weight = 70;
  });
  it.each(['Years of Python experience', 'Years of sales experience', 'Years of teaching experience'])('does not give all the years worked for %s', (label) => {
    expect(one(en, label, 'Application questions')).toBeNull();
  });
  it('gives them where the question is about any work', () => {
    expect(one(en, 'Total years of work experience', 'Application questions')).toBe('1');
    expect(one(sample('sample-zh', (r) => void (r.questions.yearsExperience = 3)), '累计工作年限（年）')).toBe('3');
    expect(one(sample('sample-zh', (r) => void (r.questions.yearsExperience = 3)), '销售工作年限')).toBeNull();
  });
  it('leaves feet and stone to the applicant', () => {
    expect(one(en, 'Height (ft)', 'Personal details')).toBeNull();
    expect(one(en, 'Weight (stone)', 'Personal details')).toBeNull();
    expect(one(en, 'Height (cm)', 'Personal details')).toBe('178');
  });
  it('does not give pay before tax as pay after it, or a month as a year', () => {
    expect(one(sample('sample-zh'), '税后期望月薪', '求职意向')).toBeNull();
    expect(one(sample('sample-zh'), '期望月薪', '求职意向')).toBe('15000');
    expect(one(sample('sample-zh'), '希望年収', '応募フォーム')).toBe('180000');
  });
});

describe('which entry is meant', () => {
  const DEGREES = '本科;硕士;博士';
  it('takes the highest schooling under a heading of its own, and the school beside it', () => {
    expect(filled(sample('sample-zh'), '最高学历', [`最高学历 :: ${DEGREES}`, '最高学历毕业院校', `第一学历 :: ${DEGREES}`, '第一学历毕业院校'])).toEqual(['硕士', '澳大利亚国立大学', '本科', '浙江大学']);
    expect(filled(sample('sample-zh'), '教育背景', [`最高学历 :: ${DEGREES}`, '毕业院校', '专业'])).toEqual(['硕士', '澳大利亚国立大学', '计算机科学']);
    expect(filled(sample('sample-en'), 'Education', ['Highest level of education :: Bachelor;Master;PhD', 'School'])).toEqual(['Master', 'The Australian National University']);
  });
  it('does not name the job still held as the previous one', () => {
    expect(one(sample('sample-en'), 'Previous employer', 'Application questions')).not.toBe('ByteDance');
    expect(one(sample('sample-en'), 'Current employer', 'Application questions')).toBe('ByteDance');
  });
  it("does not put the applicant's age into a relative's row", () => {
    expect(filled(sample('sample-zh'), '家庭主要成员及重要社会关系', ['称谓', '姓名', '年龄'])).toEqual(['父亲', '林建国', null]);
  });
});
