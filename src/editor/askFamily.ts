// What a form asks about the family and the resume does not have, as one message to send them, laid out so that the reply can
// be read back line by line. Only a line that says plainly whose it is and what it is counts; the rest is shown, not guessed.
// Nothing written in the resume is changed by it. Pure.
import { resolveCode } from '../dictionary';
import type { FieldKey } from '../engine/types';
import { findDate } from '../import/parse/dates';
import type { FamilyMember, Resume } from '../schema';
import { enumLabel } from './enumLabels';
import { newEntry } from './modules';

type Language = 'zh' | 'en';
export const FAMILY_FIELDS = ['name', 'birthDate', 'employer', 'position', 'phone', 'politicalStatus', 'education', 'address'] as const;
export type FamilyField = (typeof FAMILY_FIELDS)[number];
type Relationship = NonNullable<FamilyMember['relationship']>;

export interface FamilyPerson {
  id: string;
  /** Where the person stands in the resume; null for one it does not have. */
  index: number | null;
  relationship: Relationship | null;
  /** The heading of their part of the message. */
  who: Record<Language, string>;
  fields: FamilyField[];
}

const LABEL: Record<FamilyField, Record<Language, string>> = {
  name: { zh: '姓名', en: 'Name' },
  birthDate: { zh: '出生年月', en: 'Month and year of birth' },
  employer: { zh: '工作单位', en: 'Employer' },
  position: { zh: '职务', en: 'Job title' },
  phone: { zh: '电话', en: 'Phone' },
  politicalStatus: { zh: '政治面貌', en: 'Political status' },
  education: { zh: '学历', en: 'Education' },
  address: { zh: '住址', en: 'Address' },
};
/** The other ways people write the same line. */
const ALSO: Record<FamilyField, RegExp> = {
  name: /^(?:名字|full name)$/,
  birthDate: /^(?:出生日期|出生年月日|生日|date of birth|birthday|dob)$/,
  employer: /^(?:单位|公司|company|workplace)$/,
  position: /^(?:职位|职业|岗位|工作|position|occupation|job)$/,
  phone: /^(?:手机|手机号|手机号码|联系电话|电话号码|mobile|phone number)$/,
  politicalStatus: /^(?:党派)$/,
  education: /^(?:文化程度|最高学历)$/,
  address: /^(?:地址|家庭住址|现住址|home address)$/,
};
const CALLED: Partial<Record<Relationship, Record<Language, string>>> = { father: { zh: '爸爸', en: 'Dad' }, mother: { zh: '妈妈', en: 'Mum' } };
const ALSO_CALLED: Partial<Record<Relationship, RegExp>> = { father: /^(?:爸|父亲|老爸|father|dad|daddy)$/, mother: /^(?:妈|母亲|老妈|mother|mum|mom)$/ };

const written = (v: unknown): boolean => typeof v === 'string' && v.trim() !== '';
const key = (text: string): string => text.normalize('NFKC').toLowerCase().replace(/[\s*＊:：]+/g, ' ').trim();

/** What these boxes ask about someone in the family. Whose it is they never ask the family. */
export function familyAsked(keys: readonly (FieldKey | null | undefined)[]): FamilyField[] {
  const asked = new Set<FamilyField>();
  for (const k of keys) {
    if (k === 'family.employerAndPosition') asked.add('employer').add('position');
    else if (k === 'family.age') asked.add('birthDate');
    else if (k?.startsWith('family.')) {
      const field = k.slice(7) as FamilyField;
      if (FAMILY_FIELDS.includes(field)) asked.add(field);
    }
  }
  return FAMILY_FIELDS.filter((f) => asked.has(f));
}

/** The people in the resume with something missing; both parents when it has nobody. Who else there is, it does not ask. */
export function familyToAsk(resume: Resume, asked: readonly FamilyField[]): FamilyPerson[] {
  if (asked.length === 0) return [];
  if (resume.family.length === 0) return (['father', 'mother'] as const).map((r) => ({ id: r, index: null, relationship: r, who: CALLED[r]!, fields: [...new Set<FamilyField>(['name', ...asked])] }));
  const people = resume.family.map((m, index) => {
    const called = (language: Language) => (m.relationship && CALLED[m.relationship]?.[language]) || (m.relationship && m.relationship !== 'other' ? enumLabel('relationship', m.relationship, language) : '');
    const who = (language: Language) => called(language) || m.name.trim();
    return { id: m.id || String(index), index, relationship: m.relationship, who: { zh: who('zh'), en: who('en') }, fields: asked.filter((f) => !written(m[f])) };
  });
  // Two brothers: their names tell them apart. Somebody with neither a relation nor a name cannot be asked for.
  const twice = (p: FamilyPerson) => people.filter((x) => key(x.who.zh) === key(p.who.zh)).length > 1;
  const named = people.map((p) => {
    const name = resume.family[p.index]!.name.trim();
    return twice(p) ? { ...p, who: { zh: name && name !== p.who.zh ? `${p.who.zh} ${name}` : '', en: name && name !== p.who.en ? `${p.who.en} ${name}` : '' } } : p;
  });
  return named.filter((p) => p.fields.length > 0 && p.who.zh && p.who.en);
}

export function familyMessage(people: readonly FamilyPerson[], language: Language, lead: string): string {
  return [lead, ...people.map((p) => [p.who[language], ...p.fields.map((f) => `${LABEL[f][language]}${language === 'zh' ? '：' : ': '}`)].join('\n'))].join('\n\n');
}

export interface FamilyAnswer {
  person: FamilyPerson;
  field: FamilyField;
  value: string;
  shown: string;
}

export interface FamilyReply {
  answers: FamilyAnswer[];
  /** What does not say whose it is, or does not fit what was asked. */
  unread: string[];
  /** New to the resume, and the reply gives no name to put them under. */
  nameless: FamilyPerson[];
}

/** Somebody in the family, asked about or not. */
const KIN = /[爸妈父母爹娘哥弟姐妹兄嫂爷奶叔婶姑舅姨伯妻夫儿女]|配偶|外公|外婆|老公|老婆|爱人|\b(?:dad|mum|mom|father|mother|brother|sister|wife|husband|spouse|partner|son|daughter|uncle|aunt|grand\w+)\b/i;

const UNKNOWN = /^(?:不知道|不清楚|不记得|忘了|没有|无|不用填|保密|don'?t know|not sure|n\/?a|none|-+|—+|\?+|？+)[。.!！]?$/i;

function valueOf(field: FamilyField, text: string): string | null {
  switch (field) {
    case 'birthDate': {
      const [, year, month] = /^((?:19|20)\d{2})\s*[-/.年]\s*(\d{1,2})(?:\s*月|\s*[-/.月]\s*\d{1,2}\s*[日号]?)?$/.exec(text) ?? [];
      if (year) return +month! >= 1 && +month! <= 12 ? `${year}-${month!.padStart(2, '0')}` : null;
      const found = /[a-z]{3}/i.test(text) ? findDate(text) : null;
      return found && !found.monthGuessed && !found.rest.trim() ? found.value.slice(0, 7) : null;
    }
    case 'phone':
      return /^\+?[\d\s()-]+$/.test(text) && text.replace(/\D/g, '').length >= 7 && text.replace(/\D/g, '').length <= 15 ? text : null;
    case 'politicalStatus':
      return resolveCode('politicalStatus', text) ?? null;
    case 'education':
      return resolveCode('degree', text) ?? null;
    case 'name':
      return /^[\p{L}\p{M}·•.'’\- ]{1,60}$/u.test(text) ? text : null;
    default:
      // Two answers on one line: where the first ends is a guess.
      return [...text].length <= 120 && !/[:：]/.test(text) ? text : null;
  }
}

/** The reply, line by line. */
export function readFamilyReply(text: string, people: readonly FamilyPerson[], language: Language): FamilyReply {
  const found = new Map<string, FamilyAnswer | null>();
  const unread: string[] = [];
  const whose = (said: string): FamilyPerson | undefined => {
    const k = key(said);
    const exact = people.filter((p) => k === key(p.who.zh) || k === key(p.who.en));
    if (exact.length === 1) return exact[0];
    const close = people.filter((p) => p.relationship && ALSO_CALLED[p.relationship]?.test(k));
    return close.length === 1 ? close[0] : undefined;
  };
  let person = people.length === 1 ? people[0] : undefined;
  let named = people.length === 1;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const next = whose(line);
    if (next) {
      person = next;
      named = true;
      continue;
    }
    const [, said = '', given = ''] = /^([^:：]{1,40})[:：](.*)$/.exec(line) ?? [];
    const k = key(said);
    const field = FAMILY_FIELDS.find((f) => k !== '' && (k === key(LABEL[f].zh) || k === key(LABEL[f].en) || ALSO[f].test(k)));
    const answer = given.trim();
    if (field && (!answer || UNKNOWN.test(answer))) continue;
    // It may have gone on to somebody who was not asked about: what follows is nobody's until a name says whose.
    if (!field && (!said || KIN.test(said))) person = undefined;
    const value = field && person?.fields.includes(field) ? valueOf(field, answer) : null;
    if (!field || !person || value === null) {
      // The words of the message itself come back with a forwarded reply.
      if (field || named || /[:：]\s*\S/.test(line)) unread.push(line);
      continue;
    }
    const at = `${person.id}:${field}`;
    const before = found.get(at);
    if (before === null || (before && before.value !== value)) {
      // Said twice in two ways: which one holds is for the person to ask.
      unread.push(line);
      if (before) unread.push(`${LABEL[field][language]}: ${before.shown}`);
      found.set(at, null);
      continue;
    }
    const shown = field === 'politicalStatus' ? enumLabel('politicalStatus', value, language) : field === 'education' ? enumLabel('degree', value, language) : value;
    found.set(at, { person, field, value, shown });
  }
  const all = [...found.values()].filter((a): a is FamilyAnswer => a !== null);
  const nameless = people.filter((p) => p.index === null && all.some((a) => a.person.id === p.id) && !all.some((a) => a.person.id === p.id && a.field === 'name'));
  return { answers: all.filter((a) => !nameless.includes(a.person)), unread, nameless };
}

export const familyLabel = (field: FamilyField, language: Language): string => LABEL[field][language];

/** Into empty places only. Somebody the resume does not have is added, once there is a name. */
export function withFamily(resume: Resume, answers: readonly FamilyAnswer[]): Resume {
  const family = resume.family.map((m) => ({ ...m }));
  const added = new Map<string, FamilyMember>();
  for (const { person, field, value } of answers) {
    let member: FamilyMember | undefined;
    if (person.index !== null) {
      member = family.find((m) => m.id !== '' && m.id === person.id) ?? family[person.index];
      if (!member || member.relationship !== person.relationship) continue;
    } else {
      if (family.some((m) => m.relationship === person.relationship)) continue;
      member = added.get(person.id) ?? { ...(newEntry('family') as FamilyMember), relationship: person.relationship };
      added.set(person.id, member);
    }
    if (!written(member[field])) Object.assign(member, { [field]: value });
  }
  const whole = [...added.values()].filter((m) => written(m.name));
  return answers.length === 0 ? resume : { ...resume, family: [...family, ...whole] };
}
