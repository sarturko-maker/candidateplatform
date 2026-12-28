import './scripts/test-env.ts';
import { defineConfig, devices } from '@playwright/test';

// Not 3000, so that the checks can run while `npm run dev` is open.
const url = 'http://localhost:3100';

// The laptop has only Chromium. GitHub also runs the tests in the other two, in a
// job of their own. WebKit is the engine behind Safari.
const looks = { chromium: 'Desktop Chrome', firefox: 'Desktop Firefox', webkit: 'Desktop Safari' };
const browser = (process.env.BROWSER_ENGINE || 'chromium') as keyof typeof looks;

export default defineConfig({
  testDir: 'tests/browser',
  globalSetup: './tests/browser/setup.ts', // The checks' own database, never the owner's.
  forbidOnly: !!process.env.CI,
  fullyParallel: true, // Each test makes its own data.
  retries: 0, // A test that fails now and then gets fixed, never rerun.
  reporter: [['list'], ['html', { open: 'never' }]],
  // Playwright's own recording copies the 25 MB editor each time it loads, which
  // makes the tests several times slower. A picture of the failure is enough.
  // A click on something that isn't there fails soon, and not when the whole test runs out of time.
  use: { baseURL: url, screenshot: 'only-on-failure', actionTimeout: 20_000 },
  expect: { timeout: 15_000 }, // The editor takes a few seconds to start.
  workers: process.env.CI ? 2 : 5,
  projects: [{ name: browser, use: { ...devices[looks[browser]] } }],
  webServer: {
    // The finished build, because that is what goes live.
    // Answering only this computer, like `npm run dev` and `npm start`.
    // What the site writes to its log is kept, so that a test can search it.
    command: 'mkdir -p .data && npx next build && npx next start -H 127.0.0.1 -p 3100 > .data/test-site.log 2>&1',
    url,
    timeout: 180_000,
    reuseExistingServer: false,
  },
});
