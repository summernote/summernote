import { defineConfig } from '@playwright/test';

// Projects name the browser only. Device presets ("Desktop Chrome", ...) also
// override the user agent with a Windows one, and summernote picks its Mac or
// PC keymap from the user agent, so a preset would disagree with the host.
export default defineConfig({
  testDir: './test/e2e',
  // Not *.spec.js or *.test.js, which vitest would collect as unit tests.
  testMatch: '**/*.e2e.js',
  globalSetup: './test/e2e/support/check-dist.js',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    trace: 'retain-on-failure',
  },
  // Only for collab.e2e.js. That package has no build, so its example is tested.
  webServer: {
    command: 'pnpm dev --port 4174 --strictPort',
    url: 'http://localhost:4174/examples/collab.html',
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    { name: 'firefox', use: { browserName: 'firefox' } },
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
});
