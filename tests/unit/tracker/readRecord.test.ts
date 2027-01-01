// One part of an application that does not fit must not take the whole application with it.
import { beforeEach, describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { addManualApplication, loadApplications, updateApplication } from '../../../src/tracker';
import { readRecord } from '../../../src/tracker/schema';
import { TRACKER_STORAGE_KEY } from '../../../src/tracker/store';
import { disableProfileVault, enableProfileVault } from '../../../src/storage/profileRepo';

beforeEach(() => {
  fakeBrowser.reset();
});

const add = async () => (await addManualApplication({ url: 'https://one.example/a', company: 'Alpha', position: 'SDE', now: 100 }))!;

describe('an application with a part that does not fit', () => {
  it('stays in the list, with the part cut to what fits', async () => {
    const { id } = await add();
    await updateApplication(id, { via: { source: 'a friend at the company', code: 'X'.repeat(60), name: '' }, notes: 'call them' });
    await updateApplication(id, { letter: { text: 'Dear team', to: 'n'.repeat(90), updatedAt: 1 } });
    const [kept] = await loadApplications();
    expect(kept).toMatchObject({ company: 'Alpha', notes: 'call them', letter: { text: 'Dear team' } });
    expect(kept!.via!.code).toHaveLength(40);
  });

  it('loses only the entry that is wrong, and nothing on the next save', async () => {
    const { id } = await add();
    const stored = ((await fakeBrowser.storage.local.get(TRACKER_STORAGE_KEY)) as Record<string, Record<string, unknown>[]>)[TRACKER_STORAGE_KEY]!;
    stored[0]!.tasks = [{ id: 't1', text: 'Ask Sam', done: false }, { id: 't2', text: '' }, { id: 't3', text: 'Send it', due: '2026-02-30' }];
    stored[0]!.offer = { period: 'year', updatedAt: 1 };
    await fakeBrowser.storage.local.set({ [TRACKER_STORAGE_KEY]: stored });
    await updateApplication(id, { notes: 'still here' });
    const [kept] = await loadApplications();
    expect(kept!.notes).toBe('still here');
    expect(kept!.tasks!.map((t) => t.id)).toEqual(['t1', 't3']);
    expect(kept!.offer).toBeUndefined();
  });

  it('is no record without its address', () => {
    expect(readRecord({ id: 'a', company: 'Alpha' })).toBeNull();
    expect(readRecord(null)).toBeNull();
  });

  it('keeps the private parts through turning the vault on, writing, and turning it off', async () => {
    const { id } = await add();
    await updateApplication(id, { notes: 'before', letter: { text: 'Dear team', to: '', updatedAt: 1 } });
    await enableProfileVault('correct horse battery');
    expect(JSON.stringify(await fakeBrowser.storage.local.get(null))).not.toContain('Dear team');
    await updateApplication(id, { notes: 'while on', via: { source: 's'.repeat(50), code: '', name: '' } });
    expect((await loadApplications())[0]).toMatchObject({ notes: 'while on', letter: { text: 'Dear team' } });
    await disableProfileVault('correct horse battery');
    expect((await loadApplications())[0]).toMatchObject({ notes: 'while on', letter: { text: 'Dear team' } });
  });
});
