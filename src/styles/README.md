Styles
======

This directory contains multiple styles of Summernote.

Each style directory becomes an entrypoint of the Vite build process.
(e.g. The files within `bs5` would be transpiled `summernote-bs5.js` and `summernote-bs5.css`.)

The exception is `bs3`, which becomes `summernote.js` and `summernote.css`.

By running `pnpm dev`, you can test styles manually on web browsers via `/examples/summernote-<style>.html`.

The styles share their components: `shared/createUI.ts` builds `$.summernote.ui`
from a `StyleAdapter`, which holds what a style has of its own, such as class
names and how a dialog opens. `shared/bootstrap.ts` is the part of it that the
styles for Bootstrap have in common. The markup of all components is kept in
`test/base/styles/__snapshots__`.

To add a style, also register it in `vite.config.js`.
