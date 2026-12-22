// The released Chrome zips, as people install them: the previous release is loaded unpacked, keeps a resume of its
// own, and is updated the way the release notes say (the new zip unzipped into the same folder, then Reload). The
// resumes and files must all still be there, and the new version must fill the synthetic fixtures with no wrong value.
// A new folder, by contrast, is another extension that starts empty: that is why the notes say not to load one.
// RAF_PREV_ZIP and RAF_CAND_ZIP name the two zips (.github/workflows/mobile-device.yml downloads them).
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, test, type BrowserContext, type Page, type Worker } from '@playwright/test';
import { fillFixture } from '../e2e/helpers';
import { compareState, loadExpected } from '../shared/fixtureExpectations';
import { launch, loadUnpacked, unzipInto, workerOf, type DeveloperChrome } from './extension';

const PREV_ZIP = process.env.RAF_PREV_ZIP;
const CAND_ZIP = process.env.RAF_CAND_ZIP;
const MARK = 'Made-up resume kept across the update';

test.skip(!PREV_ZIP || !CAND_ZIP, 'set RAF_PREV_ZIP and RAF_CAND_ZIP to the two release zips');
test.setTimeout(300_000);

interface Stored {
  version: string;
  titles: string[];
  activeResumeId: string | null;
  files: number;
}

/** What the extension holds: its version, its resumes' titles and how many files its IndexedDB keeps. */
async function stored(worker: Worker): Promise<Stored> {
  return worker.evaluate(async () => {
    const { profile } = (await chrome.storage.local.get('profile')) as { profile?: { resumes: { title: string }[]; activeResumeId: string | null } };
    // Opening a database that is not there yet would create an empty one in the extension's way.
    const made = (await indexedDB.databases()).some((d) => d.name === 'raf-files');
    const files = !made ? 0 : await new Promise<number>((resolve) => {
      const open = indexedDB.open('raf-files');
      open.onerror = () => resolve(-1);
      open.onsuccess = () => {
        const db = open.result;
        db.onversionchange = () => db.close();
        const name = db.objectStoreNames.item(0);
        if (name === null) return resolve(0);
        const count = db.transaction(name).objectStore(name).count();
        count.onsuccess = () => {
          db.close();
          resolve(count.result);
        };
        count.onerror = () => resolve(-1);
      };
    });
    return {
      version: chrome.runtime.getManifest().version,
      titles: (profile?.resumes ?? []).map((r) => r.title),
      activeResumeId: profile?.activeResumeId ?? null,
      files,
    };
  });
}

/** The card's Reload button. Resolves once the card shows the new version, enabled and with no error. */
async function pressReload(context: BrowserContext, extensions: Page, id: string, oldVersion: string): Promise<Worker> {
  const info = () =>
    extensions.evaluate(async (extId) => {
      const { version, state, manifestErrors, runtimeErrors } = await (chrome as unknown as DeveloperChrome).developerPrivate.getExtensionInfo(extId);
      return { version, state, manifestErrors, runtimeErrors };
    }, id);
  await extensions.evaluate((extId) => (chrome as unknown as DeveloperChrome).developerPrivate.reload(extId, { failQuietly: true }), id);
  await expect.poll(async () => (await info()).version, { timeout: 30_000 }).not.toBe(oldVersion);
  const now = await info();
  console.log('the card after Reload:', JSON.stringify(now));
  expect(now).toMatchObject({ state: 'ENABLED', manifestErrors: [], runtimeErrors: [] });
  return workerOf(context, id);
}

async function waitForResumes(worker: Worker): Promise<void> {
  await expect.poll(async () => (await stored(worker)).titles.length, { timeout: 30_000 }).toBeGreaterThanOrEqual(2);
}

test('the previous zip updated in its own folder keeps every resume and file, and the new version fills without a wrong value', async () => {
  const root = mkdtempSync(path.join(process.env.RAF_TMP ?? tmpdir(), 'raf-packaged-'));
  let context: BrowserContext | undefined;
  try {
    const extDir = path.join(root, 'resume-autofill');
    const profileDir = path.join(root, 'profile');
    unzipInto(PREV_ZIP!, extDir);

    // --- the previous release, as someone has been using it: its seeded samples and one resume they renamed.
    const { context: chromiumContext, extensions } = await launch(profileDir);
    context = chromiumContext;
    const old = await loadUnpacked(context, extDir);
    await waitForResumes(old.worker);
    await old.worker.evaluate(async (mark) => {
      const { profile } = (await chrome.storage.local.get('profile')) as { profile: { resumes: { title: string }[] } };
      profile.resumes[0]!.title = mark;
      await chrome.storage.local.set({ profile });
    }, MARK);
    const before = await stored(old.worker);
    console.log('before the update:', JSON.stringify(before));
    expect(before.titles).toContain(MARK);

    // --- the update the notes describe: the new zip into the same folder, then the card's Reload button.
    unzipInto(CAND_ZIP!, extDir);
    for (const page of context.pages().filter((p) => p.url().includes('welcome.html'))) await page.close();
    const worker = await pressReload(context, extensions, old.id, before.version);
    expect(new URL(worker.url()).host, 'same extension id after Reload').toBe(old.id);
    const after = await stored(worker);
    console.log('after the update:', JSON.stringify(after));
    expect(after.version).not.toBe(before.version);
    expect(after.titles).toEqual(before.titles);
    expect(after.activeResumeId).toBe(before.activeResumeId);
    expect(after.files).toBe(before.files);
    // An update opens no welcome page.
    await new Promise((r) => setTimeout(r, 2000));
    expect(context.pages().filter((p) => p.url().includes('welcome.html'))).toEqual([]);

    // --- the new version fills with the kept resumes (0.4.0 seeded the sample the fixtures' expectations use).
    for (const name of ['native', 'questions-en']) {
      const { meta, state: expected } = loadExpected(name);
      const { page } = await fillFixture(context, worker, name, meta.__resume as string);
      const state = await page.evaluate(() => window.__fixtureState());
      const wrong = compareState(state, expected).rows.filter((r) => !r.ok);
      for (const r of wrong) console.log(`  ✗ ${name} ${r.key}: expected ${JSON.stringify(r.expected)} got ${JSON.stringify(r.actual)}`);
      expect(wrong.map((r) => r.key), `${name}: wrong values`).toEqual([]);
      await page.close();
    }

    // --- loading the new zip from another folder of the same Chrome instead: another extension, which starts with
    // only the samples.
    const otherDir = path.join(root, 'resume-autofill-0.5.0');
    unzipInto(CAND_ZIP!, otherDir);
    const other = await loadUnpacked(context, otherDir);
    await waitForResumes(other.worker);
    expect(other.id).not.toBe(old.id);
    expect((await stored(other.worker)).titles).not.toContain(MARK);
  } finally {
    await context?.close().catch(() => undefined);
    // Chromium's helpers can hold files for a moment after close.
    for (let i = 0; i < 10; i++) {
      try {
        rmSync(root, { recursive: true, force: true });
        break;
      } catch {
        await new Promise((r) => setTimeout(r, 500));
      }
    }
    if (readdirSync(path.dirname(root)).includes(path.basename(root))) console.warn(`could not remove ${root}`);
  }
});
