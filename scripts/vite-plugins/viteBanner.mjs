/**
 * Prepends a banner to each script.
 *
 * Rollup's `output.banner` is dropped when esbuild lowers or minifies the code
 * afterwards, and writing to the files once they are built would leave their
 * source maps behind by the height of the banner. So add it here, and shift the
 * source map along with it: each `;` stands for a generated line.
 */
export default function viteBanner(banner) {
  const text = `${banner}\n`;
  const offset = ';'.repeat(text.split('\n').length - 1);

  return {
    name: 'vite-banner',
    enforce: 'post',
    generateBundle(options, bundle) {
      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== 'chunk') continue;
        chunk.code = text + chunk.code;

        const asset = bundle[chunk.sourcemapFileName];
        if (asset) {
          const map = JSON.parse(asset.source);
          map.mappings = offset + map.mappings;
          asset.source = JSON.stringify(map);
        }
      }
    },
  };
}
