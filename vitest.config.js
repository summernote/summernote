import { defineConfig } from 'vitest/config';
import { playwright } from '@vitest/browser-playwright';

export default defineConfig({
  resolve: {
    alias: {
      '@': '/src',
    },
  },

  test: {
    globals: true,
    setupFiles: [
      './test/vitest.setup.js'
    ],

    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: [{ browser: 'chromium' }],
      // do not leave images next to the specs
      screenshotFailures: false,
    },
  },
});
