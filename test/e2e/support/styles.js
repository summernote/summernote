import { unsupportedStyles } from '../../support/jquery.js';

/**
 * The published builds, under the file names of the npm package, with the
 * libraries each one expects on the page. Those that do not support the version
 * of jQuery are left out.
 */
const all = {
  bs3: {
    file: 'summernote',
    css: ['node_modules/bootstrap3/dist/css/bootstrap.css'],
    js: ['node_modules/bootstrap3/dist/js/bootstrap.js'],
  },
  bs4: {
    file: 'summernote-bs4',
    css: ['node_modules/bootstrap4/dist/css/bootstrap.css'],
    js: ['node_modules/bootstrap4/dist/js/bootstrap.bundle.js'],
  },
  bs5: {
    file: 'summernote-bs5',
    css: ['node_modules/bootstrap/dist/css/bootstrap.css'],
    js: ['node_modules/bootstrap/dist/js/bootstrap.bundle.js'],
  },
  lite: {
    file: 'summernote-lite',
    css: [],
    js: [],
  },
};

export const styles = Object.fromEntries(
  Object.entries(all).filter(([style]) => !unsupportedStyles.includes(style))
);
