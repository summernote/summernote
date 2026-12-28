import { configDefaults, defineConfig } from 'vitest/config';
import { playwright } from '@vitest/browser-playwright';
import { serveAssets } from './scripts/vite-plugins/serve-assets.js';
import { jqueryPackage, major, unsupportedStyles } from './test/support/jquery.js';

export default defineConfig({
  // Each jQuery has its own copy of the bundled dependencies, so that the tests
  // can run with both at once.
  cacheDir: `node_modules/.vite/jquery${major}`,

  resolve: {
    // for the files in `packages` as well, which must share one jQuery with the tests
    alias: {
      'jquery': jqueryPackage,
    },
    dedupe: [jqueryPackage],
  },

  plugins: [serveAssets()],

  test: {
    globals: true,
    env: { JQUERY: major },
    // a plugin may keep its specs in its own package
    include: ['test/**/*.spec.js', 'packages/*/test/**/*.spec.js'],
    exclude: [...configDefaults.exclude, ...unsupportedStyles.map((style) => `**/test/**/${style}.spec.js`)],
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
