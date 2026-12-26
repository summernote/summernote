import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { build, transformWithEsbuild } from 'vite';
import AdmZip from 'adm-zip';
import { banners, createBundleConfig, createConfig, targets, version } from '../vite.config.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const distDir = path.join(root, 'dist');
const publicDir = path.join(root, 'public');
const langDir = path.join(publicDir, 'lang');

// Vite resolves its root and the entries from the working directory
process.chdir(root);

// Clean once, before anything is written. Every step below runs in sequence, so
// that no build can remove or overwrite the output of another one.
fs.rmSync(distDir, { recursive: true, force: true });
fs.mkdirSync(distDir);

// fonts and plugins are published as they are
for (const dir of ['font', 'plugin']) {
  fs.cpSync(path.join(publicDir, dir), path.join(distDir, dir), { recursive: true });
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

    // point to the source from the place where the map is published
    map.sources = [`../../public/lang/${file}`];
    fs.writeFileSync(outFile, `${code.trimEnd()}\n//# sourceMappingURL=${path.basename(outFile)}.map\n`);
    fs.writeFileSync(`${outFile}.map`, JSON.stringify(map));
  }
}

// English is part of every bundle, so its source is a module in `src/js`, but it
// has always been published next to the other languages as well
for (const minify of [true, false]) {
  await build(createBundleConfig('/src/js/summernote-en-US.js', 'lang/summernote-en-US', { minify }));
}

for (const style of Object.keys(targets)) {
  await build(createConfig(style, { minify: true }));
  await build(createConfig(style, { minify: false }));
}

// Compress them all into a zip file for releasing. The archive is written after
// it is filled, so it does not contain itself.
const zip = new AdmZip();
const zipFilename = `summernote-${version}-dist.zip`;
console.log(`Compressing dist files into ${zipFilename} ...`);
zip.addLocalFolder(distDir);
zip.writeZip(path.join(distDir, zipFilename));

// The package is `"type": "module"` for the sake of its own scripts, but the
// published files are UMD. Without this, Node.js and bundlers parse them as ES
// modules, where `module` and `exports` do not exist.
fs.writeFileSync(path.join(distDir, 'package.json'), `${JSON.stringify({ type: 'commonjs' }, null, 2)}\n`);
