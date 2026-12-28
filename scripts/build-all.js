import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { build, transformWithEsbuild } from 'vite';
import { zipSync } from 'fflate';
import { assemblePackage } from './assemble-package.js';
import { banners, createBundleConfig, createConfig, targets, version } from '../vite.config.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const packageDir = path.join(root, 'packages/summernote');
const distDir = path.join(packageDir, 'build/dist');
const langDir = path.join(root, 'packages/lang/src');

// Clean once, before anything is written. Every step below runs in sequence, so
// that no build can remove or overwrite the output of another one.
assemblePackage();
fs.mkdirSync(distDir);

// fonts and plugins are published as they are
fs.cpSync(path.join(packageDir, 'font'), path.join(distDir, 'font'), { recursive: true });
const { devDependencies } = JSON.parse(fs.readFileSync(path.join(packageDir, 'package.json'), 'utf-8'));
for (const name of Object.keys(devDependencies)) {
  const [, plugin] = /^@summernote\/plugin-(.+)$/.exec(name) || [];
  if (!plugin) continue;
  fs.cpSync(path.join(root, `packages/plugin-${plugin}/src`), path.join(distDir, 'plugin', plugin), { recursive: true });
}

// languages are published both readable and minified
fs.mkdirSync(path.join(distDir, 'lang'));
for (const file of fs.readdirSync(langDir).filter(name => name.endsWith('.js'))) {
  const source = fs.readFileSync(path.join(langDir, file), 'utf-8');

  for (const minify of [false, true]) {
    const outFile = path.join(distDir, 'lang', minify ? file.replace(/\.js$/, '.min.js') : file);
    const { code, map } = await transformWithEsbuild(source, path.join(langDir, file), {
      banner: minify ? banners.minimal : banners.default,
      charset: 'utf8',
      minify,
      sourcemap: true,
      target: 'es2015',
    });

    // The source is not in the package. This names its place in the repository.
    map.sources = [`../../packages/lang/src/${file}`];
    fs.writeFileSync(outFile, `${code.trimEnd()}\n//# sourceMappingURL=${path.basename(outFile)}.map\n`);
    fs.writeFileSync(`${outFile}.map`, JSON.stringify(map));
  }
}

// English is part of every bundle, so its source is a module in `src/js`, but it
// has always been published next to the other languages as well
for (const minify of [true, false]) {
  await build(createBundleConfig('/src/js/summernote-en-US.ts', 'lang/summernote-en-US', { minify }));
}

for (const style of Object.keys(targets)) {
  await build(createConfig(style, { minify: true }));
  await build(createConfig(style, { minify: false }));
}

// Types of the public API. Every bundle has the same one, so each gets a file that
// TypeScript finds next to it and that refers to the shared types.
const tsc = path.join(root, 'node_modules/typescript/bin/tsc');
execFileSync(process.execPath, [tsc, '--project', path.join(root, 'tsconfig.types.json')], { stdio: 'inherit' });
for (const name of Object.values(targets).flatMap(target => [target, `${target}.min`])) {
  fs.writeFileSync(path.join(distDir, `${name}.d.ts`), "export * from './types/types';\n");
}

// Compress them all into a zip file for releasing. The archive is written after
// it is filled, so it does not contain itself.
const zipFilename = `summernote-${version}-dist.zip`;
console.log(`Compressing dist files into ${zipFilename} ...`);
const entries = {};
for (const name of fs.readdirSync(distDir, { recursive: true }).sort()) {
  const file = path.join(distDir, name);
  const stat = fs.statSync(file);
  const isDirectory = stat.isDirectory();
  // not the mode of the file: Windows has none that other systems could use
  const mode = isDirectory ? 0o40755 : 0o100644;

  // zip paths use slashes on every platform, and a trailing one for directories
  entries[name.split(path.sep).join('/') + (isDirectory ? '/' : '')] = [
    isDirectory ? new Uint8Array() : fs.readFileSync(file),
    // Unix file modes, or some tools extract unreadable files
    { mtime: stat.mtime, os: 3, attrs: (mode << 16) >>> 0, level: isDirectory ? 0 : 6 },
  ];
}
fs.writeFileSync(path.join(distDir, zipFilename), zipSync(entries));

// The package is `"type": "module"` for the sake of its own scripts, but the
// published files are UMD. Without this, Node.js and bundlers parse them as ES
// modules, where `module` and `exports` do not exist.
fs.writeFileSync(path.join(distDir, 'package.json'), `${JSON.stringify({ type: 'commonjs' }, null, 2)}\n`);
