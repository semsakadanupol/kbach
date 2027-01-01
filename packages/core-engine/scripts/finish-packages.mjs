// After wasm-pack: takes out what it adds for publishing dist/ and dist-node/
// as packages of their own. They ship inside kbach-core-engine, whose own
// package.json, README and LICENSE are the real ones: wasm-pack's copies named
// another package, "kbach-core-engine 0.0.0", inside it (and its .gitignore of
// "*" would hide the files from npm pack).
//
// dist-node/ is CommonJS inside a package of "type": "module", so it keeps a
// package.json that says only that. dist/ needs none: the package's own covers
// it, with the "sideEffects" wasm-pack's had.
import { rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ADDED_BY_WASM_PACK = ['.gitignore', 'LICENSE', 'README.md', 'package.json'];
for (const dir of ['dist', 'dist-node']) {
  for (const file of ADDED_BY_WASM_PACK) rmSync(join(root, dir, file), { force: true });
}
writeFileSync(join(root, 'dist-node', 'package.json'), '{\n  "type": "commonjs"\n}\n');
