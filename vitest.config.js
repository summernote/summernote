import { configDefaults, defineConfig } from 'vitest/config';
import { playwright } from '@vitest/browser-playwright';
import { jqueryPackage, major, unsupportedStyles } from './test/support/jquery.js';

export default defineConfig({
  // Each jQuery has its own copy of the bundled dependencies, so that the tests
  // can run with both at once.
  cacheDir: `node_modules/.vite/jquery${major}`,

  resolve: {
    alias: {
      '@': '/src',
      'jquery': jqueryPackage,
    },
  },

  test: {
    globals: true,
    env: { JQUERY: major },
    exclude: [...configDefaults.exclude, ...unsupportedStyles.map((style) => `test/**/${style}.spec.js`)],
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
