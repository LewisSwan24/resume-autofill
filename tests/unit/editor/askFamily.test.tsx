import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import { familyAsked, familyMessage, familyToAsk, readFamilyReply, withFamily, type FamilyAnswer } from '../../../src/editor/askFamily';
import { createResume, newEntry } from '../../../src/editor';
import { setLanguage } from '../../../src/i18n';
import type { FamilyMember, Resume } from '../../../src/schema';
import { FamilyAsk } from '../../../src/ui/FamilyAsk';

const empty = createResume({ title: 'a', locale: 'zh-CN', id: 'r1' });
const withPeople = (...people: Partial<FamilyMember>[]): Resume => ({ ...empty, family: people.map((p, i) => ({ ...(newEntry('family') as FamilyMember), id: `m${i}`, ...p })) });
const ASKED = familyAsked(['family.name', 'family.employerAndPosition', 'family.age', 'family.phone', 'family.relationship', 'basics.familyName', null]);
const short = (answers: readonly FamilyAnswer[]) => answers.map((a) => `${a.person.who.zh}.${a.field}=${a.value}`);

describe('what is asked, and of whom', () => {
  it('only what the form asks and the resume lacks', () => {
    expect(ASKED).toEqual(['name', 'birthDate', 'employer', 'position', 'phone']);
    const resume = withPeople({ relationship: 'father', name: '甲', employer: '青禾厂', birthDate: '1968-05' }, { relationship: 'mother', name: '乙', employer: 'x', position: 'x', phone: '1', birthDate: '1970-01' });
    expect(familyToAsk(resume, ASKED).map((p) => [p.who.zh, p.fields])).toEqual([['爸爸', ['position', 'phone']]]);
  });
  it('both parents when the resume has nobody, and nobody when the form does not ask', () => {
    expect(familyToAsk(empty, familyAsked(['family.employer'])).map((p) => [p.who.zh, p.fields])).toEqual([['爸爸', ['name', 'employer']], ['妈妈', ['name', 'employer']]]);
    expect(familyToAsk(empty, familyAsked(['basics.phone', 'emergencyContact.phone', 'family.relationship']))).toEqual([]);
  });
  it('tells two of one kind apart by name, and leaves out whoever has neither', () => {
    const resume = withPeople({ relationship: 'sibling', name: '丙' }, { relationship: 'sibling', name: '丁' }, { relationship: 'other', name: '' });
    const who = familyToAsk(resume, ['phone']).map((p) => p.who.zh);
    expect(who).toHaveLength(2);
    expect(who[0]).toContain('丙');
    expect(who[1]).toContain('丁');
  });
});

describe('the reply', () => {
  const people = familyToAsk(empty, ASKED);
  it('reads the message filled in, in either language and with other words for a line', () => {
    const sent = familyMessage(people, 'zh', '麻烦填一下');
    expect(sent).toContain('爸爸\n姓名：\n出生年月：\n工作单位：\n职务：\n电话：');
    const back = '麻烦填一下\n\n爸爸\n姓名：甲某\n出生年月：1968年5月\n单位：青禾机械厂\n职务：钳工\n手机号：138 0000 0001\n\n母亲：\n姓名: 乙某\n生日：1970.11.2\n职业：不知道\n电话：';
    const { answers, unread, nameless } = readFamilyReply(back, people, 'zh');
    expect(short(answers)).toEqual(['爸爸.name=甲某', '爸爸.birthDate=1968-05', '爸爸.employer=青禾机械厂', '爸爸.position=钳工', '爸爸.phone=138 0000 0001', '妈妈.name=乙某', '妈妈.birthDate=1970-11']);
    expect([unread, nameless]).toEqual([[], []]);
    expect(short(readFamilyReply('Dad\nName: Kia\nMonth and year of birth: May 1968\nJob title: Fitter', people, 'en').answers)).toEqual(['爸爸.name=Kia', '爸爸.birthDate=1968-05', '爸爸.position=Fitter']);
  });
  it('does not guess whose a line is, nor what a loose sentence means', () => {
    const { answers, unread } = readFamilyReply('姓名：甲某\n你爸在机械厂上班\n爸爸\n姓名：甲某\n他五八年生的\n出生年月：农历五月\n电话：打微信', people, 'zh');
    expect(short(answers)).toEqual(['爸爸.name=甲某']);
    expect(unread).toEqual(['姓名：甲某', '他五八年生的', '出生年月：农历五月', '电话：打微信']);
  });
  it('gives nobody what was said of somebody else', () => {
    const mother = people.slice(1);
    const read = (text: string, of = mother) => readFamilyReply(text, of, 'zh');
    // Asked about the mother only.
    expect(read('爸爸\n电话：13900000001')).toMatchObject({ answers: [], unread: ['爸爸', '电话：13900000001'] });
    expect(short(read('妈妈\n姓名：乙某\n爸爸：甲某\n电话：13900000001').answers)).toEqual(['妈妈.name=乙某']);
    expect(short(read('妈妈\n姓名：乙某\n你舅舅\n电话：13900000001', people).answers)).toEqual(['妈妈.name=乙某']);
    expect(short(read('妈妈\n姓名：乙某\n籍贯：不填\n电话：13900000001').answers)).toEqual(['妈妈.name=乙某', '妈妈.phone=13900000001']);
  });
  it('does not take two answers on one line for one', () => {
    const { answers, unread } = readFamilyReply('妈妈\n姓名：乙某 电话：13900000001\n工作单位：青禾小学，职务：教师\n电话：13900000001 13900000002', people, 'zh');
    expect(answers).toEqual([]);
    expect(unread).toHaveLength(3);
  });
  it('takes neither of two answers to one question', () => {
    const { answers, unread } = readFamilyReply('爸爸\n姓名：甲某\n电话：13800000001\n电话：13800000002', people, 'zh');
    expect(short(answers)).toEqual(['爸爸.name=甲某']);
    expect(unread).toHaveLength(2);
  });
  it('holds back somebody new without a name', () => {
    const { answers, nameless } = readFamilyReply('妈妈\n工作单位：青禾小学', people, 'zh');
    expect(answers).toEqual([]);
    expect(nameless.map((p) => p.who.zh)).toEqual(['妈妈']);
  });
});

describe('withFamily', () => {
  it('fills empty places, adds who was not there, and changes nothing that is written', () => {
    const resume = withPeople({ relationship: 'father', name: '甲某', phone: '' });
    const people = familyToAsk(resume, ASKED);
    const { answers } = readFamilyReply('爸爸\n电话：13800000001\n职务：钳工', people, 'zh');
    // Written by hand in the meantime.
    const meanwhile = { ...resume, family: [{ ...resume.family[0]!, position: '工程师' }] };
    expect(withFamily(meanwhile, answers).family.map((m) => [m.name, m.phone, m.position])).toEqual([['甲某', '13800000001', '工程师']]);
    const added = withFamily(empty, readFamilyReply('妈妈\n姓名：乙某', familyToAsk(empty, ASKED), 'zh').answers);
    expect(added.family.map((m) => [m.relationship, m.name])).toEqual([['mother', '乙某']]);
    expect(withFamily(added, readFamilyReply('妈妈\n姓名：丙某', familyToAsk(empty, ASKED), 'zh').answers).family).toHaveLength(1);
  });
});

it('saves only after the reply was shown and the person says so', async () => {
  setLanguage('zh');
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  const onSave = vi.fn((_: readonly FamilyAnswer[]) => Promise.resolve(true));
  const classes = { box: '', note: '', row: '', button: '', primary: '', area: '', label: '', list: '', check: '' };
  await act(async () => root.render(<FamilyAsk keys={['family.employer', null]} resume={empty} onSave={onSave} after="filled" classes={classes} onSay={() => undefined} />));
  const press = (name: string) => act(async () => [...host.querySelectorAll('button')].find((b) => b.textContent?.startsWith(name))!.click());
  await press('整理成一段话');
  expect(host.querySelector('pre')!.textContent).toContain('妈妈\n姓名：\n工作单位：');
  await act(async () => {
    const area = host.querySelector('textarea')!;
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(area, '爸爸\n姓名：甲某\n工作单位：青禾厂');
    area.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await press('看看读到了什么');
  expect(host.textContent).toContain('爸爸 · 工作单位：青禾厂');
  expect(onSave).not.toHaveBeenCalled();
  await press('存进简历（2）');
  expect(short(onSave.mock.calls[0]![0])).toEqual(['爸爸.name=甲某', '爸爸.employer=青禾厂']);
  act(() => root.unmount());
  host.remove();
});
