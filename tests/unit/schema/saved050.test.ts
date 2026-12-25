// What 0.5.0 saved still opens. tests/fixtures/saved-0.5.0.json was written by that version's own schemas, with something
// made up in every field it had.
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { AppStateSchema } from '../../../mobile/app/src/store/appStateStore';
import { migrateProfile } from '../../../src/schema';
import { loadProfile } from '../../../src/storage';
import { loadApplications } from '../../../src/tracker';

const saved = JSON.parse(readFileSync('tests/fixtures/saved-0.5.0.json', 'utf8')) as { profile: object; extensionTracker: unknown[]; phone: object };

/** Every value of `before` that `after` does not hold in the same place. */
function lost(before: unknown, after: unknown, path = ''): string[] {
  if (before !== null && typeof before === 'object') {
    return Object.entries(before).flatMap(([k, v]) => lost(v, (after as Record<string, unknown> | null | undefined)?.[k], path ? `${path}.${k}` : k));
  }
  return Object.is(before, after) ? [] : [`${path}: ${JSON.stringify(before)} → ${JSON.stringify(after)}`];
}

describe('data saved by 0.5.0', () => {
  beforeEach(() => fakeBrowser.reset());

  it('the resumes open with everything in them', () => {
    expect(lost(saved.profile, migrateProfile(structuredClone(saved.profile)))).toEqual([]);
  });

  it('the extension reads its storage as 0.5.0 left it', async () => {
    await fakeBrowser.storage.local.set({ profile: saved.profile, extensionTracker: saved.extensionTracker });
    expect(lost(saved.profile, await loadProfile())).toEqual([]);
    expect(lost(saved.extensionTracker, await loadApplications())).toEqual([]);
  });

  it('the phone reads its state', () => {
    expect(lost(saved.phone, AppStateSchema.parse(structuredClone(saved.phone)))).toEqual([]);
  });
});
