import { defineConfig, devices } from '@playwright/test';

/**
 * Browser tests run against a production build (`npm run build` first; the
 * npm scripts do it) so the real bundles, workers, WASM codecs and the
 * Content Security Policy are exercised. The installed Microsoft Edge is used
 * through its Playwright channel, so no browser download is needed. Set
 * PW_CHANNEL=chrome (or chromium after `npx playwright install chromium`)
 * to use another browser.
 */
// PW_PORT moves the test server off 3100 when another app already uses it.
const PORT = Number(process.env.PW_PORT ?? 3100);
const channel = process.env.PW_CHANNEL ?? 'msedge';

export default defineConfig({
  testDir: 'tests/e2e',
  globalSetup: './tests/e2e/global-setup.ts',
  fullyParallel: false,
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [['list']],
  use: {
    ...devices['Desktop Edge'],
    channel,
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'e2e', testIgnore: /screenshots\.spec\.ts/ },
    { name: 'screenshots', testMatch: /screenshots\.spec\.ts/ },
  ],
  webServer: {
    // The production build with a throwaway in-memory MongoDB for accounts (never the real one).
    command: `node scripts/e2e-server.ts ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
