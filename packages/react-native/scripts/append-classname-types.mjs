#!/usr/bin/env node
// Appends rnClassNameTypes.ts (the `className?: string` type for react-native) to the end of
// dist/index.d.ts and dist/index.web.d.ts.
//
// An `import './rnClassNameTypes'` doesn't work: tsup's d.ts rollup sometimes drops a
// side-effect-only type import with no error. Appending after the build always works.
//
// Run after tsup, from the "build" script.

import { readFileSync, appendFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const thisDir = dirname(fileURLToPath(import.meta.url));
const pkgRoot = join(thisDir, '..');

const augmentation = readFileSync(join(pkgRoot, 'src/rnClassNameTypes.ts'), 'utf-8');

for (const target of ['dist/index.d.ts', 'dist/index.web.d.ts']) {
  const path = join(pkgRoot, target);
  if (!existsSync(path)) {
    console.error(`append-classname-types.mjs: ${target} doesn't exist — did tsup's dts build run first?`);
    process.exit(1);
  }
  appendFileSync(path, `\n${augmentation}`);
  console.log(`Appended className type augmentation to ${target}`);
}
