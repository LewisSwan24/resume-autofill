// The rest of a form asked in one place: from a real fill of a made-up page, through the card, back into the page.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createFrameHandlers } from '../../../src/content/handlers';
import { idFor } from '../../../src/content/ids';
import { openQuestions, rowsToAsk } from '../../../src/editor/askOnce';
import { keepTyped, type TypedRow } from '../../../src/editor/typed';
import type { FieldReport } from '../../../src/engine/types';
import { setLanguage } from '../../../src/i18n';
import { createSampleFiles, createSampleProfile } from '../../../src/schema';
import { AskOnce } from '../../../src/ui/AskOnce';

const profile = createSampleProfile();
const zh = profile.resumes.find((r) => r.id === 'sample-zh')!;
const make = () => createFrameHandlers({ doc: document, idFor, discardOwnWrites: () => undefined, onIdle: () => undefined });
const at = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const PAGE = `<form>
  <div><label for="nm">姓名</label><input id="nm"></div>
  <div><label for="team">最想加入的小组</label><input id="team"></div>
  <div><label for="shift">能否接受夜班轮换安排</label><select id="shift"><option value="">请选择</option><option value="1">可以接受</option><option value="2">不能接受</option></select></div>
  <div><label for="visit">参观工厂的日期</label><input id="visit" type="date"></div>
  <div><label for="n1">紧急程度备注</label><input id="n1"></div>
  <div><label for="n2">紧急程度备注</label><input id="n2"></div>
  <div><label for="pw">登录密码</label><input id="pw" type="password"></div>
  <div><label for="code">短信验证码</label><input id="code"></div>
  <div><label for="up">作品压缩包上传</label><input id="up" type="file"></div>
</form><div id="card"></div>`;

let root: Root | null = null;
beforeEach(() => {
  setLanguage('zh');
  document.body.innerHTML = PAGE;
});
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = '';
});

const classes = { box: 'box', note: 'note', row: 'row', button: 'b', primary: 'p', field: 'f', label: 'l', input: 'i', area: 'a', link: 'k', list: 'u', check: 'c' };
const filled = async () => {
  const h = make();
  const report = await h.fill({ resume: zh, files: createSampleFiles() });
  const read = (asked: readonly { fieldId: string }[]) => Promise.resolve((h.read?.(asked.map((f) => f.fieldId), true) ?? []).map((v) => ({ ...v, frameId: 0 })));
  return { h, fields: report.fields, read };
};
const type = (el: Element, value: string) =>
  act(() => {
    const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value);
    el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
  });
const card = () => at('card');
const press = (text: string) => act(async () => void [...card().querySelectorAll('button')].find((b) => b.textContent?.includes(text))!.click());
const boxOf = (label: string) => at(([...card().querySelectorAll('label')].find((l) => l.textContent?.includes(label)) as HTMLLabelElement).htmlFor);

it('asks only for empty boxes it can take an answer for, and never for a password or a code', async () => {
  const { fields, read } = await filled();
  at<HTMLInputElement>('team').value = '已经自己写了';
  const { questions } = openQuestions(fields, await read(rowsToAsk(fields)));
  expect(questions.map((q) => [q.label, q.takes, q.nth])).toEqual([
    ['能否接受夜班轮换安排', 'list', null],
    ['参观工厂的日期', 'day', null],
    ['紧急程度备注', 'line', 1],
    ['紧急程度备注', 'line', 2],
  ]);
  expect(questions[0]!.options).toEqual(['可以接受', '不能接受']);
});

it('leaves out what the fill was unsure of, what it held back and what is personal', () => {
  const row = (over: Partial<FieldReport>): FieldReport => ({ fieldId: 'x', label: '期望薪资', fieldKey: null, section: null, outcome: 'no_data', confidence: 0, ...over });
  expect(rowsToAsk([row({ outcome: 'needs_review' }), row({ note: 'answer_held' }), row({ note: 'draft' }), row({ outcome: 'filled' }), row({ outcome: 'action_failed' }), row({ label: '登录密码' })])).toEqual([]);
  expect(rowsToAsk([row({})])).toHaveLength(1);
});

it('writes only the answered boxes, keeps nothing unasked, and saves only what is ticked', async () => {
  const { h, fields, read } = await filled();
  const keep = vi.fn((_rows: readonly TypedRow[]) => Promise.resolve(true));
  const say = vi.fn();
  root = createRoot(card());
  const fill = async (f: FieldReport, text: string) => (await h.apply({ fieldId: f.fieldId, text })).outcome === 'filled';
  await act(async () => root!.render(<AskOnce fields={fields} read={read} fill={fill} show={() => undefined} profile={() => Promise.resolve(profile)} resumeId="sample-zh" url="https://jobs.example.com/a" keep={keep} classes={classes} onSay={say} />));
  await press('一次答完');
  type(boxOf('最想加入的小组'), '海洋观测');
  type(boxOf('能否接受夜班轮换安排'), '不能接受');
  type(boxOf('参观工厂的日期'), '2027-03-09');
  type(boxOf('第 2 个'), '第二格的话');
  await press('填进网页（4）');

  expect(at<HTMLInputElement>('team').value).toBe('海洋观测');
  expect(at<HTMLSelectElement>('shift').value).toBe('2');
  expect(at<HTMLInputElement>('visit').value).toBe('2027-03-09');
  expect(at<HTMLInputElement>('n1').value).toBe('');
  expect(at<HTMLInputElement>('n2').value).toBe('第二格的话');
  expect(keep).not.toHaveBeenCalled();
  expect(card().textContent).toContain('勾选要留着');
  // Two boxes of one name: nothing says which of them the answer belongs to next time.
  expect([...card().querySelectorAll('li')].some((li) => li.textContent?.includes('紧急程度备注'))).toBe(false);

  // Nothing is ticked beforehand.
  expect([...card().querySelectorAll('li input')].some((i) => (i as HTMLInputElement).checked)).toBe(false);
  const shift = [...card().querySelectorAll('li')].find((li) => li.textContent?.includes('能否接受夜班轮换安排'))!;
  expect(card().querySelectorAll('li').length).toBeGreaterThan(1);
  await act(async () => shift.querySelector('input')!.click());
  await press('保存');
  const kept = keep.mock.calls[0]![0].map((r) => r.label);
  expect(kept).toEqual(['能否接受夜班轮换安排']);
});

it('says which box did not take its answer and leaves it in the list', async () => {
  const { fields, read } = await filled();
  root = createRoot(card());
  await act(async () => root!.render(<AskOnce fields={fields} read={read} fill={() => Promise.resolve(false)} show={() => undefined} profile={() => Promise.resolve(profile)} resumeId="sample-zh" url="" keep={() => Promise.resolve(true)} classes={classes} onSay={() => undefined} />));
  await press('一次答完');
  type(boxOf('最想加入的小组'), '海洋观测');
  await press('填进网页（1）');
  expect(card().textContent).toContain('这一格没有完整填进去');
  expect((boxOf('最想加入的小组') as HTMLInputElement).value).toBe('海洋观测');
});

it('never makes up a day, a choice the list does not have, or room for a longer answer', async () => {
  at('n1').setAttribute('maxlength', '60');
  const { h } = await filled();
  const write = async (id: string, text: string) => (await h.apply({ fieldId: idFor(at(id)), text })).outcome;
  expect(await write('visit', '2027-03')).not.toBe('filled');
  expect(at<HTMLInputElement>('visit').value).toBe('');
  expect(await write('shift', '也许可以')).not.toBe('filled');
  expect(at<HTMLSelectElement>('shift').value).toBe('');
  expect(await write('n1', '长'.repeat(90))).not.toBe('filled');
});

it('shows what they told another employer, and puts it in the list only when pressed, never into the page by itself', async () => {
  const { fields, read } = await filled();
  const told = (site: string, question: string, answer: string) => ({ site, question, answer, at: Date.UTC(2026, 10, 3) });
  const mine = {
    ...profile,
    siteAnswers: [told('a.example.com', '能否接受夜班轮换安排', '可以接受'), told('b.example.com', '参观工厂的日期', '2026-12-01'), told('b.example.com', '紧急程度备注', '不急'), told('b.example.com', '最想加入的小组', '平台组')],
  };
  root = createRoot(card());
  const wrote: string[] = [];
  act(() =>
    root!.render(
      <AskOnce fields={fields} read={read} fill={async (_f, text) => (wrote.push(text), true)} profile={async () => mine} resumeId="sample-zh" url="https://c.example.com/apply" keep={async () => true} classes={classes} onSay={() => undefined} />,
    ),
  );
  await press('一次答完');
  const text = card().textContent ?? '';
  expect(text).toContain('a.example.com 答的是「可以接受」');
  expect(text).toContain('b.example.com 答的是「2026-12-01」');
  // Two boxes of one name, and a question about the employer's own teams.
  expect(text).not.toContain('不急');
  expect(text).not.toContain('平台组');
  expect((boxOf('夜班') as HTMLSelectElement).value).toBe('');
  await press('先不答');
  await press('先放好以前的答案');
  expect((boxOf('夜班') as HTMLSelectElement).value).toBe('可以接受');
  // A day said two months ago is shown, not put in.
  expect((boxOf('参观工厂') as HTMLInputElement).value).toBe('');
  expect(at<HTMLSelectElement>('shift').value).toBe('');
  expect(wrote).toEqual([]);
});

it('takes an answer from the book to another wording, says so, and keeps one for every employer when asked to', async () => {
  document.querySelector('form')!.insertAdjacentHTML('beforeend', '<div><label for="smoke">您是否抽烟</label><select id="smoke"><option value="">请选择</option><option>是</option><option>否</option></select></div>');
  const { fields, read } = await filled();
  const mine = { ...profile, commonAnswers: [{ id: '1', question: '是否吸烟', answer: '不会', also: [], at: 1 }] };
  const keep = vi.fn((_rows: readonly TypedRow[]) => Promise.resolve(true));
  root = createRoot(card());
  await act(async () => root!.render(<AskOnce fields={fields} read={read} fill={() => Promise.resolve(true)} profile={() => Promise.resolve(mine)} resumeId="sample-zh" url="https://c.example.com/apply" keep={keep} classes={classes} onSay={() => undefined} />));
  expect(card().textContent).toContain('其中 1 格以前答过');
  await press('先放好以前的答案');
  expect((boxOf('抽烟') as HTMLSelectElement).value).toBe('否');
  expect(card().textContent).toContain('写的是「不会」。 那次问的是「是否吸烟」。 这里对应「否」。');
  type(boxOf('能否接受夜班轮换安排'), '可以接受');
  await press('填进网页（2）');
  const row = [...card().querySelectorAll('li')].find((li) => li.textContent?.includes('夜班'))!;
  const [first, everywhere] = [...row.querySelectorAll('input')];
  await act(async () => first!.click());
  await act(async () => everywhere!.click());
  await press('保存');
  const next = keepTyped(mine, keep.mock.calls[0]![0], 'sample-zh', '');
  expect(next.commonAnswers?.map((a) => [a.question, a.answer, a.auto])).toEqual([['能否接受夜班轮换安排', '可以接受', true], ['是否吸烟', '不会', undefined]]);
  expect(next.siteAnswers ?? []).toEqual([]);
});
