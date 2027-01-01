import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { setLanguage } from '../../../src/i18n';
import { mayKeepDraft } from '../../../src/library/draftLimits';
import { notTicked, type TypedRow } from '../../../src/editor/typed';
import { ApplicationRecordSchema } from '../../../src/tracker/schema';
import { withReach, withoutReach } from '../../../src/tracker/sent';
import { withTypedDraft } from '../../../src/library/typedDrafts';
import { KeepTyped } from '../../../mobile/app/src/browser/KeepTyped';
import { createSampleProfile } from '../../../src/schema';
import { FormCopy } from '../../../src/ui/FormCopy';
import { useCutRows } from '../../../src/ui/ReachAsk';

const record = ApplicationRecordSchema.parse({ id: 'a', url: 'https://jobs.example.com/a', host: 'jobs.example.com', company: '北辰海洋科技', position: '后端', status: 'filling', statusAt: 1, createdAt: 1, openedAt: 1, updatedAt: 1 });
beforeEach(() => setLanguage('zh'));
afterEach(cleanup);

it('a form file’s answers go to the application without phone numbers and addresses, unless ticked', async () => {
  const add = vi.fn(async () => true);
  const view = () =>
    render(
      <FormCopy
        copies={{ load: async () => [record], add }}
        rows={[{ label: '姓名', value: '甲某' }, { label: '手机', value: '13900000000', reach: true }]}
        about="北辰海洋科技 应聘登记表"
        classes={{ box: '', button: '', note: '', row: '', label: '', select: '', heading: '', field: '', check: '' }}
        onSay={() => undefined}
        onDone={() => undefined}
      />,
    );
  view();
  await waitFor(() => expect((screen.getByRole('button', { name: '留一份答案' }) as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(screen.getByRole('button', { name: '留一份答案' }));
  await waitFor(() => expect(add).toHaveBeenLastCalledWith('a', [{ label: '姓名', value: '甲某' }], false));
  cleanup();
  view();
  fireEvent.click(await screen.findByRole('checkbox', { name: '电话和地址也留' }));
  fireEvent.click(screen.getByRole('button', { name: '留一份答案' }));
  await waitFor(() => expect(add).toHaveBeenLastCalledWith('a', [{ label: '姓名', value: '甲某' }, { label: '手机', value: '13900000000', reach: true }], true));
});

it('a long answer is kept while it is written, an address in a long box is not', () => {
  expect(mayKeepDraft('你为什么想加入我们团队')).toBe(true);
  for (const label of ['现居住地址（详细到门牌号）', 'Residential address', '家庭成员联系方式']) expect(mayKeepDraft(label)).toBe(false);
});

it('an address offered for the answer library is not ticked beforehand; one for the resume is', () => {
  const rows: TypedRow[] = [
    { id: 'a', label: '户籍地址', destination: { to: 'library', question: '户籍地址', answer: '示例路 1 号' } },
    { id: 'b', label: '手机', destination: { to: 'resume', path: 'contact.phone', value: '1', shown: '1', labelKey: 'x' } },
    { id: 'c', label: '你最大的优势', destination: { to: 'library', question: '你最大的优势', answer: '学得快' } },
  ];
  expect([...notTicked(rows)]).toEqual(['a']);
});

const LONG = '我做过两年后端，带过三个人的小组，也写过不少文档。方便的话可以打 13911114444 找我。平时喜欢把做过的事整理成笔记，和同事一起复盘，再把结论写进团队的说明里，让后来的人少走弯路，也让自己下次做得更快。';
const LEFT = '我做过两年后端，带过三个人的小组，也写过不少文档。平时喜欢把做过的事整理成笔记，和同事一起复盘，再把结论写进团队的说明里，让后来的人少走弯路，也让自己下次做得更快。';

it('a phone number in a long answer is asked about before anything is kept, and goes unless they say otherwise', async () => {
  expect(LONG.length).toBeGreaterThan(80);
  const add = vi.fn(async () => true);
  const view = (value: string) =>
    render(<FormCopy copies={{ load: async () => [record], add }} rows={[{ label: '自我介绍', value }]} about="北辰海洋科技" classes={{ box: '', button: '', note: '', row: '', label: '', select: '', heading: '', field: '', check: '' }} onSay={() => undefined} onDone={() => undefined} />);
  const keep = async () => {
    await waitFor(() => expect((screen.getByRole('button', { name: '留一份答案' }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByRole('button', { name: '留一份答案' }));
  };
  view(LONG);
  await keep();
  expect(screen.getByText(/自我介绍：「方便的话可以打 13911114444 找我。」/)).toBeTruthy();
  expect(add).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: '去掉再存' }));
  await waitFor(() => expect(add).toHaveBeenLastCalledWith('a', [{ label: '自我介绍', value: LEFT }], false));
  cleanup();
  view(LONG);
  await keep();
  fireEvent.click(screen.getByRole('button', { name: '照原样存' }));
  await waitFor(() => expect(add).toHaveBeenLastCalledWith('a', [{ label: '自我介绍', value: LONG }], true));
  cleanup();
  // An ordinary one is not asked about.
  view(LEFT);
  await keep();
  await waitFor(() => expect(add).toHaveBeenLastCalledWith('a', [{ label: '自我介绍', value: LEFT }], false));
});

it('an answer for other forms is offered without the number, and word for word when ticked', () => {
  const row = (answer: string): TypedRow => ({ id: 'a', label: '自我介绍', destination: { to: 'library', question: '自我介绍', answer } });
  const seen: string[] = [];
  const One = ({ answer }: { answer: string }) => {
    const cut = useCutRows({});
    const d = cut.view(row(answer)).destination;
    seen.push(d.to === 'library' ? d.answer : '');
    return <>{cut.note(row(answer))}</>;
  };
  render(<One answer={LONG} />);
  expect(seen.at(-1)).toBe(LEFT);
  fireEvent.click(screen.getByRole('checkbox', { name: '照原样存' }));
  expect(seen.at(-1)).toBe(LONG);
  cleanup();
  render(<One answer={LEFT} />);
  expect(seen.at(-1)).toBe(LEFT);
  expect(screen.queryByRole('checkbox')).toBeNull();
});

it('a draft kept while writing has no number in it and is marked, so that it does not go back by itself', () => {
  const draft = (text: string) => ({ site: 's', origin: 'https://jobs.example.com', label: '自我介绍', text, at: 1 });
  expect(withTypedDraft([], draft(LONG))).toEqual([{ ...draft(LEFT), cut: true }]);
  expect(withTypedDraft([], draft(LEFT))).toEqual([draft(LEFT)]);
});

it('copies from before: the notice counts a number in a long answer, and clearing leaves the rest of it', () => {
  const copy = { rows: [{ label: '自我介绍', value: LONG }], updatedAt: 1 };
  expect(withReach([{ ...record, sent: copy }])).toHaveLength(1);
  expect(withoutReach(copy)).toEqual({ rows: [{ label: '自我介绍', value: LEFT }], updatedAt: 1 });
  expect(withReach([{ ...record, sent: { rows: [{ label: '自我介绍', value: LEFT }], updatedAt: 1 } }])).toHaveLength(0);
});

it('the phone’s card goes away without a fault once every box is solved', () => {
  const props = { profile: createSampleProfile(), resumeId: 'sample-zh', url: 'https://jobs.example.com/a', read: async () => [], onKeep: () => undefined, onSay: () => undefined };
  const field = { fieldId: 'a', label: '你最自豪的一件事', fieldKey: null, section: null, outcome: 'unmatched', confidence: 0 } as const;
  const { rerender, container } = render(<KeepTyped {...props} fields={[field]} />);
  expect(container.textContent).not.toBe('');
  rerender(<KeepTyped {...props} fields={[]} />);
  expect(container.textContent).toBe('');
});
