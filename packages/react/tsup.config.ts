import { defineConfig } from 'tsup';

export default defineConfig({
  // Named entries, so each file matches its package.json export (vite-plugin/index.ts would
  // otherwise become a second dist/index.js).
  entry: {
    index: 'src/index.ts',
    'jsx-runtime': 'src/jsx-runtime.tsx',
    'jsx-dev-runtime': 'src/jsx-dev-runtime.tsx',
    'vite-plugin': 'src/vite-plugin/index.ts',
    'postcss-plugin': 'src/postcss-plugin/index.ts',
    tools: 'src/tools/index.ts',
    loader: 'src/loader.ts',
    next: 'src/next.ts',
  },
  format: ['esm', 'cjs'],
  dts: true,
  clean: true,
  // The engine's glue finds its .wasm next to itself, so it stays a dependency, not bundled. "vite"
  // and "postcss" are only used by the plugin entries.
  external: ['@kbach/core-engine', '@kbach/core-engine/node', 'vite', 'postcss'],
});
