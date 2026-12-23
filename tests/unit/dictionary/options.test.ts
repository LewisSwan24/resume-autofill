import { describe, expect, it } from 'vitest';
import { OPTION_SYNONYMS, isPlaceholderOption, matchOption, resolveCode } from '../../../src/dictionary/options';
import type { OptionInfo } from '../../../src/engine/types';
import { ENUM_DOMAINS, ENUM_VALUES } from '../../../src/schema/fieldKeys';

const opts = (...labels: string[]): OptionInfo[] => labels.map((label) => ({ label }));

/** Convenience: label of the matched option, or the status when not matched. */
function pick(domain: string | null, value: string | string[] | boolean, options: OptionInfo[]): string {
  const r = matchOption(domain, value, options);
  return r.status === 'matched' ? options[r.index]!.label : r.status;
}

describe('OPTION_SYNONYMS structure', () => {
  it('covers every enum domain from fieldKeys with exactly the canonical codes', () => {
    for (const d of ENUM_DOMAINS) {
      expect(OPTION_SYNONYMS[d], d).toBeDefined();
      expect(Object.keys(OPTION_SYNONYMS[d]!).sort(), d).toEqual([...ENUM_VALUES[d]!].sort());
    }
  });
  it('has the extra languageCert and pronouns domains', () => {
    expect(Object.keys(OPTION_SYNONYMS.languageCert!)).toEqual(expect.arrayContaining(['cet4', 'cet6', 'ielts', 'toefl']));
    expect(Object.keys(OPTION_SYNONYMS.pronouns!)).toEqual(expect.arrayContaining(['he_him', 'she_her', 'they_them']));
  });
  it('every code has at least 2 non-empty synonyms', () => {
    for (const [domain, codes] of Object.entries(OPTION_SYNONYMS)) {
      for (const [code, syns] of Object.entries(codes)) {
        expect(syns.length, `${domain}.${code}`).toBeGreaterThanOrEqual(2);
        expect(syns.every((s) => s.trim().length > 0), `${domain}.${code}`).toBe(true);
      }
    }
  });
  it('every enum code except the open-ended "other" has both zh and en text', () => {
    for (const d of ENUM_DOMAINS) {
      if (['salaryCurrency', 'salaryPeriod'].includes(d)) continue;
      for (const [code, syns] of Object.entries(OPTION_SYNONYMS[d]!)) {
        expect(syns.some((s) => /[\u4e00-\u9fff]/.test(s)), `${d}.${code} zh`).toBe(true);
        expect(syns.some((s) => /[a-z]/i.test(s)), `${d}.${code} en`).toBe(true);
      }
    }
  });
});

describe('resolveCode', () => {
  it('returns canonical codes unchanged', () => {
    expect(resolveCode('degree', 'master')).toBe('master');
    expect(resolveCode('yesNo', 'yes')).toBe('yes');
  });
  it('maps unambiguous labels to their code', () => {
    expect(resolveCode('degree', '硕士研究生')).toBe('master');
    expect(resolveCode('languageCert', 'CET-6')).toBe('cet6');
    expect(resolveCode('languageCert', 'cet 6')).toBe('cet6');
  });
  it('returns undefined for unknown text or unknown domain', () => {
    expect(resolveCode('degree', '悉尼大学')).toBeUndefined();
    expect(resolveCode('nope', 'master')).toBeUndefined();
    expect(resolveCode(null, 'master')).toBeUndefined();
  });
});

describe('isPlaceholderOption', () => {
  it.each([
    [{ label: '请选择' }, true],
    [{ label: '-- 请选择 --' }, true],
    [{ label: '请选择学历' }, true],
    [{ label: 'Select...' }, true],
    [{ label: 'Select' }, true],
    [{ label: 'Please select' }, true],
    [{ label: '-- Select one --' }, true],
    [{ label: 'Choose an option' }, true],
    [{ label: '   ' }, true],
    [{ label: 'Anything', value: '' }, true],
    [{ label: '---' }, true],
    [{ label: 'Male', value: 'male' }, false],
    [{ label: 'Select Health' }, false],
    [{ label: '硕士' }, false],
    [{ label: 'Other', value: undefined }, false],
  ] as [OptionInfo, boolean][])('%j → %s', (o, expected) => {
    expect(isPlaceholderOption(o)).toBe(expected);
  });
});

describe('matchOption: canonical codes via synonym groups', () => {
  it('degree master → 硕士研究生', () => {
    expect(pick('degree', 'master', opts('请选择', '本科', '硕士研究生', '博士研究生'))).toBe('硕士研究生');
  });
  it('degree bachelor → 本科 / 学士 / Bachelor degree', () => {
    expect(pick('degree', 'bachelor', opts('大专', '本科', '硕士'))).toBe('本科');
    expect(pick('degree', 'bachelor', opts('学士', '硕士', '博士'))).toBe('学士');
    expect(pick('degree', 'bachelor', opts('Diploma', "Bachelor's degree", "Master's degree"))).toBe("Bachelor's degree");
  });
  it('degree master → 硕士 and Masters (学位 wording)', () => {
    expect(pick('degree', 'master', opts('学士', '硕士', '博士'))).toBe('硕士');
    expect(pick('degree', 'master', opts('Bachelor', 'Masters', 'Doctorate'))).toBe('Masters');
  });
  it('degree phd → 博士 / 博士研究生 / Doctorate', () => {
    expect(pick('degree', 'phd', opts('硕士', '博士研究生'))).toBe('博士研究生');
    expect(pick('degree', 'phd', opts('Masters', 'Doctorate (PhD)'))).toBe('Doctorate (PhD)');
  });
  it('degree associate → 大专 / 专科', () => {
    expect(pick('degree', 'associate', opts('专科', '本科'))).toBe('专科');
    expect(pick('degree', 'associate', opts('大专', '本科'))).toBe('大专');
  });
  it('degree master does not guess "本科" when no master option exists', () => {
    expect(pick('degree', 'master', opts('本科', '大专'))).toBe('none');
  });
  it('politicalStatus: 团员 → 共青团员, 党员 → 中共党员 (not 预备党员)', () => {
    expect(pick('politicalStatus', 'league_member', opts('中共党员', '中共预备党员', '共青团员', '群众'))).toBe('共青团员');
    expect(pick('politicalStatus', 'league_member', opts('中国共产主义青年团团员', '群众'))).toBe('中国共产主义青年团团员');
    expect(pick('politicalStatus', 'party_member', opts('中共党员', '中共预备党员', '共青团员', '群众'))).toBe('中共党员');
    expect(pick('politicalStatus', 'probationary_party_member', opts('中共党员', '中共预备党员', '群众'))).toBe('中共预备党员');
    expect(pick('politicalStatus', 'masses', opts('党员', '团员', '群众'))).toBe('群众');
  });
  it('politicalStatus party_member never lands on 预备党员 when only that exists', () => {
    expect(pick('politicalStatus', 'party_member', opts('中共预备党员', '共青团员', '群众'))).toBe('none');
  });
  it('workRightsStatus graduate_visa → "Temporary visa with full work rights"', () => {
    const o = opts('Australian citizen', 'Permanent resident', 'Temporary visa with full work rights', 'Temporary visa with limited work rights');
    expect(pick('workRightsStatus', 'graduate_visa', o)).toBe('Temporary visa with full work rights');
    expect(pick('workRightsStatus', 'student_visa', o)).toBe('Temporary visa with limited work rights');
    expect(pick('workRightsStatus', 'citizen', o)).toBe('Australian citizen');
    expect(pick('workRightsStatus', 'permanent_resident', o)).toBe('Permanent resident');
  });
  it('workRightsStatus: any temporary visa is "On a Working/Student Visa" (Teamtailor)', () => {
    const o = opts('Australian citizen', 'Permanent resident', 'On a Working/Student Visa', 'None of the above');
    for (const visa of ['graduate_visa', 'student_visa', 'working_holiday', 'other_temporary']) {
      expect(pick('workRightsStatus', visa, o), visa).toBe('On a Working/Student Visa');
    }
    expect(pick('workRightsStatus', 'citizen', o)).toBe('Australian citizen');
  });
  it('workRightsStatus on a list of visa kinds named briefly (Breezy)', () => {
    const o = opts('Student', 'Temporary Graduate', 'Work and Holiday', 'Skilled', 'Covid', 'Other');
    expect(pick('workRightsStatus', 'graduate_visa', o)).toBe('Temporary Graduate');
    expect(pick('workRightsStatus', 'student_visa', o)).toBe('Student');
    expect(pick('workRightsStatus', 'working_holiday', o)).toBe('Work and Holiday');
    // Another temporary visa could be skilled, a pandemic visa or something else again.
    expect(pick('workRightsStatus', 'other_temporary', o)).not.toBe('Skilled');
    expect(pick('workRightsStatus', 'other_temporary', o)).not.toBe('Covid');
  });
  it('workRightsStatus other_temporary does not steal the "with full work rights" option', () => {
    const o = opts('Temporary visa with full work rights', 'Citizen');
    expect(pick('workRightsStatus', 'other_temporary', o)).toBe('none');
  });
  it('workRightsStatus on a list worded by what the rights allow, typos kept (Zoho)', () => {
    const o = opts(
      'I have permanent work right no restritions',
      'I have tempory work rights with no restrictions',
      'I have tempory work rights with restrictions',
      'I require sponcership to work for a new employer',
    );
    expect(pick('workRightsStatus', 'citizen', o)).toBe('I have permanent work right no restritions');
    expect(pick('workRightsStatus', 'permanent_resident', o)).toBe('I have permanent work right no restritions');
    expect(pick('workRightsStatus', 'graduate_visa', o)).toBe('I have tempory work rights with no restrictions');
    expect(pick('workRightsStatus', 'student_visa', o)).toBe('I have tempory work rights with restrictions');
    expect(pick('workRightsStatus', 'working_holiday', o)).toBe('I have tempory work rights with restrictions');
    // Whether another visa needs a sponsor, or has rights at all, the resume does not say.
    expect(pick('workRightsStatus', 'other_temporary', o)).toBe('none');
    expect(pick('workRightsStatus', 'no_rights', o)).toBe('none');
  });
  it('workRightsStatus citizen satisfies "Australian citizen or permanent resident"', () => {
    const o = opts('Australian citizen or permanent resident', 'Visa holder');
    expect(pick('workRightsStatus', 'citizen', o)).toBe('Australian citizen or permanent resident');
    expect(pick('workRightsStatus', 'permanent_resident', o)).toBe('Australian citizen or permanent resident');
  });
  it('educationType full_time does not match 非全日制', () => {
    expect(pick('educationType', 'full_time', opts('全日制', '非全日制'))).toBe('全日制');
    expect(pick('educationType', 'full_time', opts('非全日制'))).toBe('none');
    expect(pick('educationType', 'part_time', opts('全日制', '非全日制'))).toBe('非全日制');
  });
  it('gender: male does not match Female', () => {
    expect(pick('gender', 'male', opts('Female', 'Male'))).toBe('Male');
    expect(pick('gender', 'male', opts('Female'))).toBe('none');
    expect(pick('gender', 'female', opts('男', '女'))).toBe('女');
    expect(pick('gender', 'female', opts('男', '女', '保密'))).toBe('女');
    expect(pick('gender', 'undisclosed', opts('Male', 'Female', 'Prefer not to say'))).toBe('Prefer not to say');
  });
  it('maritalStatus and idType', () => {
    expect(pick('maritalStatus', 'single', opts('已婚', '未婚', '离异'))).toBe('未婚');
    expect(pick('idType', 'id_card', opts('护照', '居民身份证', '港澳居民来往内地通行证'))).toBe('居民身份证');
    expect(pick('idType', 'passport', opts('身份证', '护照'))).toBe('护照');
  });
  it('relationship', () => {
    expect(pick('relationship', 'father', opts('父亲', '母亲', '配偶'))).toBe('父亲');
    expect(pick('relationship', 'spouse', opts('Parent', 'Spouse', 'Friend'))).toBe('Spouse');
    expect(pick('relationship', 'mother', opts('Father', 'Mother'))).toBe('Mother');
  });
  it('employmentType, awardLevel, proficiency', () => {
    expect(pick('employmentType', 'full_time', opts('全职', '兼职', '实习'))).toBe('全职');
    expect(pick('employmentType', 'graduate_program', opts('Full-time', 'Graduate program'))).toBe('Graduate program');
    expect(pick('awardLevel', 'national', opts('校级', '省级', '国家级'))).toBe('国家级');
    expect(pick('awardLevel', 'school', opts('校级', '省级', '国家级'))).toBe('校级');
    expect(pick('proficiency', 'fluent', opts('精通', '熟练', '一般'))).toBe('精通');
    expect(pick('proficiency', 'basic', opts('Fluent', 'Basic'))).toBe('Basic');
  });
  it('salary currency and period', () => {
    expect(pick('salaryCurrency', 'CNY', opts('USD', 'RMB'))).toBe('RMB');
    expect(pick('salaryCurrency', 'AUD', opts('USD', '澳元'))).toBe('澳元');
    expect(pick('salaryPeriod', 'month', opts('Per year', 'Per month'))).toBe('Per month');
    expect(pick('salaryPeriod', 'year', opts('月薪', '年薪'))).toBe('年薪');
  });
  it('workKind: internship / full_time', () => {
    expect(pick('workKind', 'internship', opts('全职', '实习'))).toBe('实习');
  });
});

describe('matchOption: booleans and yes/no', () => {
  it('true → 是, false → 否', () => {
    expect(pick('yesNo', true, opts('是', '否'))).toBe('是');
    expect(pick('yesNo', false, opts('是', '否'))).toBe('否');
  });
  it('true/false map to Yes/No with domain null or yesNo', () => {
    expect(pick(null, true, opts('No', 'Yes'))).toBe('Yes');
    expect(pick(null, false, opts('No', 'Yes'))).toBe('No');
  });
  it("codes 'yes'/'no' behave like booleans", () => {
    expect(pick('yesNo', 'yes', opts('接受', '不接受'))).toBe('接受');
    expect(pick('yesNo', 'no', opts('愿意', '不愿意'))).toBe('不愿意');
    expect(pick('yesNo', 'yes', opts('服从', '不服从'))).toBe('服从');
  });
  it('Y/N single letters', () => {
    expect(pick('yesNo', true, opts('Y', 'N'))).toBe('Y');
  });
  it('true never matches 否 and no option exists → none', () => {
    expect(pick('yesNo', true, opts('否'))).toBe('none');
  });
  it('a boolean with a non-yes/no domain falls back to yes/no synonyms', () => {
    expect(pick('degree', true, opts('Yes', 'No'))).toBe('Yes');
  });
  it('diversity yes with several "Yes, …" options is ambiguous, never picked', () => {
    const o = opts('No', 'Yes, Aboriginal', 'Yes, Torres Strait Islander', 'Prefer not to say');
    const r = matchOption('diversity', 'yes', o);
    expect(r.status).toBe('ambiguous');
    if (r.status === 'ambiguous') expect(r.candidates).toEqual([1, 2]);
  });
  it('diversity no / prefer_not_to_say', () => {
    const o = opts('No', 'Yes, Aboriginal', "I don't wish to answer");
    expect(pick('diversity', 'no', o)).toBe('No');
    expect(pick('diversity', 'prefer_not_to_say', o)).toBe("I don't wish to answer");
    expect(pick('diversity', 'prefer_not_to_say', opts('Yes', 'No', 'Decline to answer'))).toBe('Decline to answer');
    expect(pick('diversity', 'prefer_not_to_say', opts('Yes', 'No', 'Prefer not to say'))).toBe('Prefer not to say');
    expect(pick('diversity', 'prefer_not_to_say', opts('是', '否', '不愿透露'))).toBe('不愿透露');
  });
});

describe('matchOption: free text values', () => {
  it('exact (normalized) match: 悉尼大学', () => {
    expect(pick(null, '悉尼大学', opts('墨尔本大学', '悉尼大学', '悉尼科技大学'))).toBe('悉尼大学');
  });
  it('unique containment: 悉尼大学 in "悉尼大学 (悉大)"', () => {
    expect(pick(null, '悉尼大学', opts('墨尔本大学', '悉尼大学（悉大）'))).toBe('悉尼大学（悉大）');
  });
  it('QLD matches the exact state code', () => {
    expect(pick(null, 'QLD', opts('NSW', 'VIC', 'QLD', 'WA'))).toBe('QLD');
    expect(pick(null, 'qld', opts('NSW', 'QLD'))).toBe('QLD');
  });
  it('dial code +61 matches "Australia (+61)"', () => {
    expect(pick(null, '+61', opts('China (+86)', 'Australia (+61)', 'New Zealand (+64)'))).toBe('Australia (+61)');
    expect(pick(null, '61', opts('China (+86)', 'Australia (+61)'))).toBe('Australia (+61)');
  });
  it('dial code +1 is ambiguous across US and Canada but does not hit +1-242', () => {
    const o = opts('United States (+1)', 'Canada (+1)', 'Bahamas (+1-242)', 'Australia (+61)');
    const r = matchOption(null, '+1', o);
    expect(r.status).toBe('ambiguous');
    if (r.status === 'ambiguous') expect(r.candidates).toEqual([0, 1]);
  });
  it('LinkedIn matches "LinkedIn" and "LinkedIn Jobs"', () => {
    expect(pick(null, 'LinkedIn', opts('Seek', 'LinkedIn', 'Indeed'))).toBe('LinkedIn');
    expect(pick(null, 'LinkedIn', opts('Seek', 'LinkedIn Jobs', 'Indeed'))).toBe('LinkedIn Jobs');
  });
  it('CET-6 matches 大学英语六级 / CET6 / 英语六级', () => {
    expect(pick('languageCert', 'CET-6', opts('CET-4', '大学英语六级', 'IELTS'))).toBe('大学英语六级');
    expect(pick('languageCert', 'CET-6', opts('CET4', 'CET6'))).toBe('CET6');
    expect(pick('languageCert', 'cet6', opts('英语四级', '英语六级'))).toBe('英语六级');
    expect(pick('languageCert', 'CET-4', opts('CET-4', 'CET-6'))).toBe('CET-4');
  });
  it('other language certs and pronouns', () => {
    expect(pick('languageCert', 'ielts', opts('托福', '雅思'))).toBe('雅思');
    expect(pick('languageCert', 'toefl', opts('IELTS', 'TOEFL iBT'))).toBe('TOEFL iBT');
    expect(pick('languageCert', 'pte', opts('IELTS', 'PTE Academic'))).toBe('PTE Academic');
    expect(pick('pronouns', 'he_him', opts('She/her', 'He/him', 'They/them'))).toBe('He/him');
    expect(pick('pronouns', 'they_them', opts('She/her', 'He/him', 'They/them'))).toBe('They/them');
    expect(pick('pronouns', 'She / Her', opts('She/her', 'He/him'))).toBe('She/her');
  });
  it('free text resolved to a code uses the synonym group (硕士 → 硕士研究生)', () => {
    expect(pick('degree', '硕士', opts('本科', '硕士研究生'))).toBe('硕士研究生');
  });
  it('first element of an array is used; empty array → none', () => {
    expect(pick('degree', ['master', 'phd'], opts('硕士研究生', '博士研究生'))).toBe('硕士研究生');
    expect(pick(null, ['QLD', 'NSW'], opts('NSW', 'QLD'))).toBe('QLD');
    expect(matchOption(null, [], opts('A'))).toEqual({ status: 'none' });
  });
  it('returns indexes into the original array, including skipped placeholders', () => {
    const o = opts('请选择', 'NSW', 'QLD');
    expect(matchOption(null, 'QLD', o)).toMatchObject({ status: 'matched', index: 2 });
  });
});

describe('matchOption: ambiguity, none, placeholders', () => {
  it('two options that say the value are ambiguous, and two that say more are neither', () => {
    const r = matchOption(null, '计算机', opts('计算机专业', '1. 计算机', '软件工程'));
    expect(r.status).toBe('ambiguous');
    if (r.status === 'ambiguous') expect(r.candidates).toEqual([0, 1]);
    expect(pick(null, '计算机', opts('计算机科学', '计算机技术', '软件工程'))).toBe('none');
  });
  it('containment below length ratio 0.5 is not accepted', () => {
    expect(pick(null, '计算机', opts('计算机科学与技术专业', '软件工程'))).toBe('none');
  });
  it('a shorter name is another name too, unless it only leaves off what kind of name it is', () => {
    expect(pick(null, '悉尼大学计算机学院', opts('墨尔本大学', '悉尼大学计算机'))).toBe('none');
    expect(pick(null, '上海市', opts('北京', '上海'))).toBe('上海');
  });
  it('duplicate exact labels are ambiguous', () => {
    expect(matchOption(null, 'Other', opts('Other', 'Other')).status).toBe('ambiguous');
  });
  it('no match → none (never falls back to the first option)', () => {
    expect(matchOption(null, 'Zzz', opts('Alpha', 'Beta'))).toEqual({ status: 'none' });
    expect(matchOption('degree', 'master', opts('Alpha', 'Beta'))).toEqual({ status: 'none' });
  });
  it('empty options, empty value → none', () => {
    expect(matchOption(null, 'x', [])).toEqual({ status: 'none' });
    expect(matchOption(null, '  ', opts('A'))).toEqual({ status: 'none' });
    expect(matchOption(null, '', opts('A'))).toEqual({ status: 'none' });
  });
  it('placeholder options are never matched', () => {
    expect(pick(null, '请选择', opts('请选择', '本科'))).toBe('none');
    expect(pick(null, 'Select...', opts('Select...', 'Yes'))).toBe('none');
    expect(pick(null, 'Anything', [{ label: 'Anything', value: '' }])).toBe('none');
  });
  it('disabled options are never matched', () => {
    expect(matchOption('degree', 'master', [{ label: '硕士', disabled: true }, { label: '本科' }])).toEqual({ status: 'none' });
  });
  it('fuzzy tier: close typo beats a distant runner-up', () => {
    const r = matchOption(null, 'Univeristy of Sydney', opts('University of Sydney', 'Macquarie University'));
    expect(r).toMatchObject({ status: 'matched', index: 0 });
    if (r.status === 'matched') expect(r.confidence).toBeGreaterThanOrEqual(0.85);
  });
  it('fuzzy tier: two near-identical candidates are ambiguous', () => {
    const r = matchOption(null, 'Univeristy of Sydney', opts('University of Sydney', 'Universty of Sydney'));
    expect(r.status).toBe('ambiguous');
    if (r.status === 'ambiguous') expect(r.candidates).toEqual([0, 1]);
  });
  it('identical normalized labels are never silently disambiguated', () => {
    expect(matchOption(null, 'University of Sydney', opts('University of Sydney', 'university of sydney')).status).toBe('ambiguous');
  });
  it('a negated option is not accepted for a positive code through containment', () => {
    expect(matchOption('yesNo', 'yes', opts('不太愿意')).status).toBe('none');
    expect(matchOption('yesNo', 'yes', opts('愿意去')).status).toBe('matched');
  });
  it('fuzzy tier: below 0.85 → none', () => {
    expect(matchOption(null, 'Engineering', opts('Biology', 'Chemistry')).status).toBe('none');
  });
  it('canonical codes never match by fuzzy/containment (male vs Female, no vs None)', () => {
    expect(matchOption('gender', 'male', opts('Female', 'Other')).status).toBe('none');
    expect(matchOption('yesNo', 'no', opts('Not sure')).status).toBe('none');
  });
  it('confidence is in (0,1] and exact-synonym < exact label equality', () => {
    const a = matchOption('degree', 'master', opts('硕士研究生'));
    const b = matchOption(null, '硕士研究生', opts('硕士研究生'));
    expect(a.status).toBe('matched');
    expect(b.status).toBe('matched');
    if (a.status === 'matched' && b.status === 'matched') {
      expect(a.confidence).toBeGreaterThan(0);
      expect(a.confidence).toBeLessThanOrEqual(1);
      expect(b.confidence).toBe(1);
    }
  });
});

describe('matchOption: rows a search box offers that are not answers', () => {
  const labels = (...l: string[]) => l.map((label) => ({ label }));

  it.each(['Create "Monash University"', 'Add "Monash University"', 'Use "Monash University"', '创建 "Monash University"', '添加“Monash University”'])(
    '%j is never chosen',
    (label) => {
      expect(isPlaceholderOption({ label })).toBe(true);
      expect(matchOption(null, 'Monash University', labels(label))).toEqual({ status: 'none' });
    },
  );

  it('real names that start the same way stay', () => {
    expect(isPlaceholderOption({ label: 'Create Labs' })).toBe(false);
    expect(isPlaceholderOption({ label: 'Add Health' })).toBe(false);
  });

  it('a free-text value does not take a longer name that starts the same', () => {
    expect(matchOption(null, 'Java', labels('Java, Enterprise Edition', 'JavaScript'))).toEqual({ status: 'none' });
    expect(matchOption(null, 'Master', labels('Master, Coursework only'))).toEqual({ status: 'none' });
  });
});

describe('matchOption: a school and a part of it are two schools', () => {
  const pick = (value: string, ...labels: string[]) => matchOption(null, value, labels.map((label) => ({ label })));

  it.each([
    ['浙江大学', '浙江大学城市学院'],
    ['北京大学', '北京大学医学部'],
    ['北京电影学院', '北京电影学院附属中学'],
    ['University of Sydney', 'University of Sydney Business School'],
    ['浙江大学城市学院', '浙江大学'],
    ['四川大学锦城学院', '四川大学'],
    ['北京大学医学部', '北京大学'],
    // A joint school in China carries the whole name of the one abroad.
    ['诺丁汉大学', '宁波诺丁汉大学'],
    ['利物浦大学', '西交利物浦大学'],
    ['纽约大学', '上海纽约大学'],
    ['香港中文大学', '香港中文大学（深圳）'],
    ['University of Nottingham', 'University of Nottingham Ningbo China'],
    ['New York University', 'New York University Shanghai'],
    ['York University', 'New York University'],
    ['宁波诺丁汉大学', '诺丁汉大学'],
    ['New York University Shanghai', 'New York University'],
    // A place in brackets is a school of its own.
    ['中国矿业大学', '中国矿业大学（北京）'],
    ['悉尼大学', '西悉尼大学'],
    ['星河大学', '南星河大学'],
    ['University of Newcastle', 'Newcastle University'],
    ['Newcastle University', 'University of Newcastle'],
    ['University of Washington', 'Washington University'],
    ['University of Sydney', 'Western University of Sydney'],
    // Two letters in brackets are as likely a place.
    ['香港科技大学', '香港科技大学（广州）'],
    ['Hong Kong University of Science and Technology', 'Hong Kong University of Science and Technology (GZ)'],
    // Nor is a shorter or a longer way of writing it known to be the same school.
    ['悉尼', '悉尼大学'],
    ['农业大学', '中国农业大学'],
    ['浙江大学', '浙江大学（本部）'],
    ['计算机学院', '示例大学计算机学院'],
  ])('%s is not %s', (value, label) => {
    expect(pick(value, label).status).toBe('none');
  });

  it.each([
    ['悉尼大学', '悉尼大学（悉大）'],
    ['University of Sydney', 'The University of Sydney'],
    ['University of Sydney', 'University of Sydney (USYD)'],
    ['示例大学', '101 示例大学'],
  ])('%s is %s', (value, label) => {
    expect(pick(value, label).status).toBe('matched');
  });

  it('one part is not picked just because the other was ruled out', () => {
    expect(pick('浙江大学', '浙江大学医学院', '浙江大学附中').status).toBe('none');
  });

  it('the school itself is still found beside a part of it', () => {
    expect(pick('浙江大学', '浙江大学城市学院', '浙江大学')).toMatchObject({ status: 'matched', index: 1 });
  });
});

describe('matchOption: an option that says more than the value is never picked', () => {
  const alone = (domain: string | null, value: string, label: string) => pick(domain, value, opts(label));

  it.each([
    ['a major', '计算机科学与技术', ['计算机科学', '计算机科学与技术（中外合作办学）', '计算机科学与技术（师范）', '计算机科学与技术类']],
    ['a major', '数学与应用数学', ['应用数学']],
    ['a major', '临床医学', ['中西医临床医学', '临床医学（八年制）']],
    ['a major', 'Computer Science', ['Computer Science and Engineering', 'Applied Computer Science', 'Computer Science (Honours)', 'Bachelor of Computer Science']],
    ['a company', '示例科技', ['示例科技有限公司', '示例科技集团', '南示例科技', '示例科技大学']],
    ['a company', '示例科技有限公司', ['示例科技', '示例科技有限公司北京分公司', '示例科技股份有限公司']],
    ['a company', '示例集团第十研究所', ['示例集团第十四研究所', '示例集团第七研究所']],
    ['a company', 'Example Pty Ltd', ['New Example Pty Ltd', 'Example Holdings Pty Ltd']],
    ['a city', '上海', ['上海周边', '上海浦东']],
    ['a city', 'Sydney', ['North Sydney', 'Sydney, Canada', 'Sydney Olympic Park']],
    ['a city', 'Perth', ['Perth, TAS', 'Perth, UK']],
    ['a city', 'Newcastle', ['Newcastle, UK', 'Newcastle NSW']],
    ['a country', '中国', ['中国大陆', '中国（大陆）', '中国香港', '中国台湾']],
    ['a country', 'Guinea', ['Guinea-Bissau', 'Papua New Guinea']],
    ['a country', 'Austria', ['Australia']],
    ['a job', '产品经理', ['高级产品经理', '产品经理助理', '产品经理（实习）']],
    ['a job', 'Software Engineer', ['Senior Software Engineer', 'Software Engineer Intern', 'Software Engineering']],
    ['a skill', 'Java', ['Java EE', 'JavaScript', 'Java 8']],
    ['a skill', 'C', ['C#', 'C++', 'C/C++']],
    ['an award', '国家奖学金', ['国家奖学金（特等）', '国家励志奖学金']],
    ['a language', '英语', ['商务英语', '英语（精通）']],
    ['an award', '示例奖学金', ['2023 示例奖学金', '示例奖学金（2023）']],
    ['a course', '大学英语', ['大学英语（2）']],
    ['a major', 'Arts', ['Art']],
    ['a major', 'Causal Inference', ['Casual Inference']],
    ['a company', 'Smith Partners', ['J. Smith Partners']],
    ['a span of time', '2 weeks', ['1-2 weeks', '12 weeks', '2 weeks unpaid']],
  ])('%s: %s', (_, value, labels) => {
    for (const label of labels) expect(alone(null, value, label), label).toBe('none');
  });

  it.each([
    ['计算机科学与技术', ['080901 计算机科学与技术', '计算机科学与技术（080901）', '计算机科学与技术专业']],
    ['Business Analytics', ['3. Business Analytics', 'Business Analytic', 'Buisness Analytics']],
    ['Science and Technology', ['Science & Technology']],
    ['上海', ['上海市']],
    ['蒙古族', ['蒙古']],
    ['Sydney', ['Sydney, NSW', 'Sydney (NSW)']],
    ['Hong Kong', ['Hong Kong SAR']],
    ['LinkedIn', ['LinkedIn Jobs']],
    ['1个月', ['1个月内']],
  ])('%s is still found as the list words it', (value, labels) => {
    for (const label of labels) expect(alone(null, value, label), label).toBe(label);
  });

  it.each([
    ['degree', 'master', ['硕博连读', '在读硕士', '硕士在读', '硕士肄业', '硕士结业', '硕士预科', '双硕士', '专业硕士', '准硕士', '硕士（非全日制）', '硕士以下', 'Masters by research', 'Master (in progress)']],
    ['degree', 'bachelor', ['本科在读', '本科肄业', '第二学士学位', '荣誉学士', '专升本', '重点本科', '3+1本科', '第2学士学位', 'Bachelor degree incomplete']],
    ['degree', 'phd', ['博士后', '博士候选人', '硕博连读', 'PhD candidate']],
    ['degree', 'high_school', ['中专', '职业高中', '高中肄业']],
    ['workRightsStatus', 'citizen', ['New Zealand citizen', 'NZ citizen', 'Dual citizen']],
    ['workRightsStatus', 'permanent_resident', ['Permanent resident of New Zealand', 'Provisional permanent resident', 'Lawful permanent resident']],
    ['workRightsStatus', 'other_temporary', ['Bridging visa', 'Subclass 482']],
    ['workRightsStatus', 'working_holiday', ['Subclass 417']],
    ['maritalStatus', 'married', ['已婚已育']],
    ['maritalStatus', 'other', ['丧偶', 'Separated']],
    ['politicalStatus', 'party_member', ['前中共党员']],
    ['politicalStatus', 'democratic_party', ['无党派人士']],
    ['relationship', 'spouse', ['丈夫', 'Wife', '前配偶']],
    ['relationship', 'sibling', ['哥哥', 'Sister']],
    ['relationship', 'other', ['朋友', 'Guardian']],
    ['idType', 'passport', ['中国护照', '外国护照']],
    ['idType', 'id_card', ['临时身份证']],
    ['employmentType', 'internship', ['暑期实习', 'Cadetship']],
    ['awardLevel', 'provincial', ['副省级', '省级以上']],
    ['languageCert', 'ielts', ['IELTS General Training']],
    ['diversity', 'yes', ['Yes, Aboriginal']],
    ['yesNo', 'yes', ['Yes, with conditions', '同意部分调剂']],
    ['yesNo', 'no', ['不能确定', '没有意见']],
  ])('%s %s', (domain, code, labels) => {
    for (const label of labels) expect(alone(domain, code, label), label).toBe('none');
  });

  it.each([
    ['degree', 'master', ['硕士学历', '硕士 Master', "Master's degree or above"]],
    ['degree', 'bachelor', ['本科（学士）', '1【本科\\Undergraduate】', '大学本科学历', "Bachelor's degree or equivalent"]],
    ['workRightsStatus', 'student_visa', ['I am on a student visa', 'Student visa holder']],
    ['awardLevel', 'national', ['国家级奖项']],
    ['yesNo', 'yes', ['愿意出差']],
  ])('%s %s is still found as the list words it', (domain, code, labels) => {
    for (const label of labels) expect(alone(domain, code, label), label).toBe(label);
  });

  it('the plain word is taken beside one that says more, and the resume’s own word always is', () => {
    expect(pick('degree', 'master', opts('在读硕士', '硕士'))).toBe('硕士');
    expect(pick('relationship', 'other', opts('朋友', '其他'))).toBe('其他');
    expect(alone('relationship', '丈夫', '丈夫')).toBe('丈夫');
  });

  it('a list with nothing but near names is left alone, however few of them there are', () => {
    // What a search box leaves on its list: one wrong school is no better than two.
    expect(pick(null, '星河大学', opts('南星河大学'))).toBe('none');
    expect(pick(null, '星河大学', opts('南星河大学', '星河大学城市学院'))).toBe('none');
    expect(pick(null, '星河大学', opts('南星河大学', '星河大学城市学院', '星河大学'))).toBe('星河大学');
  });
});
