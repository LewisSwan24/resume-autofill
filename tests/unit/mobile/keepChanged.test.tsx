// The phone's card after boxes were changed by hand: what was there, what is there now, and which way to keep it.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { KeepTyped } from '../../../mobile/app/src/browser/KeepTyped';
import type { TypedRow } from '../../../src/editor/typed';
import type { FieldReport } from '../../../src/engine/types';
import { setLanguage } from '../../../src/i18n';
import { createSampleProfile } from '../../../src/schema';

let root: Root;
beforeEach(() => {
  setLanguage('zh');
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById('root')!);
});
afterEach(() => act(() => root.unmount()));

it('keeps nothing until a row is ticked, and then the way that was chosen', async () => {
  const fields = [
    { fieldId: 'm', label: '专业', fieldKey: 'education.major', section: 'education', outcome: 'filled', confidence: 1, value: '计算机科学', observed: '计算机科学', source: 'education[1].major' },
    { fieldId: 'w', label: '微信号', fieldKey: 'contact.wechat', section: 'contact', outcome: 'filled', confidence: 1, value: 'lzy_2002', observed: 'lzy_2002', source: 'contact.wechat' },
  ] as FieldReport[];
  const onKeep = vi.fn((_: readonly TypedRow[]) => undefined);
  const read = async () => [{ frameId: 0, fieldId: 'm', value: '计算机类' }, { frameId: 0, fieldId: 'w', value: '' }];
  await act(async () => root.render(<KeepTyped fields={fields} profile={createSampleProfile()} resumeId="sample-zh" url="https://a.example.com/" read={read} onKeep={onKeep} onSay={() => undefined} />));
  const button = (name: string) => [...document.querySelectorAll('button')].find((b) => b.textContent?.includes(name))!;
  await act(async () => button('看看我填了什么').click());
  const text = document.body.textContent!;
  expect(text).toContain('「计算机科学」改成「计算机类」');
  expect(text).toContain('「lzy_2002」删掉了');
  expect([...document.querySelectorAll<HTMLInputElement>('input[type=checkbox]')].map((i) => i.checked)).toEqual([false, false]);
  expect(button('保存 0 项').disabled).toBe(true);
  const how = document.querySelector('select')!;
  expect([...how.options].map((o) => o.textContent)).toEqual(['同样的格子以后都这样填', '改进简历：专业']);
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(how, '1');
    how.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await act(async () => document.querySelector<HTMLInputElement>('input[type=checkbox]')!.click());
  await act(async () => button('保存 1 项').click());
  expect(onKeep.mock.calls[0]![0].map((r) => r.destination)).toMatchObject([{ to: 'change', path: 'education.1.major', value: '计算机类' }]);
});
