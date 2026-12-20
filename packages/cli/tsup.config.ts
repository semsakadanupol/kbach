import { readFileSync } from 'node:fs';
import { defineConfig } from 'tsup';

const { version } = JSON.parse(readFileSync('package.json', 'utf-8'));

export default defineConfig({
  entry: { cli: 'src/cli.ts' },
  format: ['cjs'],
  platform: 'node',
  dts: false,
  clean: true,
  // One executable CommonJS file: the CLI is only run, never imported.
  banner: { js: '#!/usr/bin/env node' },
  // Bundled in, so npx fetches one package. scripts/bundle-licenses.mjs adds their licenses.
  noExternal: ['@clack/prompts', 'recast', '@babel/parser'],
  metafile: true,
  // `kbach --version` (src/version.ts)
  define: { __KBACH_CLI_VERSION__: JSON.stringify(version) },
});
