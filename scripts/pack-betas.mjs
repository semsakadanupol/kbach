// Packs every npm package whose version isn't on npm yet into a folder, for
// .github/workflows/publish.yml, which publishes what it finds there:
//
//   node scripts/pack-betas.mjs <folder>
//
// Betas only: a version without "-beta." stops it, so a stable release can't go out by accident.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

// the engine first: kbach-react needs it on npm
const PACKAGES = ['core-engine', 'react', 'react-native', 'browser', 'icons', 'cli'];

const fail = (why) => {
  console.error(why);
  process.exit(1);
};

/** Whether npm has this version. A package npm doesn't know yet counts as no; any other error stops. */
async function isPublished(name, version) {
  const reply = await fetch(`https://registry.npmjs.org/${name}`, { headers: { accept: 'application/vnd.npm.install-v1+json' } });
  if (reply.status === 404) return false;
  if (!reply.ok) fail(`npm answered ${reply.status} for ${name}`);
  return version in (await reply.json()).versions;
}

const folder = process.argv[2] ?? fail('Say where to put the packages: node scripts/pack-betas.mjs <folder>');
const out = resolve(folder);
mkdirSync(out, { recursive: true });
if (readdirSync(out).length) fail(`${out} isn't empty`);

const root = resolve(import.meta.dirname, '..');
const manifests = PACKAGES.map((dir) => ({ dir, ...JSON.parse(readFileSync(join(root, 'packages', dir, 'package.json'), 'utf8')) }));
const stable = manifests.filter((m) => !/-beta\.\d+$/.test(m.version));
if (stable.length) fail(`Betas only, not ${stable.map((m) => `${m.name}@${m.version}`).join(', ')}`);

const waiting = [];
for (const m of manifests) {
  const published = await isPublished(m.name, m.version);
  console.log(`${m.name}@${m.version}: ${published ? 'already on npm' : 'to publish'}`);
  if (!published) waiting.push(m);
}

// a package may only need a Kbach version that's on npm or goes out with it
for (const m of waiting) {
  for (const [name, version] of Object.entries(m.dependencies ?? {})) {
    if (!name.startsWith('kbach-') || waiting.some((w) => w.name === name && w.version === version)) continue;
    if (!(await isPublished(name, version))) fail(`${m.name} needs ${name}@${version}, which isn't on npm`);
  }
}

for (const [i, m] of waiting.entries()) {
  // one command string: npm is npm.cmd on Windows, which needs a shell
  const packed = spawnSync(`npm pack --pack-destination "${out}"`, { cwd: join(root, 'packages', m.dir), stdio: ['ignore', 'ignore', 'inherit'], shell: true });
  if (packed.status !== 0) fail(`Couldn't pack ${m.name}`);
  waiting[i] = `${m.name}-${m.version}.tgz`;
}
// in the order to publish them
writeFileSync(join(out, 'order.txt'), waiting.map((file) => file + '\n').join(''));
console.log(waiting.length ? `\nPacked ${waiting.length}` : '\nNothing new to publish');
