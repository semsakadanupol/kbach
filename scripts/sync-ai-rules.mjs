// Copies the AI rules from packages/cli/src/aiRules.ts into each package's llms.txt. The docs keep
// their own copy, which their tests compare with @kbach/react's llms.txt.
//
//   node scripts/sync-ai-rules.mjs          write the copies
//   node scripts/sync-ai-rules.mjs --check  report copies that differ (exit 1)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const check = process.argv.includes('--check');

const source = readFileSync(join(root, 'packages/cli/src/aiRules.ts'), 'utf-8');
const RULES = source.match(/export const AI_RULES = String\.raw`([\s\S]*?)`;/)[1];

const PACKAGES = {
  react: 'React on the web (Vite, Next.js, PostCSS): class names compiled into a CSS file when you build.',
  'react-native': 'React Native and Expo: class names turned into React Native styles when each element renders.',
  browser: 'Plain HTML pages: one script tag from a CDN styles the page in the browser.',
};

const wanted = new Map();
for (const [pkg, about] of Object.entries(PACKAGES)) {
  wanted.set(`packages/${pkg}/llms.txt`, `# @kbach/${pkg}\n\n> ${about} Part of Kbach.\n\n## Rules for AI assistants\n\n${RULES}\n`);
}

let differ = 0;
for (const [path, content] of wanted) {
  const full = join(root, path);
  const now = existsSync(full) ? readFileSync(full, 'utf-8').replace(/\r\n/g, '\n') : null;
  if (now === content) continue;
  differ++;
  if (check) console.log('out of date: ' + path);
  else {
    writeFileSync(full, content);
    console.log('wrote ' + path);
  }
}
if (check) {
  console.log(differ ? differ + ' file(s) differ from packages/cli/src/aiRules.ts; run: node scripts/sync-ai-rules.mjs' : 'all copies of the AI rules match');
  process.exit(differ ? 1 : 0);
}
