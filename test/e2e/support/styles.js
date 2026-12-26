/**
 * The published builds, under the file names of the npm package, with the
 * libraries each one expects on the page.
 */
export const styles = {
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
