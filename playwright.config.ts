import './scripts/test-env.ts';
import { defineConfig, devices } from '@playwright/test';

// Not 3000, so that the checks can run while `npm run dev` is open.
const url = 'http://localhost:3100';

export default defineConfig({
  testDir: 'tests/browser',
  forbidOnly: !!process.env.CI,
  fullyParallel: true, // Each test makes its own data.
  retries: 0, // A test that fails now and then gets fixed, never rerun.
  reporter: [['list'], ['html', { open: 'never' }]],
  // Playwright's own recording copies the 25 MB editor each time it loads, which
  // makes the tests several times slower. A picture of the failure is enough.
  use: { baseURL: url, screenshot: 'only-on-failure' },
  expect: { timeout: 15_000 }, // The editor takes a few seconds to start.
  workers: process.env.CI ? 2 : 3,
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    // The finished build, because that is what goes live.
    command: 'npx next build && npx next start -p 3100',
    url,
    timeout: 180_000,
    reuseExistingServer: false,
  },
});
