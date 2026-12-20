import { defineConfig } from 'tsup';

export default defineConfig({
  entry: { extension: 'src/extension.ts' },
  format: ['cjs'],
  platform: 'node',
  dts: false,
  clean: true,
  // "vscode" comes from the editor. The engine's glue finds its .wasm next to itself, so it stays a
  // separate file.
  external: ['vscode', '@kbach/core-engine', '@kbach/core-engine/node'],
});
