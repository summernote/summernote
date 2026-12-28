import { defineConfig } from 'vite';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import viteBanner from './scripts/vite-plugins/viteBanner.mjs';
import vitePostCSSSourceMap from './scripts/vite-plugins/vitePostCSSSourceMap.mjs';

const pkg = JSON.parse(readFileSync(new URL('./packages/summernote/package.json', import.meta.url), 'utf-8'));
const version = pkg.version;
const date = (new Date()).toISOString().replace(/:\d+\.\d+Z$/, 'Z');
const banners = {
  'default': `/*!
 * Super simple WYSIWYG editor v${version}
 * https://summernote.org
 *
 * Copyright 2013- Hackerwins and contributors
 * Summernote may be freely distributed under the MIT license.
 *
 * Date: ${date}
 */`,
  'minimal': `/*! Summernote v${version} | (c) 2013- Hackerwins and contributors | MIT license */`,
};

// Maps each style to the basename of its published files. The Bootstrap 3 build
// has always been published as plain `summernote`, which is also the package's
// `main`, so it must not be renamed after its source directory.
const targets = {
  lite: 'summernote-lite',
  bs3: 'summernote',
  bs4: 'summernote-bs4',
  bs5: 'summernote-bs5',
};
const defaultStyle = 'lite';

/**
 * Returns a fresh config that builds one style, either readable or minified.
 */
function createConfig(style, options) {
  return createBundleConfig(`/src/styles/${style}/summernote-${style}.ts`, targets[style], options);
}

/**
 * Returns a fresh config that builds an entry into `dist/<name>.js`.
 */
function createBundleConfig(entry, name, { minify = false } = {}) {
  const basename = name + (minify ? '.min' : '');

  return defineConfig({
    // prevent to build twice while calling `build` function manually
    configFile: false,

    // The package that scripts/assemble-package.js creates. The entries and the
    // output directory are relative to it.
    root: fileURLToPath(new URL('./packages/summernote/build', import.meta.url)),

    plugins: [
      viteBanner(minify ? banners.minimal : banners.default),
      // like in the previous releases, only the readable CSS carries a banner
      vitePostCSSSourceMap({ banner: minify ? null : banners.default }),
    ],

    // The page may not be UTF-8, and then neither are the scripts and styles that
    // it loads. Without this, esbuild writes the icons as raw characters.
    esbuild: { charset: 'ascii' },

    build: {
      sourcemap: true,
      minify: minify ? 'esbuild' : false,

      // Keep the syntax level of the published files. Without these, Vite
      // targets browsers from 2020 and later.
      target: 'es2015',
      cssTarget: ['chrome49', 'edge14', 'firefox45', 'safari10'],

      // scripts/build-all.js cleans and fills the output directory
      emptyOutDir: false,
      copyPublicDir: false,

      lib: {
        entry,
        name: 'summernote',
        formats: ['umd'],
        fileName: () => `${basename}.js`,
      },

      rollupOptions: {
        external: (id) => {
          if (id === 'jquery') return true; // do not bundle jQuery
          if (id.startsWith('./font/')) return true; // do not bundle font files
          return false;
        },

        output: {
          assetFileNames: `${basename}.[ext]`,
          // `$` may have been released by `jQuery.noConflict()`
          globals: {
            jquery: 'jQuery',
          },
          // accept both `module.exports = jQuery` and an ES module namespace
          interop: 'auto',
        },
      },
    },
  });
}

export default createConfig(defaultStyle);
export {
  banners,
  createBundleConfig,
  createConfig,
  targets,
  version,
};
