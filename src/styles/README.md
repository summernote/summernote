Styles
======

This directory contains multiple styles of Summernote.

Each style directory becomes an entrypoint of the Vite build process.
(e.g. The files within `bs5` would be transpiled `summernote-bs5.js` and `summernote-bs5.css`.)

The exception is `bs3`, which becomes `summernote.js` and `summernote.css`.

By running `pnpm dev`, you can test styles manually on web browsers via `/examples/summernote-<style>.html`.

To add a style, also register it in `vite.config.js`.
