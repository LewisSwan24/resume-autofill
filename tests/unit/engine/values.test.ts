import { describe, expect, it } from 'vitest';
import type { FileData, FillIntent } from '../../../src/drivers/types';
import type { Control, OptionInfo } from '../../../src/engine/types';
import {
  entryCount, optionLabel, resolveValue, sectionEntries, toIntent, type RawValue,
} from '../../../src/engine/values';
import { ResumeSchema, createSampleProfile, type Region, type Resume } from '../../../src/schema';
import { getFieldKeyDef } from '../../../src/schema/fieldKeys';

const profile = createSampleProfile();
const zh = profile.resumes.find((r) => r.id === 'sample-zh')!;
const en = profile.resumes.find((r) => r.id === 'sample-en')!;

const control = (kind: Control['kind'], extra: Partial<Control> = {}): Control => ({
  id: 'c1',
  el: document.createElement('input'),
  kind,
  lib: 'native',
  ...extra,
});
const opts = (...labels: string[]): OptionInfo[] => labels.map((label) => ({ label }));
const def = (key: string) => getFieldKeyDef(key)!;
const intent = (key: string, raw: RawValue, c: Control, locale: Resume['locale'] = 'zh-CN', files?: Record<string, FileData>) =>
  toIntent(def(key), raw, c, locale, files ? { files } : {});
/** The option a choice intent would pick from `options` (label), or the match status. */
function picked(i: FillIntent | null, options: OptionInfo[]): string {
  if (!i || i.kind !== 'choice') throw new Error(`not a choice: ${JSON.stringify(i)}`);
  const m = i.match(options);
  return m.status === 'matched' ? options[m.index]!.label : m.status;
}

describe('resolveValue', () => {
  it('derives the full name per locale', () => {
    expect(resolveValue('basics.fullName', zh, 0, 'basics')?.raw).toBe('林知远');
    expect(resolveValue('basics.fullName', en, 0, 'basics')?.raw).toBe('Zhiyuan Lin');
  });

  it('answers a school supervisor only on that school card', () => {
    const r = structuredClone(zh);
    // At the highest school, which is what a question about schooling away from the cards would read.
    r.referees = [{ name: '示例导师', title: '教授', company: zh.education[1]!.school, email: '', phone: '', relationship: '导师', yearsKnown: '' }];
    expect(resolveValue('education.supervisor', r, 1, 'education')?.raw).toBe('示例导师');
    expect(resolveValue('education.supervisor', r, 0, 'education')).toBeNull();
    for (const section of ['internship', 'work', 'projects', 'campus', 'basics', 'other', null] as const) {
      expect(resolveValue('education.supervisor', r, 0, section), String(section)).toBeNull();
    }
  });

  it('reads plain, address and phone values with their resume path', () => {
    expect(resolveValue('contact.email', zh, 0, 'contact')).toEqual({ raw: 'zhiyuan.lin@example.com', source: 'contact.email' });
    expect(resolveValue('contact.addressCity', en, 0, 'contact')).toEqual({ raw: 'Canberra', source: 'contact.address.city' });
    expect(resolveValue('contact.postcode', en, 0, 'contact')?.raw).toBe('2600');
    expect(resolveValue('contact.phoneFull', en, 0, 'contact')?.raw).toBe('+61 412345678');
    expect(resolveValue('contact.phoneFull', zh, 0, 'contact')?.raw).toBe('+86 13800138000');
    expect(resolveValue('contact.addressFull', en, 0, 'contact')?.raw).toBe('1 Example St, Canberra, ACT 2600, Australia');
  });

  it('treats empty strings and null as no data', () => {
    expect(resolveValue('contact.qq', zh, 0, 'contact')).toBeNull();
    expect(resolveValue('basics.gender', ResumeSchema.parse({ id: 'x', title: 't', locale: 'zh-CN' }), 0, 'basics')).toBeNull();
    expect(resolveValue('education.gpa', zh, 1, 'education')).toBeNull();
    expect(resolveValue('education.school', zh, 5, 'education')).toBeNull();
  });

  it('answers where you are based from the address when no location is given, down to the city', () => {
    const value = resolveValue('basics.currentLocation', en, 0, 'basics');
    expect(value?.source).toBe('contact.address');
    expect(value?.raw).toEqual({ country: 'Australia', province: 'ACT', city: 'Canberra' });
    const asked = zh.basics.currentLocation;
    expect(resolveValue('basics.currentLocation', zh, 0, 'basics')?.raw).toEqual(asked);
  });

  it('keeps booleans, numbers, lists, regions and the derived age', () => {
    expect(resolveValue('workRights.requiresSponsorship', en, 0, 'workRights')?.raw).toBe(false);
    expect(resolveValue('jobIntention.cities', zh, 0, 'jobIntention')?.raw).toEqual(['深圳', '杭州']);
    expect(resolveValue('basics.nativePlace', zh, 0, 'basics')?.raw).toEqual({ province: '浙江省', city: '杭州市' });
    expect(resolveValue('basics.age', zh, 0, 'basics', { now: new Date(2026, 2, 14) })?.raw).toBe(23);
    expect(resolveValue('basics.age', zh, 0, 'basics', { now: new Date(2026, 2, 15) })?.raw).toBe(24);
  });

  it('says of each schooling card whether it is the highest the resume holds, and nothing when that cannot be told', () => {
    // The sample holds a bachelor's (card 0) and a master's (card 1).
    expect(resolveValue('education.isHighest', zh, 0, 'education')?.raw).toBe(false);
    expect(resolveValue('education.isHighest', zh, 1, 'education')?.raw).toBe(true);
    // A later card with no level written down may be the higher one.
    const unknown = { ...zh, education: [...zh.education, { ...zh.education[1]!, degree: null, startDate: '2026-09', endDate: '2029-06' }] };
    expect(resolveValue('education.isHighest', unknown, 1, 'education')).toBeNull();
  });

  it('works out "a full-time student now" from the latest schooling: still going and full-time', () => {
    const now = new Date(2026, 10, 20);
    const latest = (over: Partial<Resume['education'][number]>) => ({ ...zh, education: [zh.education[0]!, { ...zh.education[1]!, ...over }] });
    const student = (r: Resume) => resolveValue('education.fullTimeStudent', r, 0, 'basics', { now })?.raw;
    // The sample's master's ended in 2026-06.
    expect(student(zh)).toBe(false);
    expect(student(latest({ endDate: '2027-06', educationType: 'full_time' }))).toBe(true);
    expect(student(latest({ endDate: null, current: true, educationType: 'full_time' }))).toBe(true);
    expect(student(latest({ endDate: '2026-11', educationType: 'full_time' }))).toBe(true);
    expect(student(latest({ endDate: '2027-06', educationType: 'part_time' }))).toBe(false);
    // Still going, but whether full-time the resume does not say: nothing is guessed.
    expect(student(latest({ endDate: '2027-06', educationType: null }))).toBeUndefined();
  });

  it('works out "over 18" from the birth date, and leaves a month-only date on the birthday month unsaid', () => {
    const born = (birthDate: string) => ({ ...en, basics: { ...en.basics, birthDate } });
    const adult = (birthDate: string, now: Date) => resolveValue('basics.isAdult', born(birthDate), 0, 'basics', { now })?.raw;
    expect(resolveValue('basics.isAdult', en, 0, 'basics', { now: new Date(2026, 10, 20) })).toEqual({ raw: true, source: 'basics.birthDate' });
    expect(adult('2008-11-21', new Date(2026, 10, 20))).toBe(false);
    expect(adult('2008-11-20', new Date(2026, 10, 20))).toBe(true);
    expect(adult('2008-11', new Date(2026, 10, 20))).toBeUndefined();
    expect(adult('2008-10', new Date(2026, 10, 20))).toBe(true);
    expect(adult('2008-12', new Date(2026, 10, 20))).toBe(false);
    expect(adult('', new Date(2026, 10, 20))).toBeUndefined();
  });

  it('works out "citizen" from work rights: only a citizen is one, and an unknown status says nothing', () => {
    const holding = (status: string) =>
      resolveValue('workRights.citizen', { ...en, workRights: { ...en.workRights, status } } as Resume, 0, 'workRights')?.raw;
    expect(resolveValue('workRights.citizen', en, 0, 'workRights')).toEqual({ raw: false, source: 'workRights.status' });
    expect(holding('citizen')).toBe(true);
    for (const s of ['permanent_resident', 'graduate_visa', 'student_visa', 'working_holiday', 'other_temporary', 'no_rights']) expect(holding(s), s).toBe(false);
    expect(holding('')).toBeUndefined();
  });

  it('works out "citizen or permanent resident" from work rights, and stays quiet when it cannot tell', () => {
    const holding = (status: string, nationality = '') =>
      resolveValue('workRights.citizenOrResident', { ...en, basics: { ...en.basics, nationality }, workRights: { ...en.workRights, status } } as Resume, 0, 'workRights')?.raw;
    expect(resolveValue('workRights.citizenOrResident', en, 0, 'workRights')).toEqual({ raw: false, source: 'workRights.status' });
    expect(holding('citizen')).toBe(true);
    expect(holding('permanent_resident')).toBe(true);
    for (const visa of ['graduate_visa', 'student_visa', 'working_holiday', 'no_rights']) expect(holding(visa), visa).toBe(false);
    // A New Zealander in Australia holds a temporary visa too, and the question often counts them in.
    expect(holding('other_temporary')).toBeUndefined();
    expect(holding('other_temporary', 'New Zealand')).toBeUndefined();
    expect(holding('other_temporary', 'Chinese')).toBe(false);
    expect(holding('')).toBeUndefined();
  });

  it('maps card i to entry i of the section', () => {
    expect(resolveValue('education.school', zh, 1, 'education')).toEqual({ raw: '澳大利亚国立大学', source: 'education[1].school' });
  });

  it('splits work and internship sections (plan 0.7)', () => {
    const mixed = ResumeSchema.parse({
      id: 'm', title: 'm', locale: 'en-AU',
      work: [
        { kind: 'full_time', company: 'Acme' },
        { kind: 'internship', company: 'Intern Co' },
        { kind: 'part_time', company: 'Cafe' },
      ],
    });
    // internship section: internship entries, source keeps the stored index
    expect(resolveValue('work.company', mixed, 0, 'internship')).toEqual({ raw: 'Intern Co', source: 'work[1].company' });
    expect(resolveValue('work.company', mixed, 1, 'internship')).toBeNull();
    // work section with an internship section on the page: the others
    expect(resolveValue('work.company', mixed, 1, 'work', { hasInternshipSection: true })?.raw).toBe('Cafe');
    // work section alone: everything
    expect(resolveValue('work.company', mixed, 1, 'work')?.raw).toBe('Intern Co');
    expect(sectionEntries(mixed, 'work', 'work', true).map((r) => r.index)).toEqual([0, 2]);
    expect(entryCount(mixed, 'internship')).toBe(1);
    expect(entryCount(mixed, 'work', true)).toBe(2);
    expect(entryCount(mixed, 'work')).toBe(3);
    expect(entryCount(mixed, 'basics')).toBe(0);
  });

  it('gives a current entry no end date', () => {
    expect(resolveValue('work.endDate', zh, 1, 'internship')).toBeNull();
    expect(resolveValue('work.endDate', zh, 0, 'internship')?.raw).toBe('2023-09');
    expect(resolveValue('work.current', zh, 1, 'internship')?.raw).toBe(true);
    expect(resolveValue('work.current', zh, 0, 'internship')?.raw).toBe(false);
  });

  it('resolves attachments to their file id and misc texts', () => {
    expect(resolveValue('attachments.resume', zh, 0, 'attachments')).toEqual({ raw: 'sample-resume-zh', source: 'attachments.resumeFileId' });
    expect(resolveValue('attachments.transcript', zh, 0, 'attachments')).toBeNull();
    expect(resolveValue('misc.selfIntroduction', en, 0, 'selfIntro')?.raw).toMatch(/^I am a Master/);
  });
});

describe('optionLabel', () => {
  it('uses the first synonym in the resume language', () => {
    expect(optionLabel('relationship', 'father', 'zh-CN')).toBe('父亲');
    expect(optionLabel('relationship', 'father', 'en-AU')).toBe('Father');
    expect(optionLabel('languageCert', 'cet6', 'zh-CN')).toBe('英语六级');
    expect(optionLabel('gender', 'male', 'en-AU')).toBe('Male');
    expect(optionLabel('yesNo', 'yes', 'zh-CN')).toBe('是');
    expect(optionLabel('degree', 'nothing', 'zh-CN')).toBe('nothing');
    expect(optionLabel(null, 'x', 'zh-CN')).toBe('x');
  });
});

describe('toIntent', () => {
  it('text, longtext and numbers become text', () => {
    expect(intent('contact.email', 'a@b.c', control('text'))).toEqual({ kind: 'text', text: 'a@b.c' });
    expect(intent('education.courses', 'Algorithms', control('textarea'))).toEqual({ kind: 'text', text: 'Algorithms' });
    expect(intent('basics.height', 172, control('text'))).toEqual({ kind: 'text', text: '172' });
    expect(intent('misc.selfIntroduction', 'hi', control('richtext'))).toEqual({ kind: 'text', text: 'hi' });
  });

  it('dates: month inputs YYYY-MM, day pickers keep or default the day', () => {
    const month = control('date', { inputType: 'month', dateGranularity: 'month' });
    expect(intent('education.startDate', '2020-09', month)).toEqual({ kind: 'date', display: '2020-09', year: 2020, month: 9 });
    const nativeDate = control('date', { inputType: 'date', dateGranularity: 'day' });
    expect(intent('workRights.visaExpiry', '2028-08-31', nativeDate)).toEqual({ kind: 'date', display: '2028-08-31', year: 2028, month: 8, day: 31 });
    // month-only data on input[type=date] → first of the month
    expect(intent('jobIntention.availableFrom', '2026-07', nativeDate)).toEqual({ kind: 'date', display: '2026-07-01', year: 2026, month: 7, day: 1 });
    // day data on a month picker: no day
    expect(intent('basics.birthDate', '2002-03-15', month)).toEqual({ kind: 'date', display: '2002-03', year: 2002, month: 3 });
    const year = control('date', { dateGranularity: 'year' });
    expect(intent('basics.birthDate', '2002-03-15', year)).toMatchObject({ display: '2002', year: 2002 });
    // a plain text box gets the stored string; a select cannot take a date
    expect(intent('education.endDate', '2024-06', control('text'))).toEqual({ kind: 'text', text: '2024-06' });
    expect(intent('education.endDate', '2024-06', control('select'))).toBeNull();
    expect(intent('education.endDate', 'soon', month)).toBeNull();
  });

  it('enum on a select/radio → choice resolved with matchOption', () => {
    const degrees = control('select', { options: opts('Select', 'Bachelor', 'Master', 'Doctorate', 'Diploma') });
    const i = intent('education.degree', 'master', degrees, 'en-AU');
    expect(i).toMatchObject({ kind: 'choice', display: 'Master', query: 'Master' });
    expect(picked(i, degrees.options!)).toBe('Master');
    // zh synonyms: 本科 / 硕士研究生 / 博士研究生 resolve by code
    expect(picked(intent('education.degree', 'master', control('select')), opts('本科', '硕士研究生', '博士研究生'))).toBe('硕士研究生');
    expect(picked(intent('education.degree', 'bachelor', control('select')), opts('学士', '硕士', '博士'))).toBe('学士');
    expect(picked(intent('education.degree', 'phd', control('select')), opts('学士', '硕士', '博士'))).toBe('博士');
    expect(picked(intent('basics.gender', 'female', control('radio')), opts('男', '女'))).toBe('女');
  });

  it('enum on a text control → the locale label as text', () => {
    expect(intent('family.relationship', 'father', control('text'))).toEqual({ kind: 'text', text: '父亲' });
    expect(intent('family.relationship', 'mother', control('text'), 'en-AU')).toEqual({ kind: 'text', text: 'Mother' });
    expect(intent('basics.politicalStatus', 'league_member', control('text'))).toEqual({ kind: 'text', text: '共青团员' });
    expect(intent('education.degree', 'master', control('date'))).toBeNull();
  });

  it('bool: check for a single checkbox, yes/no choice for radios and selects', () => {
    expect(intent('work.current', true, control('checkbox'))).toEqual({ kind: 'check', checked: true });
    expect(intent('education.current', false, control('checkbox'))).toEqual({ kind: 'check', checked: false });
    const yn = control('radio', { options: opts('是', '否') });
    expect(picked(intent('jobIntention.acceptAdjustment', true, yn), yn.options!)).toBe('是');
    const en2 = control('radio', { options: opts('Yes', 'No') });
    expect(picked(intent('workRights.requiresSponsorship', false, en2, 'en-AU'), en2.options!)).toBe('No');
    // a single checkbox cannot hold a non-bool key; a text box gets the label
    expect(intent('education.school', 'X', control('checkbox'))).toBeNull();
    expect(intent('jobIntention.acceptRelocation', true, control('text'))).toEqual({ kind: 'text', text: '是' });
  });

  it('region on a search box: the rest of the address tells places of one name apart', () => {
    const region = { country: 'Australia', province: 'QLD', city: 'Brisbane' };
    const pick = (...labels: string[]) => picked(intent('basics.currentLocation', region, control('select'), 'en-AU'), opts(...labels));
    expect(pick('Brisbane, Queensland, Australia', 'Brisbane, California, United States')).toBe('Brisbane, Queensland, Australia');
    expect(pick('Brisbane, QLD, Australia', 'Brisbane, WA, Australia')).toBe('Brisbane, QLD, Australia');
    expect(pick('Brisbane QLD, Australia', 'Melbourne VIC, Australia')).toBe('Brisbane QLD, Australia');
    expect(pick('Brisbane QLD')).toBe('Brisbane QLD');
    expect(pick('Brisbane')).toBe('Brisbane');
    expect(pick('Brisbane, QLD, Australia', 'Brisbane, QLD 4000, Australia')).toBe('ambiguous');
    // Places elsewhere are not this place, even when one is all the search found.
    expect(pick('Brisbane, Ontario, Canada', 'Brisbane, California, United States')).toBe('none');
    expect(pick('Brisbane CA, United States')).toBe('none');
    // A longer name is another place.
    expect(pick('Brisbane City QLD, Australia')).toBe('none');
    expect(pick('Sydney NSW, Australia')).toBe('none');
  });

  it('region on a search box: rows a search service wrote in Chinese, for a browser set to Chinese', () => {
    const region = { country: 'Australia', province: 'ACT', city: 'Canberra' };
    const pick = (...labels: string[]) => picked(intent('basics.currentLocation', region, control('select'), 'en-AU'), opts(...labels));
    // Google Places in Traditional Chinese: the place as typed, then state and country with no comma.
    expect(pick('Canberra 澳大利亞首都特區澳洲')).toBe('Canberra 澳大利亞首都特區澳洲');
    expect(pick('Canberra 澳大利亚首都领地澳大利亚')).toBe('Canberra 澳大利亚首都领地澳大利亚');
    // A longer name is another place; another country or state is not this one.
    expect(pick('Canberra Hospital 澳大利亞首都特區澳洲')).toBe('none');
    expect(pick('Canberra 美國')).toBe('none');
    expect(pick('Canberra 新南威爾斯州澳洲')).toBe('none');
    expect(pick('Canberra 新南威爾斯州澳洲', 'Canberra 澳大利亞首都特區澳洲')).toBe('Canberra 澳大利亞首都特區澳洲');
  });

  it('region in a text box: the format a question gives in brackets says how far down to write', () => {
    const region = { province: '广东省', city: '深圳市', district: '南山区' };
    const text = (askedAs?: string) => toIntent(def('basics.currentLocation'), region, control('text'), 'zh-CN', askedAs ? { askedAs } : {});
    expect(text('目前所在地（填写格式：XX省XX市）')).toEqual({ kind: 'text', text: '广东省深圳市' });
    expect(text('现居住地（格式：xx省）')).toEqual({ kind: 'text', text: '广东省' });
    expect(text('现居住地（格式：省市区）')).toEqual({ kind: 'text', text: '广东省深圳市南山区' });
    expect(text('目前所在地')).toEqual({ kind: 'text', text: '广东省深圳市南山区' });
  });

  it('region on a list without the place: "Other" when no level of the address is on it either', () => {
    const region = { country: 'Australia', province: 'ACT', city: 'Canberra' };
    const pick = (...labels: string[]) => picked(intent('basics.currentLocation', region, control('select'), 'en-AU'), opts(...labels));
    const cities = ['Sydney', 'Melbourne', 'Brisbane', 'Perth', 'Adelaide', 'Gold Coast', 'Geelong'];
    // The Breezy list of where you are based.
    expect(pick('? undefined:undefined ?', ...cities, 'Other')).toBe('Other');
    expect(pick(...cities, 'Other (please specify)')).toBe('Other (please specify)');
    expect(pick('请选择', '北京', '上海', '其他')).toBe('其他');
    // The place itself, or a wider level of it, beats "Other".
    expect(pick(...cities, 'Canberra', 'Other')).toBe('Canberra');
    expect(pick('NSW', 'VIC', 'ACT', 'Other')).toBe('none');
    // Never a guess: several places that might be it, no "Other", or two of them.
    expect(pick('Canberra, ACT, Australia', 'Canberra, ACT 2600, Australia', 'Other')).toBe('ambiguous');
    expect(pick(...cities)).toBe('none');
    expect(pick(...cities, 'Other', 'Others')).toBe('none');
  });

  it('only a place falls back to "Other"', () => {
    expect(picked(intent('basics.gender', 'male', control('select'), 'en-AU'), opts('Female', 'Other'))).toBe('none');
  });

  describe('a gender question that lets you decline', () => {
    const answer = (genderAnswer: 'prefer_not_to_say' | 'from_resume', c: Control, ...labels: string[]) =>
      picked(toIntent(def('basics.gender'), 'male', c, 'en-AU', { genderAnswer }), opts(...labels));
    const declinable = ['Male', 'Female', 'Prefer not to say'];

    it('declines when that is the chosen answer', () => {
      expect(answer('prefer_not_to_say', control('select'), ...declinable)).toBe('Prefer not to say');
      expect(answer('prefer_not_to_say', control('radio'), ...declinable)).toBe('Prefer not to say');
    });

    it('answers from the resume when that is the chosen answer', () => {
      expect(answer('from_resume', control('select'), ...declinable)).toBe('Male');
    });

    it('answers from the resume when the question offers no way to decline', () => {
      expect(answer('prefer_not_to_say', control('select'), 'Male', 'Female')).toBe('Male');
      expect(answer('prefer_not_to_say', control('select'), '男', '女')).toBe('男');
    });

    it.each([
      'Decline to self-identify', "I don't wish to answer", 'Prefer not to disclose', 'Decline to state',
      'Do not wish to disclose', 'Prefer not to respond', '不愿透露', '保密', '不便透露', '不方便透露', '不透露', '不想透露',
      '拒绝回答', '不愿回答', '不愿说明',
    ])(
      'reads "%s" as declining',
      (decline) => {
        expect(answer('prefer_not_to_say', control('select'), 'Male', 'Female', decline)).toBe(decline);
      },
    );

    it('does not pick between two ways of declining', () => {
      expect(answer('prefer_not_to_say', control('select'), 'Male', 'Prefer not to say', 'Decline to self-identify')).toBe('ambiguous');
    });

    it('declines in a checkbox group too', () => {
      const c = control('checkbox', { multiple: true, options: opts(...declinable) });
      const i = toIntent(def('basics.gender'), 'male', c, 'en-AU', { genderAnswer: 'prefer_not_to_say' });
      if (i?.kind !== 'multi') throw new Error(`not a multi: ${JSON.stringify(i)}`);
      const m = i.items[0]!.match(opts(...declinable));
      expect(m.status === 'matched' && declinable[m.index]).toBe('Prefer not to say');
    });

    it('searches for the way to decline, not for the answer it is keeping back', () => {
      const i = toIntent(def('basics.gender'), 'male', control('select'), 'en-AU', { genderAnswer: 'prefer_not_to_say' });
      expect(i).toMatchObject({ kind: 'choice', query: 'Prefer not to say' });
    });

    it('says what it will write when the options are known', () => {
      const c = control('select', { options: opts(...declinable) });
      const i = toIntent(def('basics.gender'), 'male', c, 'en-AU', { genderAnswer: 'prefer_not_to_say' });
      expect(i).toMatchObject({ kind: 'choice', display: 'Prefer not to say' });
    });

    it('leaves other questions alone', () => {
      const c = control('select');
      const i = toIntent(def('basics.maritalStatus'), 'single', c, 'en-AU', { genderAnswer: 'prefer_not_to_say' });
      expect(picked(i, opts('Single', 'Married', 'Prefer not to say'))).toBe('Single');
    });
  });

  describe('a place that does not fit the address', () => {
    const place = (home: Region, name: string, ...labels: string[]) =>
      picked(toIntent(def('contact.addressCity'), name, control('select'), 'en-AU', { home }), opts(...labels));
    const au = (province: string, city: string): Region => ({ country: 'Australia', province, city });

    it('is refused when it names another state of the same country', () => {
      expect(place(au('VIC', 'Richmond'), 'Richmond', 'Richmond, New South Wales, AUS')).toBe('none');
      expect(place(au('WA', 'Perth'), 'Perth', 'Perth, Tasmania, AUS')).toBe('none');
      expect(place(au('VIC', 'Richmond'), 'Richmond', 'Richmond, NSW, Australia')).toBe('none');
      expect(place(au('VIC', 'Richmond'), 'Richmond', 'Richmond, New South Wales, AUS', 'Richmond, Victoria, AUS')).toBe('Richmond, Victoria, AUS');
    });

    it('is not refused because the name of the town looks like a state', () => {
      expect(place(au('WA', 'Victoria Park'), 'Victoria Park', 'Victoria Park, WA, AUS')).toBe('Victoria Park, WA, AUS');
    });

    it('is refused when it only starts the same', () => {
      expect(place(au('NSW', 'Newcastle'), 'Newcastle', 'Newcastle West, IE')).toBe('none');
      expect(place(au('VIC', 'Melbourne'), 'Melbourne', 'Melbourne Beach, FL')).toBe('none');
    });

    it('is taken from a plain list by its exact name', () => {
      expect(place(au('QLD', 'Brisbane'), 'Brisbane', 'Sydney', 'Brisbane')).toBe('Brisbane');
    });

    it('does not read Australian state short forms into another country', () => {
      const home: Region = { country: 'United States', province: 'WA', city: 'Albany' };
      expect(place(home, 'Albany', 'Albany, Western Australia')).toBe('none');
      expect(place(home, 'Albany', 'Albany, WA, USA')).toBe('Albany, WA, USA');
    });

    it('is not guessed at when there is no country or state to check it against', () => {
      expect(place({ city: 'Brisbane' } as Region, 'Brisbane', 'Brisbane, CA, USA')).toBe('ambiguous');
    });
  });

  describe('a phone code on a pick list', () => {
    const code = (raw: string, country: string, ...labels: string[]) =>
      picked(toIntent(def('contact.phoneCountryCode'), raw, control('select'), 'en-AU', { home: { country } as Region }), opts(...labels));
    const shared = ['Australia +61', 'Christmas Island +61', 'Cocos (Keeling) Islands +61', 'New Zealand +64'];

    it('takes the one code that fits', () => {
      expect(code('+64', 'Australia', ...shared)).toBe('New Zealand +64');
    });

    it('lets the country of the address settle a code several places share', () => {
      expect(code('+61', 'Australia', ...shared)).toBe('Australia +61');
      expect(code('+1', 'Canada', 'United States +1', 'Canada +1')).toBe('Canada +1');
      expect(code('+61', 'Australia', '+61 (Christmas Island)', '+61 (Australia)', '+64 (New Zealand)')).toBe('+61 (Australia)');
    });

    it('asks when the address is in another country, and takes the main one when there is no address', () => {
      expect(code('+61', 'New Zealand', ...shared)).toBe('ambiguous');
      expect(code('+61', '', ...shared)).toBe('Australia +61');
    });

    it('takes nothing when no option has the code', () => {
      expect(code('+86', 'China', ...shared)).toBe('none');
    });
  });

  describe('a state on a pick list', () => {
    const state = (home: Region, ...labels: string[]) =>
      picked(toIntent(def('contact.addressProvince'), home.province!, control('select'), 'en-AU', { home }), opts(...labels));
    const qld: Region = { country: 'Australia', province: 'QLD', city: 'Brisbane' };

    it('takes the name spelled out', () => {
      expect(state(qld, 'Select One', 'New South Wales', 'Queensland', 'Victoria')).toBe('Queensland');
    });

    it('takes the short form when that is what the list has', () => {
      expect(state(qld, 'NSW', 'QLD')).toBe('QLD');
    });

    it('takes nothing else', () => {
      expect(state(qld, 'New South Wales', 'Victoria')).toBe('none');
    });

    it('does not spell out a short form from another country', () => {
      expect(state({ country: 'United States', province: 'WA', city: 'Seattle' }, 'Western Australia', 'Oregon')).toBe('none');
    });
  });

  it('knows a country or state by its other spellings', () => {
    const home = { country: 'Australia', province: 'QLD', city: 'Brisbane' };
    const city = (...labels: string[]) =>
      picked(toIntent(def('contact.addressCity'), 'Brisbane', control('select'), 'en-AU', { home }), labels.map((label) => ({ label })));
    expect(city('Brisbane, Queensland, AUS', 'Brisbane, CA, USA', 'Brisbane, IL, USA', 'Brisbane, Erin, ON, CAN')).toBe('Brisbane, Queensland, AUS');
    expect(city('Brisbane, CA, USA', 'Brisbane, IL, USA')).toBe('none');
    // A state short for another one elsewhere is not enough: the country still decides.
    const perth = { country: 'Australia', province: 'WA', city: 'Perth' };
    const west = (...labels: string[]) =>
      picked(toIntent(def('contact.addressCity'), 'Perth', control('select'), 'en-AU', { home: perth }), labels.map((label) => ({ label })));
    expect(west('Perth, Western Australia, AUS', 'Perth, WA, USA')).toBe('Perth, Western Australia, AUS');
    expect(west('Perth, WA, USA')).toBe('none');
  });

  it('a city on a search box goes by the home address too', () => {
    const home = { country: 'Australia', province: 'QLD', city: 'Brisbane' };
    const city = (...labels: string[]) => picked(toIntent(def('contact.addressCity'), 'Brisbane', control('select'), 'en-AU', { home }), opts(...labels));
    expect(city('Brisbane QLD, Australia', 'Melbourne VIC, Australia')).toBe('Brisbane QLD, Australia');
    expect(city('Brisbane CA, United States')).toBe('none');
  });

  it('region: cascade path, joined text per locale, choice on a select', () => {
    const region = { province: '浙江省', city: '杭州市', district: '西湖区' };
    expect(intent('basics.household', region, control('cascader'))).toEqual({
      kind: 'cascade', display: '浙江省杭州市西湖区', path: ['浙江省', '杭州市', '西湖区'],
    });
    expect(intent('basics.nativePlace', { province: '浙江省', city: '杭州市' }, control('cascader'))).toMatchObject({ path: ['浙江省', '杭州市'] });
    expect(intent('basics.household', region, control('text'))).toEqual({ kind: 'text', text: '浙江省杭州市西湖区' });
    expect(intent('basics.currentLocation', { city: 'Brisbane', province: 'QLD' }, control('text'), 'en-AU')).toEqual({ kind: 'text', text: 'Brisbane, QLD' });
    expect(picked(intent('basics.household', region, control('select')), opts('杭州市', '西湖区'))).toBe('西湖区');
    expect(intent('basics.household', { country: 'Australia' }, control('cascader'))).toMatchObject({ path: ['Australia'] });
  });

  it('region on a list: the wider levels of the address go with it, narrowest first', () => {
    const region = { province: '四川省', city: '成都市', district: '武侯区' };
    const asked = intent('basics.nativePlace', region, control('select'));
    if (asked?.kind !== 'choice') throw new Error('expected a choice');
    expect(asked.query).toBe('武侯区');
    expect(asked.wider?.map((w) => w.query)).toEqual(['成都市', '四川省']);
    expect(intent('basics.nativePlace', { city: '成都市' }, control('select'))).not.toHaveProperty('wider');
  });

  it('region on a list: what the page already shows counts when it is one of the levels and nothing else', () => {
    const holdsFor = (region: Record<string, string>) => {
      const asked = intent('basics.nativePlace', region, control('select'));
      if (asked?.kind !== 'choice') throw new Error('expected a choice');
      return (label: string) =>
        [asked, ...(asked.wider ?? [])].some((level) => {
          const m = level.match([{ label }]);
          return m.status === 'matched' && m.confidence >= 0.9;
        });
    };
    // A province and a city of the same name: 吉林 is either.
    const holds = holdsFor({ province: '吉林省', city: '吉林市' });
    for (const same of ['吉林', '吉林省', '吉林市']) expect(holds(same), same).toBe(true);
    for (const other of ['长春市', '辽宁', '堪培拉', '吉林大学', '吉林市第一中学']) expect(holds(other), other).toBe(false);
    // A district is itself with its 区, not a bare word.
    const district = holdsFor({ province: '四川省', city: '成都市', district: '武侯区' });
    for (const same of ['四川', '四川省', '成都市', '武侯区']) expect(district(same), same).toBe(true);
    for (const other of ['绵阳市', '辽宁', '四川大学', '成都市第一中学', '武侯']) expect(district(other), other).toBe(false);
  });

  describe('region on a list: a place is not another place of the same first words', () => {
    const levelsPick = (region: Record<string, string>, ...labels: string[]) => {
      const asked = intent('basics.nativePlace', region, control('select'));
      if (asked?.kind !== 'choice') throw new Error('expected a choice');
      const options = labels.map((label) => ({ label }));
      for (const level of [asked, ...(asked.wider ?? [])]) {
        const m = level.match(options);
        if (m.status === 'matched') return options[m.index]!.label;
        if (m.status === 'ambiguous') return 'ambiguous';
      }
      return 'none';
    };

    it.each([
      // A province is not the city that shares its name, nor a district the city or province that shares its.
      [{ province: '吉林省', city: '通化市' }, ['长春市', '吉林市'], 'none'],
      [{ province: '吉林省', city: '通化市' }, ['吉林市'], 'none'],
      [{ province: '北京市', district: '朝阳区' }, ['朝阳市', '沈阳市'], 'none'],
      [{ province: '吉林省', city: '辽源市', district: '西安区' }, ['西安市', '沈阳市'], 'none'],
      [{ province: '天津市', city: '天津市', district: '河北区' }, ['河北', '山东'], 'none'],
      [{ province: '天津市', city: '天津市', district: '河北区' }, ['河北', '天津', '北京'], '天津'],
      [{ province: '吉林', city: '通化' }, ['吉林市'], 'none'],
      [{ province: '吉林省', city: '吉林市' }, ['吉林市第一中学'], 'none'],
    ])('%j on %j is %s', (region, labels, want) => {
      expect(levelsPick(region, ...labels)).toBe(want);
    });

    it.each([
      [{ province: '吉林省', city: '通化市' }, ['吉林', '辽宁'], '吉林'],
      [{ province: '吉林省', city: '通化市' }, ['吉林省', '辽宁省'], '吉林省'],
      [{ province: '吉林', city: '吉林' }, ['吉林省', '吉林市'], '吉林市'],
      [{ province: '四川省', city: '成都市', district: '武侯' }, ['锦江区', '武侯区'], '武侯区'],
      [{ province: '北京', city: '北京' }, ['北京市', '上海市'], '北京市'],
      [{ province: '广西壮族自治区', city: '南宁市' }, ['广西', '广东'], '广西'],
      [{ province: '吉林省', city: '长春市' }, ['吉林省长春市'], '吉林省长春市'],
      [{ province: '吉林省', city: '长春市' }, ['吉林/长春'], '吉林/长春'],
    ])('%j on %j is %s', (region, labels, want) => {
      expect(levelsPick(region, ...labels)).toBe(want);
    });

    it('never takes a disabled option or a placeholder', () => {
      const asked = intent('basics.nativePlace', { province: '吉林省', city: '吉林市' }, control('select'));
      if (asked?.kind !== 'choice') throw new Error('expected a choice');
      const wider = asked.wider![0]!;
      expect(wider.match([{ label: '吉林', disabled: true }, { label: '辽宁' }]).status).toBe('none');
      expect(asked.match([{ label: '吉林市', disabled: true }, { label: '辽宁' }]).status).toBe('none');
    });
  });

  it('list: multi for a multiple select, first item otherwise', () => {
    const multi = intent('jobIntention.cities', ['深圳', '杭州'], control('select', { multiple: true }));
    expect(multi).toMatchObject({ kind: 'multi', display: '深圳、杭州' });
    if (multi?.kind !== 'multi') throw new Error('multi expected');
    const options = opts('北京', '上海', '深圳', '杭州');
    expect(multi.items.map((it) => options[(it.match(options) as { index: number }).index]!.label)).toEqual(['深圳', '杭州']);
    const single = control('select', { options: opts('Sydney', 'Brisbane') });
    expect(picked(intent('jobIntention.cities', ['Brisbane', 'Perth'], single), single.options!)).toBe('Brisbane');
    expect(intent('jobIntention.positions', ['后端开发工程师', '前端'], control('text'))).toEqual({ kind: 'text', text: '后端开发工程师' });
  });

  it('list on a single select: the next city in the resume when the first is not offered', () => {
    const single = control('select', { options: opts('北京', '杭州') });
    const asked = intent('jobIntention.cities', ['上海', '北京', '杭州'], single);
    if (asked?.kind !== 'choice') throw new Error('choice expected');
    expect(asked.match(single.options!).status).toBe('none');
    // In the order written: the first one the job offers.
    const next = (asked.fallbacks ?? []).map((w) => w.match(single.options!)).find((m) => m.status === 'matched');
    expect(single.options![(next as { index: number }).index]!.label).toBe('北京');
    expect(asked.fallbacks?.map((w) => w.query)).toEqual(['北京', '杭州']);
    // Other answers, not wider levels of this one: a driver that walks a place down its levels must not walk these.
    expect(asked).not.toHaveProperty('wider');
    // One city: nothing to fall back on.
    const one = intent('jobIntention.cities', ['北京'], single);
    expect(one).toMatchObject({ kind: 'choice', query: '北京' });
    expect(one).not.toHaveProperty('fallbacks');
  });

  it('text keys on a select use the dictionary domain when one exists', () => {
    // plain text key → matchOption without domain
    const states = control('select', { options: opts('Select', 'NSW', 'QLD') });
    expect(picked(intent('contact.addressProvince', 'QLD', states, 'en-AU'), states.options!)).toBe('QLD');
    // languages.certificate has no enumDomain in the catalogue → languageCert
    const certs = opts('CET-4', 'CET-6', '专业四级', '无');
    expect(picked(intent('languages.certificate', 'CET-6', control('select')), certs)).toBe('CET-6');
    expect(picked(intent('languages.certificate', '六级', control('select')), certs)).toBe('CET-6');
    expect(intent('languages.certificate', 'CET-6', control('text'))).toEqual({ kind: 'text', text: 'CET-6' });
    // pronouns
    const pronouns = opts('Select', 'He/him', 'She/her', 'They/them');
    expect(picked(intent('basics.pronouns', 'he/him', control('select')), pronouns)).toBe('He/him');
  });

  it('phone country code on a select matches by dial code', () => {
    const codes = opts('Select', 'Australia (+61)', 'China (+86)', 'Canada (+1)');
    expect(picked(intent('contact.phoneCountryCode', '+61', control('select')), codes)).toBe('Australia (+61)');
    expect(picked(intent('contact.phoneCountryCode', '+86', control('select')), opts('+86', '+852', '+61'))).toBe('+86');
  });

  it('a value with no matching option reports none, never a guess', () => {
    const i = intent('jobIntention.cities', ['Brisbane'], control('select'));
    expect(i?.kind === 'choice' && i.match(opts('Sydney', 'Melbourne', 'Perth')).status).toBe('none');
  });

  it('files need the run payload; a file key only fits a file control', () => {
    const file: FileData = { name: 'cv.pdf', type: 'application/pdf', dataUrl: 'data:,' };
    expect(intent('attachments.resume', 'sample-resume-zh', control('file'), 'zh-CN', { 'sample-resume-zh': file })).toEqual({ kind: 'file', file });
    expect(intent('attachments.resume', 'missing', control('file'), 'zh-CN', {})).toBeNull();
    expect(intent('attachments.resume', 'sample-resume-zh', control('text'), 'zh-CN', { 'sample-resume-zh': file })).toBeNull();
    expect(intent('contact.email', 'a@b.c', control('file'))).toBeNull();
  });
});
