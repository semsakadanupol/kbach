import { readFileSync } from 'fs';
import { defineConfig } from 'tsup';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf-8')) as { version: string };

/**
 * ONE self-contained classic-script file, `dist/kbach.js`, for
 * `<script src="https://cdn.jsdelivr.net/npm/@kbach/browser">` (package.json's
 * `jsdelivr`/`unpkg` fields point here). IIFE, browser platform, with everything bundled in: @kbach/react's runtime modules (imported from
 * its src/, see AGENTS.md §2) and @kbach/core-engine's WASM glue, since a
 * plain script tag has no node_modules to resolve anything from.
 *
 * Bundling the glue is safe even though @kbach/react's tsup.config.ts
 * warns against it: the glue's own `import.meta.url` default lookup is
 * never reached, because src/index.ts always passes an explicit wasm URL.
 * scripts/copy-wasm.mjs puts the .wasm next to the bundle. No source map:
 * it would ship in the npm tarball for every installer, and debugging a
 * prototype page doesn't need one.
 *
 * Not minified, so what npm ships can be read and audited (security scanners,
 * Socket for one, mark a package down for minified code). Pages still get a
 * small file: jsDelivr minifies a package's default file itself when it isn't
 * already, and verify-bundle.mjs runs a minified copy too.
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
