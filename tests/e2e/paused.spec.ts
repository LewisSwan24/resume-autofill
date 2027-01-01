/// <reference types="chrome" />
// A form left half done and gone back to, with the extension loaded: nothing is kept before the press, the list on the
// options page leads back to the very page, and it can be forgotten.
import { expect, test } from './fixtures';
import { FIXTURE_ORIGIN, fillFixture, waitForSeed } from './helpers';
import { shots } from './shots';

for (const lang of ['zh', 'en'] as const) {
  test(`a form left half done is found again (${lang})`, async ({ context, serviceWorker, extensionId }) => {
    await waitForSeed(serviceWorker);
    await serviceWorker.evaluate(async (uiLanguage) => {
      const { profile } = (await chrome.storage.local.get('profile')) as { profile: Record<string, unknown> };
      await chrome.storage.local.set({ profile: { ...profile, settings: { ...(profile.settings as object), uiLanguage } } });
    }, lang);
    const url = `${FIXTURE_ORIGIN}/wizard/step-2.html`;
    const { page, tabId } = await fillFixture(context, serviceWorker, 'wizard', 'en-AU', {
      url,
      beforeFill: async (p) => {
        await p.evaluate(() => document.querySelector('form')!.insertAdjacentHTML('beforeend', '<div><label for="raf-tutor">Name of your supervisor</label><input id="raf-tutor"></div><div><label for="raf-topic">Thesis topic</label><input id="raf-topic"></div>'));
        return { snapshot: {}, readings: {}, coverage: {} };
      },
    });
    await page.locator('#raf-topic').fill('Tides of a small bay');
    const panel = await context.newPage();
    await panel.setViewportSize({ width: 380, height: 900 });
    await panel.goto(`chrome-extension://${extensionId}/sidepanel.html?tabId=${tabId}`);
    const stored = () => serviceWorker.evaluate(async () => JSON.stringify((await chrome.storage.local.get('extensionTracker')).extensionTracker ?? []));
    const card = panel.getByRole('region', { name: lang === 'zh' ? '先填到这里' : 'Stop here for now' });
    await expect(card).toBeVisible();
    expect(await stored()).not.toContain('Name of your supervisor');
    await card.getByRole('button').click();
    await expect.poll(stored).toContain('Name of your supervisor');
    // The one they had written is not open any more, and what they wrote is not kept.
    expect(await stored()).not.toContain('Thesis topic');
    expect(await stored()).not.toContain('Tides');
    await shots(panel, `pause-${lang}`);
    await panel.close();

    const options = await context.newPage();
    await options.setViewportSize({ width: 1280, height: 900 });
    await options.goto(`chrome-extension://${extensionId}/options.html`);
    await options.getByRole('tab', { name: lang === 'zh' ? /投递记录/ : /Applications/ }).click();
    const list = options.getByRole('region', { name: lang === 'zh' ? '没填完的表' : 'Unfinished forms' });
    await expect(list.getByText(/Name of your supervisor/)).toBeVisible();
    await shots(options, `left-${lang}`, [['narrow', 420], ['wide', 1280]]);
    const opened = context.waitForEvent('page');
    await list.getByRole('button', { name: lang === 'zh' ? /^接着填/ : /^Carry on/ }).click();
    await expect(await opened).toHaveURL(url);
    await options.bringToFront();
    await list.getByRole('button', { name: lang === 'zh' ? /^不用记了/ : /^Forget this/ }).click();
    await expect(list).toHaveCount(0);
    expect(await stored()).not.toContain('Name of your supervisor');
    expect(JSON.parse(await stored())).toHaveLength(1);
  });
}
