// A degree from abroad on lists written for the mainland's own system. The resume and the pages are made up. An answer
// the resume does not back is worse than an empty box.
import { afterEach, describe, expect, it } from 'vitest';
import { buildResumeSubset } from '../../../src/background/subset';
import { planFill } from '../../../src/engine/plan';
import { scanDocument } from '../../../src/engine/scan';
import { showsEntry } from '../../../src/fill/entryNames';
import { ResumeSchema, createSampleProfile } from '../../../src/schema';

const zh = createSampleProfile().resumes.find((r) => r.id === 'sample-zh')!;
afterEach(() => document.body.replaceChildren());

const resumeWith = (education: Record<string, unknown>) => ResumeSchema.parse({ ...zh, education: [{ school: '示例大学', ...education }] });

/** What the list `label` in a school entry is given: the option, or how the match ended. */
function pick(education: Record<string, unknown>, label: string, ...options: string[]): string {
  document.body.innerHTML = `<form><h2>基本信息</h2><div><label for="n">姓名</label><input id="n"></div><h2>教育经历</h2>
    <div class="form-item"><label>${label}</label><div><select><option value="">请选择</option>${options.map((o) => `<option>${o}</option>`).join('')}</select></div></div></form>`;
  const { contexts, classifications } = scanDocument(document);
  const intent = planFill(contexts, classifications, resumeWith(education), {}).steps.find((s) => s.label === label)?.intent;
  if (intent?.kind !== 'choice') return 'not asked';
  const m = intent.match(options.map((o) => ({ label: o })));
  return m.status === 'matched' ? options[m.index]! : m.status;
}

const ABROAD = { degree: 'bachelor', educationType: 'full_time', country: '英国' };
const HOME = { ...ABROAD, country: '中国' };
const UNSAID = { ...ABROAD, country: '' };

describe.each(['学历', '学位', '最高学历'])('%s', (label) => {
  it('does not put a degree from abroad under 统招 or 国内', () => {
    expect(pick(ABROAD, label, '统招本科', '统招硕士')).toBe('none');
    expect(pick({ ...ABROAD, degree: 'master' }, label, '大学本科（统招）', '硕士研究生（统招）')).toBe('none');
    expect(pick(ABROAD, label, '国内本科', '国内硕士')).toBe('none');
    expect(pick(ABROAD, label, '普通本科', '普通硕士')).toBe('none');
    expect(pick(ABROAD, label, '重点本科', '硕士')).toBe('none');
  });

  it('still takes an option that says only the level, or that it is from abroad', () => {
    expect(pick(ABROAD, label, '本科', '硕士')).toBe('本科');
    expect(pick(ABROAD, label, '本科', '统招硕士')).toBe('本科');
    expect(pick(ABROAD, label, '中国大陆本科', '港澳台本科', '海外本科')).toBe('海外本科');
    expect(pick(HOME, label, '国（境）外本科', '硕士')).toBe('none');
  });

  it('never ranks a mainland school, nor calls a part-time degree 统招 or 全日制', () => {
    for (const ranked of ['重点本科', '一本', '985本科', '双一流本科']) expect(pick(HOME, label, ranked, '硕士'), ranked).toBe('none');
    const partTime = { ...HOME, degree: 'master', educationType: 'part_time' };
    expect(pick(partTime, label, '统招硕士', '全日制硕士')).toBe('none');
    expect(pick(partTime, label, '全日制硕士', '非全日制硕士')).toBe('非全日制硕士');
    expect(pick({ ...HOME, degree: 'master' }, label, '全日制硕士', '非全日制硕士')).toBe('全日制硕士');
  });

  it('takes 统招 for a mainland school, and asks when the resume does not say where the school is', () => {
    expect(pick(HOME, label, '统招本科', '统招硕士')).toBe('统招本科');
    expect(pick(HOME, label, '海外本科', '统招硕士')).toBe('none');
    expect(pick(UNSAID, label, '统招本科', '统招硕士')).toBe('ambiguous');
    expect(pick(UNSAID, label, '本科', '硕士')).toBe('本科');
  });

  it('never says 自考, 成人, 在职 or a double degree: the resume does not', () => {
    for (const country of ['英国', '中国', '']) {
      for (const other of ['自考本科', '成人本科', '本科（函授）', '双学士学位']) expect(pick({ ...ABROAD, country }, label, other, '硕士'), `${other} ${country}`).toBe('none');
      expect(pick({ ...ABROAD, country, degree: 'master' }, label, '本科', '在职硕士')).toBe('none');
    }
  });
});

describe.each(['学历类型', '培养方式', '学习形式'])('%s', (label) => {
  it('does not put a degree from abroad under the mainland’s system', () => {
    expect(pick(ABROAD, label, '全日制统分', '定向', '非定向')).toBe('none');
    expect(pick(ABROAD, label, '普通全日制', '在职')).toBe('none');
    expect(pick(ABROAD, label, '统招全日制', '非全日制')).toBe('none');
    expect(pick(ABROAD, label, '全日制', '非全日制')).toBe('全日制');
    expect(pick(HOME, label, '普通全日制', '在职')).toBe('普通全日制');
  });

  it('asks when the resume does not say where the school is', () => {
    expect(pick(UNSAID, label, '统招全日制', '非全日制')).toBe('ambiguous');
    expect(pick(UNSAID, label, '全日制', '非全日制')).toBe('全日制');
  });

  it('part-time is not 自考, 函授 or 成人教育', () => {
    for (const country of ['英国', '中国', '']) {
      const partTime = { ...ABROAD, country, educationType: 'part_time' };
      for (const other of ['自考', '函授', '成人教育']) expect(pick(partTime, label, '全日制', other), `${other} ${country}`).toBe('none');
      expect(pick(partTime, label, '全日制', '非全日制', '自考')).toBe('非全日制');
    }
  });
});

describe('学校名称', () => {
  const school = (name: string, country: string, ...options: string[]) => pick({ school: name, country }, '学校名称', ...options);

  it('may be on the list under its other name in the resume, under both, or with its own short form', () => {
    const named = { school: '星河大学', schoolEn: 'Xinghe University', country: '英国' };
    for (const label of ['Xinghe University', '星河大学（Xinghe University）', 'Xinghe University 星河大学', '星河大学（XHU）', '星河大学（星大）']) {
      expect(pick(named, '学校名称', '南星河大学', label), label).toBe(label);
    }
    for (const label of ['南星河大学', '星河大学（宁波）', '星河大学（NB）', '星河大学（Xinghe University Ningbo）', 'University of Xinghe', '星河大学医学院', '星河学院']) {
      expect(pick(named, '学校名称', label), label).toBe('none');
    }
  });

  it('is not a joint school in China that carries the name', () => {
    expect(school('诺丁汉大学', '英国', '宁波诺丁汉大学', '宁波大学')).toBe('none');
    expect(school('诺丁汉大学', '英国', '宁波诺丁汉大学', '诺丁汉大学')).toBe('诺丁汉大学');
    expect(school('诺丁汉大学', '英国', '诺丁汉大学（中国）')).toBe('none');
  });

  it('may have the school’s own country beside it, and no other', () => {
    for (const label of ['诺丁汉大学（英国）', '英国-诺丁汉大学', '诺丁汉大学, UK']) expect(school('诺丁汉大学', '英国', label, '其他'), label).toBe(label);
    expect(school('James Cook University', 'Australia', 'James Cook University (Singapore)')).toBe('none');
    expect(school('James Cook University', 'Australia', 'James Cook University, Australia')).toBe('James Cook University, Australia');
  });

  it('put in with its country, is known again on a second run', () => {
    expect(showsEntry('诺丁汉大学（英国）', ['诺丁汉大学'], 'education')).toBe(true);
    expect(showsEntry('宁波诺丁汉大学', ['诺丁汉大学'], 'education')).toBe(false);
  });
});

it('a page that asks for the school or the degree is sent the country with it', () => {
  for (const key of ['education.school', 'education.degree', 'education.educationType']) {
    const sent = buildResumeSubset(resumeWith(ABROAD), { fieldKeys: [key], repeatSections: [], attachmentKeys: [] }).education[0]!;
    expect(sent.country, key).toBe('英国');
  }
});
