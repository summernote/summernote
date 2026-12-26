import fs from 'fs';
import path from 'path';
import postcss from 'postcss';
import autoprefixer from 'autoprefixer';

export default function vitePostCSSSourceMap({ banner = null } = {}) {
  const plugins = [autoprefixer];
  if (banner) {
    plugins.push({
      postcssPlugin: 'banner',
      OnceExit(root) {
        root.prepend(banner);
      },
    });
  }

  return {
    name: 'vite-postcss-sourcemap',
    // Return the promise so that the build waits for these files, and fails
    // when they cannot be processed.
    async writeBundle(options, bundle) {
      const cssFiles = Object.keys(bundle).filter(fileName => fileName.endsWith('.css'));

      await Promise.all(cssFiles.map(async(cssFile) => {
        const filePath = path.resolve(options.dir, cssFile);
        const css = fs.readFileSync(filePath, 'utf8');

        const result = await postcss(plugins).process(css, {
          from: cssFile,
          to: cssFile,
          map: { inline: false, annotation: true },
        });

        fs.writeFileSync(filePath, result.css);
        fs.writeFileSync(`${filePath}.map`, result.map.toString());

        console.log(`Generated source map for ${cssFile}`);
      }));
    },
  };
}
