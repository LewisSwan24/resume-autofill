import { defineConfig } from '@playwright/test';

const FIXTURE_URL = 'http://localhost:4173';

export default defineConfig({
  testDir: 'tests',
  workers: 1,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    trace: 'retain-on-failure',
  },
  // Synthetic fixture site (Task 10). Builds then serves fixtures/synthetic/dist on a fixed port.
  webServer: {
    command: 'pnpm fixtures:build && pnpm fixtures:preview',
    url: `${FIXTURE_URL}/native/`,
    reuseExistingServer: true,
    timeout: 120_000,
  },
  projects: [
    { name: 'e2e', testDir: 'tests/e2e' },
    // Driver/engine tests on fixtures, extension not loaded.
    { name: 'drivers', testDir: 'tests/drivers', use: { baseURL: FIXTURE_URL } },
    // Visual capture for design review (`pnpm visual`): writes PNGs to docs/reviews/ui-screenshots/. Not part of `pnpm e2e`.
    { name: 'visual', testDir: 'tests/visual', timeout: 120_000 },
    // Chrome Web Store screenshots (`pnpm store:screenshots`): writes PNGs to store/screenshots/. Not part of `pnpm e2e`.
    { name: 'store', testDir: 'tests/store', timeout: 180_000 },
    // Real-page samples from fixtures/captured, offline (`pnpm test:captured`). Not committed, so kept apart.
    { name: 'captured', testDir: 'tests/captured', timeout: 120_000 },
    // The released Chrome zips, updated in place (RAF_PREV_ZIP, RAF_CAND_ZIP). Not part of `pnpm e2e`.
    { name: 'packaged', testDir: 'tests/packaged', timeout: 300_000 },
  ],
});
