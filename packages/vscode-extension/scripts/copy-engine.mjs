// Copies the engine's Node build into dist/, next to extension.js. In this monorepo
// `@kbach/core-engine` is a workspace link, which an installed .vsix doesn't have (see
// src/engine.ts).
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const thisDir = dirname(fileURLToPath(import.meta.url));
const distNode = join(thisDir, '..', '..', 'core-engine', 'dist-node');
const outDir = join(thisDir, '..', 'dist');

mkdirSync(outDir, { recursive: true });

for (const file of ['kbach_core_engine.js', 'kbach_core_engine_bg.wasm']) {
  const src = join(distNode, file);
  if (!existsSync(src)) {
    console.error(`Missing ${src} — run "npm run build" in packages/core-engine first.`);
    process.exit(1);
  }
  copyFileSync(src, join(outDir, file));
}

console.log(`Copied the Node-target WASM engine into ${outDir}`);
