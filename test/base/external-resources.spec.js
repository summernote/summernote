import { describe, expect, it } from 'vitest';

// Not /index.html: vitest serves its own page there, so it cannot be imported.
const pages = import.meta.glob(
  ['/examples/**/*.html', '/packages/summernote/src/styles/**/*.html'],
  { query: '?raw', import: 'default', eager: true }
);

// Only for resources that cannot have a hash, by exact URL and with a reason.
const ALLOWED = [
  // Google Fonts generates this CSS for each browser, so its bytes differ.
  'https://fonts.googleapis.com/css?family=Coming+Soon',
];

const INTEGRITY = /^sha(256|384|512)-[A-Za-z0-9+/]+={0,2}$/;

/**
 * return the tags that load an external script or stylesheet without a pinned hash
 */
function findUnpinned(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');

  return Array.from(doc.querySelectorAll('script[src], link[rel~="stylesheet" i][href]')).filter((node) => {
    const url = (node.getAttribute('src') || node.getAttribute('href')).trim();
    const isExternal = /^([a-z][a-z\d+.-]*:|[\\/]{2})/i.test(url);

    if (!isExternal || ALLOWED.includes(url)) {
      return false;
    }

    // Without crossorigin the browser cannot check the hash and blocks the file.
    return !(url.startsWith('https://') &&
      INTEGRITY.test(node.getAttribute('integrity') || '') &&
      node.getAttribute('crossorigin') === 'anonymous');
  }).map((node) => node.outerHTML);
}

describe('external scripts and stylesheets of the html pages', () => {
  it('should find the pages', () => {
    const paths = Object.keys(pages);
    expect(paths).toContain('/examples/summernote-bs5.html');
    expect(paths).toContain('/packages/summernote/src/styles/bs5/summernote-bs5.html');
  });

  it.each(Object.keys(pages))('should have an integrity hash in %s', (path) => {
    expect(findUnpinned(pages[path])).toEqual([]);
  });

  it('should detect a missing hash', () => {
    const hash = 'integrity="sha384-AAAA"';

    [
      '<script src="https://cdn.test/a.js"></script>',
      '<script src="//cdn.test/a.js"></script>',
      `<script src="http://cdn.test/a.js" ${hash} crossorigin="anonymous"></script>`,
      `<script src="https://cdn.test/a.js" ${hash}></script>`,
      '<script src="https://cdn.test/a.js" integrity="" crossorigin="anonymous"></script>',
      '<link href="https://cdn.test/a.css" rel="stylesheet">',
    ].forEach((html) => expect(findUnpinned(html), html).toHaveLength(1));

    [
      `<script src="https://cdn.test/a.js" ${hash} crossorigin="anonymous"></script>`,
      '<script type="module" src="/src/a.js"></script>',
      '<link rel="stylesheet" href="./a.css">',
      '<a href="https://cdn.test/">link</a>',
    ].forEach((html) => expect(findUnpinned(html), html).toEqual([]));
  });
});
