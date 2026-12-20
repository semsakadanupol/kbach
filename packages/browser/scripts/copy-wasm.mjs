#!/usr/bin/env node
// Copies the engine's .wasm next to dist/kbach.js, where src/index.ts looks for it.
//
// It finds @kbach/core-engine the way @kbach/react's wasmLoader.ts does, since that's where the
// bundled glue comes from: the glue and the .wasm must be the same copy.
import { copyFileSync, existsSync, mkdirSync } from 'fs';
import { createRequire } from 'module';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const pkgDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const fromReact = createRequire(join(pkgDir, '..', 'react', 'src', 'wasmLoader.ts'));
const source = join(dirname(fromReact.resolve('@kbach/core-engine')), 'kbach_core_engine_bg.wasm');
if (!existsSync(source)) {
  console.error(`copy-wasm: ${source} not found. Build or install @kbach/core-engine first.`);
  process.exit(1);
}
const outDir = join(pkgDir, 'dist');
mkdirSync(outDir, { recursive: true });
copyFileSync(source, join(outDir, 'kbach_core_engine_bg.wasm'));
console.log(`Copied the WASM engine (${source}) into ${outDir}`);
