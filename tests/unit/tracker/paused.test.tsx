import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import type { FieldReport } from '../../../src/engine/types';
import { setLanguage } from '../../../src/i18n';
import { TRACKER_STORAGE_KEY, addressToKeep, leftHere, leftUndone, loadApplications, pausedAt, saveApplications, updateApplication, type ApplicationRecord, type Paused } from '../../../src/tracker';
import { ApplicationRecordSchema } from '../../../src/tracker/schema';
import { LeftForms } from '../../../src/ui/LeftForms';
import { PauseFill } from '../../../src/ui/PauseFill';

const DAY = 86_400_000;
const row = (fieldId: string, label: string, over: Partial<FieldReport> = {}): FieldReport => ({ fieldId, label, fieldKey: null, section: 'education', outcome: 'no_data', confidence: 0, ...over });
const paused = (over: Partial<Paused> = {}): Paused => ({ at: Date.now(), url: 'https://jobs.example.com/a/step3', page: 3, sections: ['education'], open: ['导师姓名'], more: 0, ...over });
const record = (id: string, over: Partial<ApplicationRecord> = {}): ApplicationRecord =>
  ApplicationRecordSchema.parse({ id, url: `https://jobs.example.com/${id}`, host: 'jobs.example.com', company: '北辰海洋科技', position: '', status: 'filling', statusAt: 1, createdAt: 1, openedAt: 1, updatedAt: 1, ...over });

beforeEach(() => {
  fakeBrowser.reset();
  setLanguage('zh');
});

describe('what is kept', () => {
  const fields = [row('a', '导师姓名*'), row('b', '论文题目'), row('c', '学校', { outcome: 'filled' }), row('d', '登录密码'), row('e', '身份证号', { fieldKey: 'basics.idNumber' }), row('f', '导师姓名'), row('g', '没答话的格')];
  const values = [['a', ''], ['b', ' '], ['c', '青禾大学'], ['d', ''], ['e', ''], ['f', '']].map(([fieldId, value]) => ({ frameId: 0, fieldId: fieldId!, value: value! }));

  it('the page and the questions still empty, never an answer, a password or a paper’s number', () => {
    const kept = pausedAt({ url: 'https://jobs.example.com/a?step=3&token=abc', fields, values, page: 3, now: 5 })!;
    expect(kept).toEqual({ at: 5, url: 'https://jobs.example.com/a?step=3', page: 3, sections: ['education'], open: ['导师姓名', '论文题目'], more: 0 });
    expect(JSON.stringify(kept)).not.toContain('青禾');
  });
  it('twelve questions at most, and how many more there are', () => {
    const many = Array.from({ length: 20 }, (_, i) => row(`q${i}`, `第${i}个问题`));
    const kept = pausedAt({ url: 'https://jobs.example.com/a', fields: many, values: many.map((f) => ({ frameId: 0, fieldId: f.fieldId, value: '' })), page: 1, now: 5 })!;
    expect([kept.open.length, kept.more]).toEqual([12, 8]);
  });
  it('no address that lets someone in', () => {
    expect(addressToKeep('https://u:p@jobs.example.com/a?id=7&access_token=x&sid=1&email=a%40b.c')).toBe('https://jobs.example.com/a?id=7');
    expect(addressToKeep('https://jobs.example.com/a#/apply?ticket=1')).toBe('https://jobs.example.com/a#/apply');
    expect(addressToKeep('https://jobs.example.com/a#access_token=x&state=1')).toBe('https://jobs.example.com/a#state=1');
    expect(addressToKeep('https://jobs.example.com/a#/apply&token=x')).toBe('https://jobs.example.com/a#/apply');
    expect(addressToKeep('https://jobs.example.com/a#/apply?step=3&ticket=x')).toBe('https://jobs.example.com/a#/apply?step=3');
    expect(addressToKeep('https://jobs.example.com/a;jsessionid=9F/b?id=7')).toBe('https://jobs.example.com/a/b?id=7');
    expect(addressToKeep('https://jobs.example.com/a#step3')).toBe('https://jobs.example.com/a#step3');
    expect(addressToKeep('file:///C:/a.html')).toBeNull();
  });
});

it('an address that is no web page is dropped, and the application stays', async () => {
  // As a list from a file or from another device could have it.
  await fakeBrowser.storage.local.set({ [TRACKER_STORAGE_KEY]: [{ ...record('a'), paused: paused({ url: 'javascript:alert(1)' }) }] });
  const [one] = await loadApplications();
  expect([one!.id, one!.paused]).toEqual(['a', undefined]);
});

describe('how long', () => {
  it('goes when the application is sent', async () => {
    await saveApplications([record('a', { paused: paused() })]);
    expect((await loadApplications())[0]!.paused?.page).toBe(3);
    await updateApplication('a', { status: 'submitted' });
    expect((await loadApplications())[0]!.paused).toBeUndefined();
    expect(JSON.stringify(await fakeBrowser.storage.local.get(null))).not.toContain('导师姓名');
  });
  it('goes after thirty days, from the disk as well, and leaves the application', async () => {
    const old = { ...record('a'), paused: paused({ at: Date.now() - 31 * DAY }) };
    await fakeBrowser.storage.local.set({ [TRACKER_STORAGE_KEY]: [old, { ...record('b'), paused: paused({ at: Date.now() - 29 * DAY }) }] });
    const all = await loadApplications();
    expect(all.map((r) => [r.id, r.paused?.page])).toEqual([['a', undefined], ['b', 3]]);
    const stored = (await fakeBrowser.storage.local.get(TRACKER_STORAGE_KEY))[TRACKER_STORAGE_KEY] as { paused?: unknown }[];
    expect(stored.map((r) => r.paused !== undefined)).toEqual([false, true]);
  });
  it('goes when the person says so', async () => {
    await saveApplications([record('a', { paused: paused() })]);
    await updateApplication('a', { paused: undefined });
    expect((await loadApplications())[0]!.paused).toBeUndefined();
  });
});

describe('leftHere', () => {
  const a = record('a', { paused: paused() });
  it('knows the form by its own address, the page it was left on, or as the only one on the site', () => {
    expect(leftHere([a], 'https://jobs.example.com/a')?.id).toBe('a');
    expect(leftHere([a], 'https://jobs.example.com/a/step3')?.id).toBe('a');
    expect(leftHere([a], 'https://jobs.example.com/a/step1')?.id).toBe('a');
  });
  it('does not guess between two on one site, nor claim another application’s page or another site', () => {
    const b = record('b', { paused: paused({ url: 'https://jobs.example.com/b/step2' }) });
    expect(leftHere([a, b], 'https://jobs.example.com/home')).toBeNull();
    expect(leftHere([a, record('c')], 'https://jobs.example.com/c')).toBeNull();
    expect(leftHere([a], 'https://other.example.com/a')).toBeNull();
  });
  it('the nearest deadline comes first', () => {
    const soon = record('b', { paused: paused({ at: 1 }), deadline: { date: '2027-01-02' } });
    expect(leftUndone([a, record('c'), soon]).map((r) => r.id)).toEqual(['b', 'a']);
  });
});

it('reads the page and keeps something only when pressed, and shows the way back', async () => {
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  const read = vi.fn(() => Promise.resolve([{ frameId: 0, fieldId: 'a', value: '' }]));
  const onKeep = vi.fn((_: Paused) => Promise.resolve(true));
  const classes = { box: '', note: '', row: '', button: '', title: '', list: '', open: '' };
  await act(async () => root.render(<PauseFill fields={[row('a', '导师姓名')]} url="https://jobs.example.com/a/step3" page={3} read={read} onKeep={onKeep} classes={classes} onSay={() => undefined} />));
  expect(read).not.toHaveBeenCalled();
  await act(async () => host.querySelector('button')!.click());
  expect(onKeep.mock.calls[0]![0]).toMatchObject({ page: 3, open: ['导师姓名'] });
  expect(host.textContent).toContain('还空着 1 题');

  const onOpen = vi.fn();
  const onForget = vi.fn();
  await act(async () => root.render(<LeftForms forms={leftUndone([record('a', { paused: onKeep.mock.calls[0]![0] })])} onOpen={onOpen} onForget={onForget} classes={classes} />));
  expect(host.textContent).toMatch(/填过 3 页，停在：教育经历/);
  expect(host.textContent).toContain('还空着：导师姓名');
  const [go, forget] = [...host.querySelectorAll('button')];
  await act(async () => go!.click());
  await act(async () => forget!.click());
  expect(onOpen).toHaveBeenCalledTimes(1);
  expect(onForget).toHaveBeenCalledTimes(1);
  act(() => root.unmount());
  host.remove();
});
