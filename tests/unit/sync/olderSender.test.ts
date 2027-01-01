// A phone still on 0.5.0 sends back a resume without the fields that version does not know.
import { describe, expect, it } from 'vitest';
import { createSampleProfile } from '../../../src/schema';
import { applySyncMerge, unlockSyncArchive } from '../../../src/sync';
import { mergeTrackerRecords } from '../../../src/tracker';
import { readRecord, type ApplicationRecord } from '../../../src/tracker/schema';

const storage = { listExistingFiles: async () => [], saveFile: async () => 'f', deleteFile: async () => undefined };

describe('a resume from an older version', () => {
  it('changes what was changed there and leaves the rest', async () => {
    const here = createSampleProfile();
    const mine = here.resumes[0]!;
    mine.questions.healthStatus = '良好';
    mine.contact.altPhone = '13900000000';
    mine.education[0]!.thesis = '毕业论文';
    mine.work[0]!.teamSize = 4;
    mine.papers = [{ ...structuredClone(mine.papers[0] ?? ({} as never)), title: '一篇论文' } as never];

    const there = JSON.parse(JSON.stringify(here));
    const theirs = there.resumes[0];
    delete theirs.papers;
    delete theirs.questions.healthStatus;
    delete theirs.contact.altPhone;
    for (const e of theirs.education) delete e.thesis;
    for (const e of theirs.work) delete e.teamSize;
    theirs.contact.wechat = 'changed_there';
    theirs.contact.qq = '';
    theirs.education.reverse();
    theirs.work.pop();
    theirs.updatedAt = mine.updatedAt + 1000;

    const payload = await unlockSyncArchive(new TextEncoder().encode(JSON.stringify(there)));
    const { profile } = await applySyncMerge(here, payload, [], storage, { strategy: 'merge' });
    const got = profile.resumes.find((r) => r.id === mine.id)!;
    expect(got.contact).toMatchObject({ wechat: 'changed_there', qq: '', altPhone: '13900000000' });
    expect(got.questions.healthStatus).toBe('良好');
    expect(got.papers).toHaveLength(1);
    expect(got.education.map((e) => e.school)).toEqual(mine.education.map((e) => e.school).reverse());
    expect(got.education.find((e) => e.school === mine.education[0]!.school)!.thesis).toBe('毕业论文');
    expect(got.work).toHaveLength(mine.work.length - 1);
    expect(got.work[0]!.teamSize).toBe(4);
  });

  it('takes a field that was cleared on a device that knows it', async () => {
    const here = createSampleProfile();
    here.resumes[0]!.questions.healthStatus = '良好';
    const there = structuredClone(here);
    there.resumes[0]!.questions.healthStatus = '';
    there.resumes[0]!.updatedAt += 1000;
    const payload = await unlockSyncArchive(new TextEncoder().encode(JSON.stringify(there)));
    const { profile } = await applySyncMerge(here, payload, [], storage, { strategy: 'merge' });
    expect(profile.resumes[0]!.questions.healthStatus).toBe('');
  });
});

describe('an application from an older version', () => {
  const rec = (over: Partial<ApplicationRecord>) => readRecord({ id: 'a', url: 'https://one.example/1', host: 'one.example', company: 'Alpha', statusAt: 1, createdAt: 1, openedAt: 1, updatedAt: 1, ...over })!;
  const log = [{ status: 'wish' as const, at: 1 }];
  it('keeps the star and the tags it does not know', () => {
    const mine = rec({ star: true, tags: ['国企'], log, updatedAt: 5 });
    expect(mergeTrackerRecords([mine], [rec({ notes: 'from the phone', updatedAt: 9 })])[0]).toMatchObject({ star: true, tags: ['国企'], notes: 'from the phone' });
    const cleared = mergeTrackerRecords([mine], [rec({ tags: [], log, updatedAt: 9 })])[0]!;
    expect(cleared.star).toBeUndefined();
    expect(cleared.tags).toEqual([]);
  });
});
