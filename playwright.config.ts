import { defineConfig, devices } from '@playwright/test';

/**
 * Browser tests run against the production build served under the GitHub
 * Pages base path, so they exercise the real bundle, service worker and
 * manifest. WebGL runs on the software rasteriser in headless browsers.
 */
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4173/The-Sanctum/',
    viewport: { width: 1194, height: 834 },
    trace: 'retain-on-failure',
    // Tests swap in a test door key with page.route; a service worker would
    // answer from its cache instead. pwa.spec.ts turns it back on.
    serviceWorkers: 'block',
  },
  webServer: {
    command: 'npm run preview',
    url: 'http://localhost:4173/The-Sanctum/',
    reuseExistingServer: true,
    timeout: 60_000,
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], channel: 'chrome', viewport: { width: 1194, height: 834 }, launchOptions: { args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'] } },
    },
    {
      name: 'webkit-ipad',
      use: { ...devices['iPad Pro 11 landscape'] },
      testMatch: /(smoke|pwa|auth)\.spec\.ts/,
    },
  ],
});
