// After tsup: the licenses of the libraries bundled into dist/cli.js, into
// dist/THIRD_PARTY_LICENSES.txt. They're in the file the CLI ships, not
// dependencies npm installs (npx has one small package to fetch), so their
// notices have to come with it. The list is what esbuild put in the bundle
// (its metafile), so it can't miss a library of a library.
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const metaPath = join(root, 'dist', 'metafile-cjs.json');
const { outputs } = JSON.parse(readFileSync(metaPath, 'utf-8'));
rmSync(metaPath);

const dirs = new Set();
for (const output of Object.values(outputs)) {
  for (const [input, { bytesInOutput }] of Object.entries(output.inputs)) {
    const m = /^(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//.exec(input.replace(/\\/g, '/'));
    if (m && bytesInOutput > 0) dirs.add(join(root, m[1]));
  }
}

const libraries = [...dirs].map((dir) => {
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf-8'));
  const files = readdirSync(dir).filter((f) => /^(licen[cs]e|copying|notice)/i.test(f));
  if (!files.length) throw new Error(`${pkg.name} is bundled into the CLI, but has no license file in ${dir}`);
  const text = files.map((f) => readFileSync(join(dir, f), 'utf-8').replace(/\r\n/g, '\n').trim()).join('\n\n');
  return { title: `${pkg.name} ${pkg.version} (${pkg.license})`, text };
});
if (!libraries.length || !existsSync(join(root, 'dist', 'cli.js'))) throw new Error('No bundled libraries found: did tsup write its metafile?');
libraries.sort((a, b) => (a.title < b.title ? -1 : 1));
const line = '-'.repeat(78);
writeFileSync(
  join(root, 'dist', 'THIRD_PARTY_LICENSES.txt'),
  '@kbach/cli is MIT-licensed. dist/cli.js also contains these libraries, under their own licenses.\n' + libraries.map((l) => `\n${line}\n${l.title}\n${line}\n\n${l.text}\n`).join(''),
);
console.log(`dist/THIRD_PARTY_LICENSES.txt: ${libraries.map((l) => l.title).join(', ')}`);
