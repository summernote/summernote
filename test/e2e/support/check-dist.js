import fs from 'node:fs';
import path from 'node:path';
import { dist, root } from './site.js';
import { styles } from './styles.js';

/**
 * The tests load the built files, so stop early, and say why, without them.
 */
export default function checkDist() {
  const missing = Object.values(styles)
    .flatMap(({ file }) => [`${dist}/${file}.js`, `${dist}/${file}.css`])
    .filter((file) => !fs.existsSync(path.join(root, file)));

  if (missing.length) {
    throw new Error(
      `The end-to-end tests run against the built files, and these are missing:\n` +
      missing.map((file) => `  ${file}\n`).join('') +
      `Run "pnpm build" first.`
    );
  }
}
