// The released Chrome zip in a real Chromium, installed as people do it: Developer mode, then Load unpacked. Used by
// update.spec.ts and by the phone's sync test (mobile/e2e/profile.device.spec.ts).
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromium, expect, type BrowserContext, type Page, type Worker } from '@playwright/test';

/** Unzips over what is there, replacing files of the same name, as the release notes tell people to. */
export function unzipInto(zip: string, dir: string): void {
  mkdirSync(dir, { recursive: true });
  // Windows' own tar reads zips; Linux has unzip.
  if (process.platform === 'win32') execFileSync('C:/Windows/System32/tar.exe', ['-xf', zip, '-C', dir]);
  else execFileSync('unzip', ['-qo', zip, '-d', dir]);
}

/** Chromium with Developer mode on (Chrome turns unpacked extensions off without it) and chrome://extensions open. */
export async function launch(profileDir: string, args: string[] = []): Promise<{ context: BrowserContext; extensions: Page }> {
  const context = await chromium.launchPersistentContext(profileDir, {
    channel: 'chromium',
    headless: !process.env.HEADED,
    ignoreDefaultArgs: ['--disable-extensions'],
    args: ['--enable-unsafe-extension-debugging', ...args],
  });
  const extensions = await context.newPage();
  await extensions.goto('chrome://extensions');
  await extensions.evaluate(() => (chrome as unknown as DeveloperChrome).developerPrivate.updateProfileConfiguration({ inDeveloperMode: true }));
  return { context, extensions };
}

/** What chrome://extensions itself calls; the published types leave it out. */
export interface DeveloperChrome {
  developerPrivate: {
    updateProfileConfiguration(o: { inDeveloperMode: boolean }): Promise<void>;
    getExtensionInfo(id: string): Promise<{ version: string; state: string; manifestErrors: unknown[]; runtimeErrors: unknown[] }>;
    reload(id: string, o: { failQuietly: boolean }): Promise<unknown>;
  };
}

/** "Load unpacked" on a folder: not --load-extension, which Chrome treats as another kind of install. */
export async function loadUnpacked(context: BrowserContext, dir: string): Promise<{ id: string; worker: Worker }> {
  const cdp = await context.browser()!.newBrowserCDPSession();
  // Not in Playwright's protocol types yet.
  const send = cdp.send.bind(cdp) as unknown as (method: string, params: object) => Promise<{ id: string }>;
  const { id } = await send('Extensions.loadUnpacked', { path: path.resolve(dir) });
  await cdp.detach();
  return { id, worker: await workerOf(context, id) };
}

export async function workerOf(context: BrowserContext, id: string): Promise<Worker> {
  let worker: Worker | undefined;
  await expect
    .poll(() => (worker = context.serviceWorkers().find((w) => new URL(w.url()).host === id)) !== undefined, { timeout: 30_000, message: `the service worker of ${id}` })
    .toBe(true);
  return worker!;
}
