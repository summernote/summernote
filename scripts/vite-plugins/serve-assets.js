import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const packages = fileURLToPath(new URL('../../packages', import.meta.url));

const contentTypes = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.eot': 'application/vnd.ms-fontobject',
  '.ttf': 'font/ttf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

const routes = [
  { pattern: /^\/plugin\/([\w-]+)\/(.+)$/, locate: ([, name, file]) => [`plugin-${name}/src`, file] },
  { pattern: /^\/lang\/(.+)$/, locate: ([, file]) => ['lang/src', file] },
  // The font URLs are relative to the published CSS file (`./font/...`), but Vite
  // injects the styles into the page. The browser then resolves them from the
  // page's directory, so answer for any page.
  { pattern: /^\/(?:.+\/)?font\/(summernote\.(?:eot|ttf|woff2?))$/, locate: ([, file]) => ['summernote/font', file] },
];

/**
 * return the file for the path of a URL, or null if there is none in the
 * directory of its route
 */
function findFile(pathname) {
  for (const { pattern, locate } of routes) {
    const match = pathname.match(pattern);

    if (match) {
      const [dir, name] = locate(match);
      const root = path.join(packages, dir);
      const file = path.join(root, name);
      const isInside = file.startsWith(root + path.sep) && !name.includes('\0');

      return isInside && fs.statSync(file, { throwIfNoEntry: false })?.isFile() ? file : null;
    }
  }
  return null;
}

/**
 * Serve the plugins, languages and fonts at the URLs that they have in `dist`,
 * and as they are: they are plain scripts, not modules.
 */
export function serveAssets() {
  return {
    name: 'summernote-serve-assets',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        let file = null;

        try {
          file = findFile(decodeURIComponent(req.url.split(/[?#]/)[0]));
        } catch (error) {
          // a malformed URL is not one of ours
          if (!(error instanceof URIError)) {
            return next(error);
          }
        }
        if (!file) {
          return next();
        }

        res.setHeader('Content-Type', contentTypes[path.extname(file)] || 'application/octet-stream');
        res.setHeader('Cache-Control', 'no-cache');
        res.end(fs.readFileSync(file));
      });
    },
  };
}
