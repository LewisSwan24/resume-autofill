// The page of short questions: add, change, delete with a way back, answer what forms asked. Nothing is noted unless switched on.
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { setLanguage } from '../../../src/i18n';
import { dropAsked, type AskedShort } from '../../../src/library/askedShort';
import type { CommonAnswer } from '../../../src/library/commonAnswers';
import { CommonAnswers } from '../../../src/ui/CommonAnswers';

const classes = { box: 'b', note: 'n', row: 'r', button: 'k', primary: 'p', field: 'f', label: 'l', input: 'i', list: 'u', item: 'e', check: 'c' };
let root: Root;
let list: CommonAnswer[] = [];
let asked: readonly AskedShort[] | null = null;

function Host({ first, waiting }: { first: CommonAnswer[]; waiting: readonly AskedShort[] | null }) {
  const [a, setA] = useState(first);
  const [q, setQ] = useState(waiting);
  list = a;
  asked = q;
  return <CommonAnswers profile={{ commonAnswers: a }} asked={q} onChange={setA} onAskedOn={(on) => setQ(on ? [] : null)} onDropAsked={(gone) => setQ((was) => was && dropAsked(was, gone))} classes={classes} />;
}
const show = (first: CommonAnswer[], waiting: readonly AskedShort[] | null = null) => act(() => root.render(<Host first={first} waiting={waiting} />));
const button = (name: string) => [...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent ?? '').includes(name))!;
const press = (name: string) => act(() => button(name).click());
const type = (label: string, value: string) =>
  act(() => {
    const el = document.getElementById([...document.querySelectorAll('label')].find((l) => l.textContent === label)!.htmlFor)!;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });

beforeEach(() => {
  setLanguage('zh');
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById('root')!);
});
afterEach(() => act(() => root.unmount()));

const one: CommonAnswer = { id: 'a', question: '能否接受倒班', answer: '可以', also: [], at: 1 };

it('adds a question, refuses one that is there already or belongs to one employer', () => {
  show([one]);
  press('加一题');
  type('问题', '能否接受倒班？');
  type('你的答案', '不可以');
  press('存好');
  expect(document.body.textContent).toContain('已经有这一题了');
  type('问题', '意向门店');
  press('存好');
  expect(document.body.textContent).toContain('只对一家有意义');
  expect(list).toEqual([one]);
  type('问题', '是否吸烟');
  press('存好');
  expect(list.map((a) => [a.question, a.answer])).toEqual([['是否吸烟', '不可以'], ['能否接受倒班', '可以']]);
});

it('changes, ticks and deletes, and brings back what was deleted', () => {
  show([one]);
  press('改「能否接受倒班」');
  type('你的答案', '不可以');
  press('存好');
  expect(list[0]).toMatchObject({ id: 'a', answer: '不可以' });
  expect(list[0]!.auto).toBeUndefined();
  act(() => document.querySelector<HTMLInputElement>('[aria-label*="就直接填"]')!.click());
  expect(list[0]!.auto).toBe(true);
  press('删除「能否接受倒班」');
  expect(list).toEqual([]);
  press('撤销');
  expect(list).toHaveLength(1);
});

it('answers what forms asked in one go; switching the notes off takes them away', () => {
  show([], [{ question: '是否吸烟', times: 1, at: 2 }, { question: '能否接受倒班', times: 3, at: 1 }, { question: '通勤时间多久', times: 1, at: 1 }]);
  type('能否接受倒班', '可以');
  type('是否吸烟', '否');
  press('存好答了的（2）');
  expect(list.map((a) => a.question).sort()).toEqual(['是否吸烟', '能否接受倒班'].sort());
  expect(asked?.map((q) => q.question)).toEqual(['通勤时间多久']);
  act(() => [...document.querySelectorAll('label')].find((l) => l.textContent?.includes('记下没答上'))!.querySelector('input')!.click());
  expect(asked).toBeNull();
});
