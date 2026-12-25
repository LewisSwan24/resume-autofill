// One rule for every list: an option that says more than the resume does is never picked. A name with anything added or
// taken away names something else, and a level with a word added is another level. An empty box marked for review is fine.
// Every field that can pick from a list is held to it, for four made-up resumes that differ in where the schools are.
import { describe, expect, it } from 'vitest';
import { hasCjk } from '../../../src/dictionary';
import type { FillIntent, OptionMatcher } from '../../../src/drivers/types';
import { schoolingAt } from '../../../src/engine/schoolingOptions';
import type { Control } from '../../../src/engine/types';
import { resolveValue, toIntent } from '../../../src/engine/values';
import { ResumeSchema, createSampleProfile, type Resume } from '../../../src/schema';
import { ENUM_VALUES } from '../../../src/schema';
import { FIELD_KEYS, type FieldKeyDef } from '../../../src/schema/fieldKeys';

const NEAR = { province: '浙江省', city: '杭州市', district: '西湖区' };
const ABROAD = { school: '星河大学', schoolEn: 'Xinghe University', country: '英国', city: '伦敦', degree: 'master', educationType: 'full_time' };
const MAINLAND = { school: '示例大学', schoolEn: 'Example University', country: '中国', city: '杭州', degree: 'bachelor', educationType: 'full_time' };
const REST = {
  major: '计算机科学与技术', minor: '经济学', department: '计算机学院', startDate: '2020-09', endDate: '2024-06', gpa: '3.8', gpaScale: '4.0',
  ranking: '5/120', courses: '数据结构', thesis: '示例论文', honors: '优秀毕业生',
};

/** Something made up in every answer still empty, so that a field added later is held to the rule as well. */
function everyAnswer(resume: Resume): Resume {
  const bag = resume as unknown as Record<string, unknown>;
  const empty = (v: unknown): boolean =>
    v === undefined || v === null || v === '' || (Array.isArray(v) ? v.length === 0 : typeof v === 'object' && Object.values(v!).every(empty));
  for (const def of FIELD_KEYS) {
    // No country is one of the four cases here, not a gap to fill.
    if (def.derived || def.key === 'education.country') continue;
    const [module, field] = def.key.split('.') as [string, string];
    const at = bag[module];
    if (Array.isArray(at) && at.length === 0) at.push({});
    const target = (Array.isArray(at) ? at[0] : at) as Record<string, unknown> | undefined;
    if (!target || typeof target !== 'object' || !empty(target[field])) continue;
    if (def.type === 'bool') target[field] = true;
    else if (def.type === 'number') target[field] = 3;
    else if (def.type === 'enum') target[field] = ENUM_VALUES[def.enumDomain!]![0];
    else if (def.type === 'region') target[field] = { ...NEAR };
    else if (def.type === 'text') target[field] = '示例';
  }
  return ResumeSchema.parse(resume);
}

/** A resume with something in every field a list could ask for. */
function full(education: Record<string, unknown>[]): Resume {
  const sample = createSampleProfile().resumes.find((r) => r.id === 'sample-zh')!;
  const questions = { ...sample.questions, workArrangement: 'remote', securityClearance: 'none', canWorkOnsite: true, relativesDetail: '无亲属', referrerName: '林一', background: '开发', yearsLeading: 1, currentSalary: 10000 };
  return everyAnswer(ResumeSchema.parse({
    ...sample,
    basics: { ...sample.basics, middleName: '文', preferredName: '小林', englishName: 'Sample Lin', pronouns: 'He/him', partyJoinDate: '2022-01', height: 175, weight: 65, idNumber: '1234', nativePlace: NEAR },
    contact: {
      ...sample.contact, qq: '10001', linkedin: 'https://example.com/in', github: 'https://example.com/git', portfolio: 'https://example.com/p', website: 'https://example.com',
      address: { country: '中国', province: '浙江省', city: '杭州市', district: '西湖区', street: '示例路 1 号', postcode: '310000' },
    },
    workRights: { status: 'student_visa', visaType: '学生签证', visaExpiry: '2027-01', requiresSponsorship: false, hasFullWorkRights: true },
    jobIntention: { ...sample.jobIntention, industry: '互联网', noticePeriod: '两周', howDidYouHear: '示例招聘网' },
    questions,
    education: education.map((e) => ({ ...REST, ...e })),
    campus: [{ organization: '示例社团', role: '社长', startDate: '2021-09', endDate: '2022-06', description: '组织活动' }],
    awards: [{ name: '一等奖学金', date: '2022-10', level: 'provincial', issuer: '示例基金会', description: '奖励' }],
    certificates: [{ name: '示例证书', date: '2021-09', issuer: '示例协会', number: 'A1' }],
    skills: [{ name: 'Java', level: '熟练' }],
    emergencyContact: { name: '林一', relationship: 'sibling', phone: '13900139000' },
    referees: [{ name: '王二', title: '教授', company: '示例大学', email: 'a@example.com', phone: '13900139001', relationship: '在校导师' }],
    diversity: { indigenous: 'no', disability: 'no', genderIdentity: 'yes', veteran: 'no', genderAnswer: 'from_resume' },
  }));
}

const RESUMES: [string, Resume][] = [
  ['only schools abroad', full([ABROAD])],
  ['only mainland schools', full([MAINLAND])],
  ['one of each', full([MAINLAND, ABROAD])],
  ['no country given', full([{ ...MAINLAND, country: '' }, { ...ABROAD, country: '' }])],
];

const select: Control = { id: 'c1', el: document.createElement('div'), kind: 'select', lib: 'native' };

/** Every answer the field would look for on a list: the first, and those it falls back on. */
function answers(resume: Resume, def: FieldKeyDef): { query: string; match: OptionMatcher }[] {
  const out: { query: string; match: OptionMatcher }[] = [];
  for (let entry = 0; entry < 2; entry += 1) {
    // "Are you located in Australia?" is worked out from the question (plan.ts), and then a yes or no like any other.
    const value = def.key === 'contact.inNamedCountry' ? { raw: true, source: '' } : resolveValue(def.key, resume, entry, def.sections[0]!, { sensitiveFields: 'fill' });
    const intent: FillIntent | null = value && toIntent(def, value.raw, select, resume.locale, {
      home: resume.contact.address,
      dialCode: resume.contact.phoneCountryCode,
      genderAnswer: resume.diversity.genderAnswer,
      schooling: schoolingAt(resume, value.source),
    });
    if (intent?.kind === 'choice') out.push(intent, ...(intent.fallbacks ?? []), ...(intent.wider ?? []));
  }
  return out;
}

/** Names that are near `said` and mean something else. */
const nearNames = (said: string): string[] =>
  hasCjk(said)
    ? [`南${said}`, `新${said}`, `准${said}`, `非${said}`, `副${said}`, `${said}（威海）`, `${said}（二）`, `${said}附属机构`, `${said}预科`, `${said}在读`, `${said}与其他`, `海外${said}`]
    : [`New ${said}`, `Non-${said}`, `Former ${said}`, `${said} (Shenzhen)`, `${said} International`, `${said} Assistant`, `${said} and Others`, `${said}X`];
/** An answer to a yes-or-no question may go on to repeat the question, so only one that hedges says something else. */
const hedges = (said: string): string[] => [`${said}，不确定`, `${said}，部分`, `${said}，但有条件`, `${said}，视情况而定`, `${said}（仅周末）`, '不能确定', '没有意见', 'Yes, with conditions'];

/** Nothing to pick from a list by name: files, dates, spans, a written-out range, and whole paragraphs. */
const NOT_BY_NAME = new Set(['file', 'date', 'period', 'longtext']);
/** A list is read for the number in it, whatever is around it: +86, 2024届. */
const BY_NUMBER = new Set(['contact.phoneCountryCode', 'education.classYear', 'education.studyYears']);
/** The question itself says what is asked (askedOfResume.ts, certificateAsked.ts): tried with whole questions in askedOfResume.test.ts. */
const BY_QUESTION = /\.(?:asked|askedYears|dayTime|named)$/;
/** Picked by what they mean, from a list of levels, tests, years or days: askedOfResume.test.ts and languageLevels.test.ts. */
const BY_MEANING = new Set(['languages.english', 'languages.putonghua', 'languages.others', 'education.degreeClass', 'education.yearOfStudy', 'questions.availableDays', 'family.age']);
const byName = FIELD_KEYS.filter((d) => !NOT_BY_NAME.has(d.type) && !BY_NUMBER.has(d.key) && !BY_QUESTION.test(d.key) && !BY_MEANING.has(d.key) && d.key !== 'jobIntention.salaryRange');

/** 海外硕士 is true of a school abroad: those have tests of their own (overseasDegree.test.ts). */
const isTrue = (label: string, resume: Resume, key: string): boolean =>
  // 在校在读 is 在校 said twice.
  (key === 'questions.employmentState' && label === '在校在读') ||
  label.startsWith('海外') && /degree|educationType/.test(key) && resume.education.some((e) => e.country === '英国');

describe('every field that picks from a list', () => {
  it('is tried here with an answer', () => {
    const silent = byName.filter((d) => RESUMES.every(([, r]) => answers(r, d).length === 0)).map((d) => d.key);
    expect(silent).toEqual([]);
  });

  it.each(RESUMES)('%s: a near name is never picked', (_, resume) => {
    const wrong: string[] = [];
    for (const def of byName) {
      // A count is held by a range, and never compared by name.
      if (def.type === 'number') continue;
      for (const { query, match } of answers(resume, def)) {
        for (const label of def.type === 'bool' ? hedges(query) : nearNames(query)) {
          if (match([{ label }]).status === 'matched' && !isTrue(label, resume, def.key)) wrong.push(`${def.key}: ${query} → ${label}`);
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  it.each(RESUMES)('%s: the answer itself is still picked', (_, resume) => {
    const missed: string[] = [];
    for (const def of byName) {
      for (const { query, match } of answers(resume, def)) {
        const near = def.type === 'number' ? [] : (def.type === 'bool' ? hedges(query) : nearNames(query)).filter((label) => !isTrue(label, resume, def.key));
        const options = [...near, query].map((label) => ({ label }));
        const m = match(options);
        if (m.status !== 'matched' || options[m.index]!.label !== query) missed.push(`${def.key}: ${query}`);
      }
    }
    expect(missed).toEqual([]);
  });
});

describe('a place with the wider places in front of it', () => {
  const pick = (region: Record<string, string>, ...labels: string[]): string => {
    const def = FIELD_KEYS.find((d) => d.key === 'basics.currentLocation')!;
    const intent = toIntent(def, region, select, 'zh-CN');
    if (intent?.kind !== 'choice') return 'not a list';
    const m = intent.match(labels.map((label) => ({ label })));
    return m.status === 'matched' ? labels[m.index]! : m.status;
  };

  it('is found when they are the resume’s own, however they are written', () => {
    for (const province of ['江苏', '江苏省']) {
      for (const label of ['江苏省南京市', '江苏/南京', '江苏省-南京市', '中国/江苏省/南京市', '南京市']) {
        expect(pick({ country: '中国', province, city: '南京市' }, '苏州市', label), `${province} ${label}`).toBe(label);
      }
    }
    expect(pick({ province: '北京市', city: '北京市', district: '朝阳区' }, '北京市/北京市/朝阳区')).toBe('北京市/北京市/朝阳区');
  });

  it('is another place when they are not', () => {
    expect(pick({ province: '北京市', city: '北京市', district: '朝阳区' }, '辽宁省/沈阳市/朝阳区')).toBe('none');
    expect(pick({ province: '辽宁省', city: '朝阳市' }, '北京市朝阳区', '湖北省武汉市朝阳区')).toBe('none');
    expect(pick({ province: '江苏省', city: '南京市' }, '南京市周边', '江苏省南京市第一中学')).toBe('none');
  });
});
