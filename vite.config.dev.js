import { defineConfig } from 'vite';
import externalGlobals from 'rollup-plugin-external-globals';
import { serveAssets } from './scripts/vite-plugins/serve-assets.js';

export default defineConfig({
  plugins: [
    externalGlobals({
      jquery: 'jQuery',
    }),
    serveAssets(),
  ],
});
