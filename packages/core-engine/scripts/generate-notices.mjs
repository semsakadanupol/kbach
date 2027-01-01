#!/usr/bin/env node
// Copies the repo root's THIRD_PARTY_NOTICES.md into a package, so the
// Tailwind CSS MIT notice ships inside every npm package / .vsix that
// contains the engine (an npm package can only include files from its own
// folder). The root file is the single source; verify-generated.mjs fails
// CI if a committed copy drifts from it.
//
// A .txt path gets plain text. The npm packages' builds write
// dist/THIRD_PARTY_LICENSES.txt, as the CLI does: with the .md at the top of a
// package, Socket scored its license 80, and the CLI's 100.
//
// Usage: node generate-notices.mjs <output-path-relative-to-cwd>
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const outputArg = process.argv[2];
if (!outputArg) {
  console.error('Usage: node generate-notices.mjs <output-path-relative-to-cwd>');
  process.exit(1);
}
const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const source = readFileSync(join(repoRoot, 'THIRD_PARTY_NOTICES.md'), 'utf-8').replace(/\r\n/g, '\n');
const header =
  '<!-- GENERATED from the repo root THIRD_PARTY_NOTICES.md by packages/core-engine/scripts/generate-notices.mjs. ' +
  'Edit the root file, then regenerate. -->\n\n';
const out = join(process.cwd(), outputArg);
mkdirSync(dirname(out), { recursive: true });

/** The notices without their Markdown: no code fences, comments or heading marks. */
function plainText() {
  return source
    .replace(/^(?:```|<!--.*-->)\n/gm, '')
    .replace(/^#+ /gm, '')
    .replace(/\n{3,}/g, '\n\n');
}

writeFileSync(out, outputArg.endsWith('.txt') ? plainText() : header + source);
console.log(`Wrote ${out}`);
