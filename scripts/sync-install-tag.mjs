// While the packages are betas, a plain `npm install kbach-react` gives npm's `latest`, which isn't
// the beta. So every install command and script link in the READMEs, the AGENTS.md files and the AI
// rules says @beta. This puts it there, or takes it out once a package's version is stable:
//
//   node scripts/sync-install-tag.mjs            rewrite them
//   node scripts/sync-install-tag.mjs --check    fail if one is wrong (npm run verify:generated)
//
// The CLI does the same for what it installs and prints (packages/cli/src/version.ts).
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const packages = join(root, 'packages');
const check = process.argv.includes('--check');

/** '@beta' for a package whose version is a beta, by npm name. */
const tags = new Map();
const files = [join(root, 'README.md'), join(packages, 'cli', 'src', 'aiRules.ts')];
for (const dir of readdirSync(packages)) {
  const { name, version } = JSON.parse(readFileSync(join(packages, dir, 'package.json'), 'utf8'));
  tags.set(name, version.includes('-beta.') ? '@beta' : '');
  files.push(...['README.md', 'AGENTS.md'].map((file) => join(packages, dir, file)).filter(existsSync));
}

// after the command that installs or runs it, or in a CDN address; not one that names a version
const INSTALL = /((?:npx|npm (?:install|i)(?: -g)?|(?:pnpm|yarn|bun) add) |(?:cdn\.jsdelivr\.net\/npm|unpkg\.com)\/)(kbach-[a-z-]+)(?:@beta)?(?![\w@-]|\.\w)/g;

const wrong = [];
for (const file of files) {
  const text = readFileSync(file, 'utf8');
  const synced = text.replace(INSTALL, (all, before, name) => (tags.has(name) ? before + name + tags.get(name) : all));
  if (synced === text) continue;
  wrong.push(relative(root, file).replaceAll('\\', '/'));
  if (!check) writeFileSync(file, synced);
}

if (check && wrong.length) {
  console.error(`These show the wrong npm tag for a package's version: ${wrong.join(', ')}\nRun node scripts/sync-install-tag.mjs, then node scripts/sync-ai-rules.mjs`);
  process.exit(1);
}
console.log(wrong.length ? `updated ${wrong.join(', ')}` : 'every install command has the right npm tag');
