import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { jqueryPackage } from '../../support/jquery.js';

export const root = fileURLToPath(new URL('../../../', import.meta.url));

// Requests are answered by route(), so nothing listens here and no port can
// collide. localhost makes the page a secure context, as the clipboard needs.
export const origin = 'http://localhost';

/** The assembled package, which is what users get. */
export const dist = 'packages/summernote/build/dist';

// Only these directories are reachable from a test page.
const served = [dist, `node_modules/${jqueryPackage}/dist`, 'node_modules/bootstrap/dist',
  'node_modules/bootstrap3/dist', 'node_modules/bootstrap4/dist'];

const contentTypes = {
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.map': 'application/json',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.eot': 'application/vnd.ms-fontobject',
};

function pageHtml({ file, css, js }, isQuirky) {
  const styleTag = (href) => `<link rel="stylesheet" href="/${href}">`;
  const scriptTag = (src) => `<script src="/${src}"></script>`;

  return [
    isQuirky ? '' : '<!DOCTYPE html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    '<title>summernote</title>',
    '<link rel="icon" href="data:,">',
    ...[...css, `${dist}/${file}.css`].map(styleTag),
    ...[`node_modules/${jqueryPackage}/dist/jquery.js`, ...js, `${dist}/${file}.js`].map(scriptTag),
    '</head>',
    '<body>',
    '<div id="summernote"></div>',
    '</body>',
    '</html>',
  ].join('\n');
}

/**
 * Serve a page holding one build from the working tree. Any other request is
 * blocked and shows up as a failed one: the tests never reach the network.
 *
 * @param {import('@playwright/test').BrowserContext} context
 * @param {Object} style - an entry of `styles`
 * @param {Boolean} [isQuirky] - leave out the doctype, as old sites do
 */
export async function serve(context, style, isQuirky = false) {
  await context.route('**/*', async(route) => {
    const url = new URL(route.request().url());

    if (url.origin !== origin) {
      return route.abort('blockedbyclient');
    }
    if (url.pathname === '/') {
      return route.fulfill({ contentType: 'text/html', body: pageHtml(style, isQuirky) });
    }

    const file = path.join(root, decodeURIComponent(url.pathname));
    const isServed = served.some((dir) => file.startsWith(path.join(root, dir) + path.sep));
    const body = isServed ? await fs.readFile(file).catch(() => null) : null;

    if (body === null) {
      return route.fulfill({ status: 404, body: 'Not found' });
    }
    return route.fulfill({
      contentType: contentTypes[path.extname(file)] || 'application/octet-stream',
      body,
    });
  });
}
