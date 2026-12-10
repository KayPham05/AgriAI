import { defineConfig, devices } from '@playwright/test';

const baseURL = process.env.E2E_BASE_URL || process.env.BASE_URL || 'http://127.0.0.1:3000';

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: '**/*.spec.ts',
  fullyParallel: false,
  timeout: 60_000,
  workers: process.env.CI ? 1 : 2,
  retries: 0,
  forbidOnly: !!process.env.CI,
  outputDir: process.env.PLAYWRIGHT_OUTPUT_DIR || '../.cache/playwright-test-results',
  reporter: [
    ['list'],
    [
      'html',
      {
        outputFolder: process.env.PLAYWRIGHT_REPORT_DIR || '../.cache/playwright-report',
        open: 'never',
      },
    ],
    ['./tests/e2e/support/agrivision-json-reporter.ts'],
  ],
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1280, height: 900 },
        reducedMotion: 'reduce',
      },
    },
  ],
  ...(process.env.PLAYWRIGHT_AUTO_START === '1'
    ? {
        webServer: {
          command: 'node tests/e2e/support/start-standalone.mjs',
          url: baseURL,
          reuseExistingServer: true,
          env: { HOSTNAME: new URL(baseURL).hostname, PORT: new URL(baseURL).port || '3000' },
        },
      }
    : {}),
});
