// Copies Kbach's rules for AI assistants from their one source,
// packages/cli/src/aiRules.ts (AI_RULES), into:
//   - packages/{react,react-native,browser}/llms.txt (published with each package)
//   - the "For AI assistants" section of each package's README.md
//   - the first ```text block of apps/kbach-docs/content/ai-assistants.md and
//     content/km/ai-assistants.md (which the docs' llms.txt is built from)
//
//   node scripts/sync-ai-rules.mjs          write the copies
//   node scripts/sync-ai-rules.mjs --check  only report copies that differ (exit 1)
//
// apps/kbach-docs/tests/e2e/ai-rules.mjs runs the --check.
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

const START = '<!-- kbach:ai-rules:start -->';
const END = '<!-- kbach:ai-rules:end -->';
const readmeSection = `${START}
## For AI assistants

AI models learned Tailwind CSS, not Kbach. Give your assistant these rules (they're also in \`llms.txt\` in this package, and \`npx @kbach/cli ai\` writes them into your project's \`AGENTS.md\`):

\`\`\`text
${RULES}
\`\`\`
${END}`;

const wanted = new Map();
for (const [pkg, about] of Object.entries(PACKAGES)) {
  wanted.set(`packages/${pkg}/llms.txt`, `# @kbach/${pkg}\n\n> ${about} Part of Kbach.\n\n## Rules for AI assistants\n\n${RULES}\n`);
  const readmePath = `packages/${pkg}/README.md`;
  const readme = readFileSync(join(root, readmePath), 'utf-8').replace(/\r\n/g, '\n');
  const s = readme.indexOf(START);
  const e = readme.indexOf(END);
  const next =
    s !== -1 && e > s
      ? readme.slice(0, s) + readmeSection + readme.slice(e + END.length)
      : // before "## License", or at the end
        readme.includes('\n## License')
        ? readme.replace('\n## License', '\n' + readmeSection + '\n\n## License')
        : readme.trimEnd() + '\n\n' + readmeSection + '\n';
  wanted.set(readmePath, next);
}
for (const docs of ['apps/kbach-docs/content/ai-assistants.md', 'apps/kbach-docs/content/km/ai-assistants.md']) {
  const text = readFileSync(join(root, docs), 'utf-8').replace(/\r\n/g, '\n');
  wanted.set(docs, text.replace(/^```text\n[\s\S]*?^```/m, '```text\n' + RULES + '\n```'));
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
