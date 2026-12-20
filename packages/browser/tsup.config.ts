import { readFileSync } from 'fs';
import { defineConfig } from 'tsup';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf-8')) as { version: string };

/**
 * One classic script, `dist/kbach.js`, with everything bundled in: @kbach/react's runtime (from its
 * src/) and the engine's glue. A script tag has no node_modules to load them from.
 *
 * The glue's own `import.meta.url` lookup never runs, because src/index.ts always passes the .wasm
 * URL. Not minified, so what npm ships can be read (jsDelivr minifies it for pages). No source map.
 */
export default defineConfig({
  entry: { kbach: 'src/index.ts' },
  outDir: 'dist',
  format: ['iife'],
  platform: 'browser',
  target: 'es2020',
  minify: false,
  sourcemap: false,
  dts: false,
  clean: true,
  noExternal: [/.*/],
  outExtension: () => ({ js: '.js' }),
  // src/wasmUrl.ts pins a CDN package-root URL's .wasm to THIS exact
  // version, so the binary always matches the glue bundled here.
  define: { __KBACH_BROWSER_VERSION__: JSON.stringify(version) },
});
