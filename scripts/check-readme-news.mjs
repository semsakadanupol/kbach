// Every package's README opens with what's new in the version in its package.json: a
// "## What's new in <version>" heading first, then a line for each change. Run before publishing
// (part of `npm run verify:generated`).
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const packages = join(import.meta.dirname, '..', 'packages');
const KINDS = ['New', 'Changed', 'Fixed', 'Docs'];
const problems = [];

for (const folder of readdirSync(packages)) {
  const read = (file) => readFileSync(join(packages, folder, file), 'utf8');
  const { version } = JSON.parse(read('package.json'));
  const sections = read('README.md').replace(/\r\n/g, '\n').split(/^## /m).slice(1);
  const [heading, ...lines] = sections[0]?.split('\n') ?? [];
  if (heading !== `What's new in ${version}`) {
    problems.push(`${folder}: the README's first heading is "${heading}", not "What's new in ${version}"`);
  } else if (!lines.some((line) => KINDS.some((kind) => line.startsWith(`- **${kind}:** `)))) {
    problems.push(`${folder}: no line starts with ${KINDS.map((kind) => `"- **${kind}:**"`).join(', ')}`);
  }
}

if (problems.length) {
  console.error(problems.join('\n') + "\nWrite what changed since the last publish: see \"Each README opens with what's new\" in AGENTS.md");
  process.exit(1);
}
console.log("every README opens with what's new in its version");
