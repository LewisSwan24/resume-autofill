import type { Page } from '@playwright/test';

const PANEL = [['narrow', 320], ['side', 400], ['wide', 900]] as const;

/** Pictures for a person to look at, light and dark, only when a folder is named. */
export async function shots(page: Page, name: string, sizes: readonly (readonly [string, number])[] = PANEL): Promise<void> {
  if (!process.env.RAF_SHOTS) return;
  const before = page.viewportSize();
  for (const [size, width] of sizes) {
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      await page.setViewportSize({ width, height: 900 });
      await page.screenshot({ path: `${process.env.RAF_SHOTS}/${name}-${size}-${colorScheme}.png`, fullPage: true, animations: 'disabled' });
    }
  }
  if (before) await page.setViewportSize(before);
}
