/**
 * Compares two tarballs of the package: the list of files, then their contents.
 * The date in the banners is ignored, as it is that of the build.
 *
 *   node ./scripts/compare-package.js old.tgz new.tgz
 */
import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

function readPackage(tarball, dir) {
  fs.mkdirSync(dir);
  // a relative name, as some versions of tar take `C:` for a host
  execFileSync('tar', ['-xzf', path.basename(tarball), '-C', dir], { cwd: path.dirname(path.resolve(tarball)) });

  return new Map(fs.readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile())
    .map(entry => path.join(entry.parentPath, entry.name))
    .map(file => [
      path.relative(dir, file).split(path.sep).join('/'),
      // latin1 keeps every byte, so this is fine for fonts as well
      fs.readFileSync(file, 'latin1').replace(/\bDate: \d{4}-\d\d-\d\dT[\d:.]+Z/g, 'Date:'),
    ]));
}

if (process.argv.length !== 4) {
  console.error('Usage: node ./scripts/compare-package.js old.tgz new.tgz');
  process.exit(2);
}

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'summernote-compare-'));
try {
  const [before, after] = process.argv.slice(2).map((tarball, index) => readPackage(tarball, path.join(tempDir, `${index}`)));
  const differences = [
    ...[...before.keys()].filter(file => !after.has(file)).map(file => `missing  ${file}`),
    ...[...after.keys()].filter(file => !before.has(file)).map(file => `added    ${file}`),
    ...[...before.keys()].filter(file => after.has(file) && after.get(file) !== before.get(file)).map(file => `differs  ${file}`),
  ];

  if (differences.length) {
    console.log(differences.sort().join('\n'));
    process.exitCode = 1;
  } else {
    console.log(`The packages are the same: ${after.size} files.`);
  }
} finally {
  fs.rmSync(tempDir, { recursive: true, force: true });
}
