// After tsup: writes the licenses of the libraries bundled into dist/cli.js to
// dist/THIRD_PARTY_LICENSES.txt. The list comes from esbuild's metafile, so nothing is missed.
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
if (!libraries.length || !existsSync(join(root, 'dist', 'cli.js'))) {
  throw new Error('No bundled libraries found: did tsup write its metafile?');
}
libraries.sort((a, b) => (a.title < b.title ? -1 : 1));

const intro = 'kbach-cli is MIT-licensed. dist/cli.js also contains these libraries, under their own licenses.\n';
const line = '-'.repeat(78);
const sections = libraries.map(({ title, text }) => `\n${line}\n${title}\n${line}\n\n${text}\n`);
writeFileSync(join(root, 'dist', 'THIRD_PARTY_LICENSES.txt'), intro + sections.join(''));
console.log(`dist/THIRD_PARTY_LICENSES.txt: ${libraries.map((l) => l.title).join(', ')}`);
