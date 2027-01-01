// What the vault does with the letters and notes of the application list.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { createSampleProfile } from '../../../src/schema';
import { enableProfileVault, lockProfileVault, saveProfile, unlockProfileVault } from '../../../src/storage';
import { TRACKER_STORAGE_KEY, loadApplications } from '../../../src/tracker/store';
import { TRACKER_PRIVATE_KEY } from '../../../src/tracker/sealed';

const PASS = 'correct horse battery';
const old = { id: 'a1', url: 'https://jobs.example/1', host: 'jobs.example', company: '示例科技', position: '后端', status: 'submitted', createdAt: 1, openedAt: 1, statusAt: 1, updatedAt: 1, notes: 'HR 说下周给结果' };
const stored = async () => JSON.stringify(await fakeBrowser.storage.local.get(null));

beforeEach(() => fakeBrowser.reset());

describe('notes written in the open before the vault kept them apart', () => {
  it('are sealed at the next unlock, and still there to read', async () => {
    await saveProfile(createSampleProfile());
    await enableProfileVault(PASS);
    // What 0.5.0 left: its vault was on, and its list in the open.
    await fakeBrowser.storage.local.set({ [TRACKER_STORAGE_KEY]: [old] });
    await fakeBrowser.storage.local.remove(TRACKER_PRIVATE_KEY);
    await lockProfileVault();
    expect((await loadApplications())[0]?.notes).toBe(old.notes);

    await unlockProfileVault(PASS);
    expect(await stored()).not.toContain('下周给结果');
    expect((await loadApplications())[0]).toMatchObject({ id: 'a1', company: '示例科技', notes: old.notes });

    await lockProfileVault();
    expect((await loadApplications())[0]).toMatchObject({ id: 'a1', company: '示例科技', notes: '' });
  });
});

describe('where a form was left', () => {
  const left = (at: number) => ({ ...old, status: 'filling', notes: '', paused: { at, url: 'https://jobs.example/1/step3', page: 3, sections: [], open: ['导师姓名'], more: 0 } });
  it('is sealed as well, out of sight while locked, and gone from the sealed part after thirty days', async () => {
    await saveProfile(createSampleProfile());
    await fakeBrowser.storage.local.set({ [TRACKER_STORAGE_KEY]: [left(Date.now())] });
    await enableProfileVault(PASS);
    expect(await stored()).not.toContain('step3');
    expect((await loadApplications())[0]?.paused?.open).toEqual(['导师姓名']);
    await lockProfileVault();
    expect((await loadApplications())[0]).toMatchObject({ id: 'a1' });
    expect((await loadApplications())[0]?.paused).toBeUndefined();
    await unlockProfileVault(PASS);
    vi.useFakeTimers({ now: Date.now() + 31 * 86_400_000, toFake: ['Date'] });
    try {
      await unlockProfileVault(PASS);
      expect((await loadApplications())[0]?.paused).toBeUndefined();
      expect((await fakeBrowser.storage.local.get(TRACKER_PRIVATE_KEY))[TRACKER_PRIVATE_KEY]).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });
});
