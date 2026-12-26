import { defineConfig } from 'vite';
import externalGlobals from 'rollup-plugin-external-globals';

/**
 * The font URLs are relative to the published CSS file (`./font/...`), but the
 * dev server injects the styles into the page. The browser then resolves them
 * from the page's directory, so serve them from `public/font` for any page.
 */
const serveFonts = {
  name: 'summernote-serve-fonts',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      req.url = req.url.replace(/^\/.+\/font\/(summernote\.(?:eot|ttf|woff2?)(?:\?.*)?)$/, '/font/$1');
      next();
    });
  },
};

const config = defineConfig({
  resolve: {
    alias: {
      '@': '/src',
    },
  },

  plugins: [
    externalGlobals({
      jquery: 'jQuery',
    }),
    serveFonts,
  ],

  css: {
    preprocessorOptions: {
      scss: {
        api: 'modern',
      },
    },
  },
});

export default config;
