#!/usr/bin/env node
// Tests the PUBLISHED packages, as a user gets them from npm, on every platform: variant groups
// (`hover:(a b)`) and compose (kbach.config.js) through
//   - the CDN: @kbach/browser from jsDelivr, in jsdom with the real network;
//   - a Vite build and a Next.js 16 build (Turbopack, then webpack) using @kbach/react;
//   - @kbach/react-native's JSX runtime on Expo Go's JS engine, on the native path and on the web.
//
//   npm run test:live                 the packages tagged beta
//   npm run test:live -- --tag latest  or any dist-tag / version
//   npm run test:live -- --keep        keep the temp project (always kept when a check fails)
//   npm run test:live -- --local       this workspace's packages, packed as npm publish would pack
//                                      them (build them first; no CDN check: it needs the published file)
//
// Everything is installed into a fresh temp folder, never from this workspace, so this is what
// a release really ships. Needs the network; not part of `npm test` or CI. Run it with --local
// before a publish, and as it is after one, once `npm view @kbach/<pkg> dist-tags` shows the new version.
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, cpSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const here = dirname(fileURLToPath(import.meta.url));
const fixtures = join(here, 'fixtures');
const argv = process.argv.slice(2);
const tag = argv.includes('--tag') ? argv[argv.indexOf('--tag') + 1] : 'beta';
const keep = argv.includes('--keep');
const local = argv.includes('--local');
const names = ['core-engine', 'react', 'react-native', 'browser'];

const dir = mkdtempSync(join(tmpdir(), 'kbach-live-'));
const write = (rel, text) => {
  mkdirSync(dirname(join(dir, rel)), { recursive: true });
  writeFileSync(join(dir, rel), text);
};
// (a shell only for npm/npx, which are .cmd files on Windows: it would split a label with spaces)
const run = (cmd, args, cwd = dir, env = {}) =>
  spawnSync(cmd, args, { cwd, encoding: 'utf-8', shell: process.platform === 'win32' && cmd !== 'node', env: { ...process.env, NO_COLOR: '1', ...env } });

console.log(`Kbach live test: ${local ? 'this workspace’s packages, packed' : `@kbach/*@${tag} from npm`}, in ${dir}\n`);

// 1. a project with the published packages (peer deps left out: react-native is stubbed below)
write('package.json', JSON.stringify({ name: 'kbach-live-test', private: true, type: 'module' }, null, 2));
const pack = (p) => {
  const packed = run('npm', ['pack', '--silent', '--pack-destination', dir], join(here, '..', '..', 'packages', p));
  if (packed.status !== 0) throw new Error(`npm pack failed in packages/${p}:\n${packed.stderr}`);
  return './' + packed.stdout.trim().split('\n').pop().trim();
};
const kbach = names.map((p) => (local ? pack(p) : `@kbach/${p}@${tag}`));
const tools = ['react@19', 'react-dom@19', 'react-test-renderer@19', 'vite@5', '@vitejs/plugin-react@4', 'next@16', 'jsdom@30'];
const install = run('npm', ['install', '--no-audit', '--no-fund', '--legacy-peer-deps', '--loglevel=error', ...kbach, ...tools]);
if (install.status !== 0) {
  console.error(`npm install failed:\n${install.stderr || install.stdout}`);
  process.exit(1);
}
const version = (p) => JSON.parse(readFileSync(join(dir, 'node_modules', '@kbach', p, 'package.json'), 'utf-8')).version;
for (const p of names) console.log(`  @kbach/${p.padEnd(12)} ${version(p)}`);
console.log('');

// 2. the apps: one component (fixtures/app/Card.jsx) and one kbach.config.mjs
cpSync(join(fixtures, 'build-check.mjs'), join(dir, 'build-check.mjs'));
cpSync(join(fixtures, 'cdn-check.mjs'), join(dir, 'cdn-check.mjs'));
cpSync(join(fixtures, 'rn-check.cjs'), join(dir, 'rn-check.cjs'));
cpSync(join(fixtures, 'rn-web-check.cjs'), join(dir, 'rn-web-check.cjs'));
mkdirSync(join(dir, 'node_modules', 'react-native'), { recursive: true });
cpSync(join(fixtures, 'rn-stub', 'index.js'), join(dir, 'node_modules', 'react-native', 'index.js'));
write('node_modules/react-native/package.json', JSON.stringify({ name: 'react-native', version: '0.0.0-stub', main: 'index.js' }));

for (const app of ['vite', 'next']) {
  cpSync(join(fixtures, 'app', 'kbach.config.mjs'), join(dir, app, 'kbach.config.mjs'));
}
cpSync(join(fixtures, 'app', 'Card.jsx'), join(dir, 'vite', 'src', 'Card.jsx'));
write('vite/index.html', '<!doctype html><html><head><title>live</title></head><body><div id="root"></div><script type="module" src="/src/main.jsx"></script></body></html>\n');
write('vite/src/kbach.css', '');
write('vite/src/main.jsx', "import { createRoot } from 'react-dom/client';\nimport './kbach.css';\nimport { Card } from './Card.jsx';\ncreateRoot(document.getElementById('root')).render(<><Card active /><Card /></>);\n");
write('vite/vite.config.mjs', "import { defineConfig } from 'vite';\nimport react from '@vitejs/plugin-react';\nimport { kbach } from '@kbach/react/vite';\nexport default defineConfig({ plugins: [kbach(), react()] });\n");

cpSync(join(fixtures, 'app', 'Card.jsx'), join(dir, 'next', 'app', 'Card.jsx'));
write('next/next.config.mjs', "import { withKbach } from '@kbach/react/next';\nexport default withKbach({});\n");
write('next/postcss.config.mjs', "export default { plugins: { '@kbach/react/postcss': {} } };\n");
write('next/app/globals.css', '/* kbach:start */\n/* kbach:end */\n');
write('next/app/layout.jsx', "import './globals.css';\nimport { KbachThemeScript } from '@kbach/react';\nexport default function RootLayout({ children }) {\n  return <html lang=\"en\" suppressHydrationWarning><head><KbachThemeScript /></head><body>{children}</body></html>;\n}\n");
write('next/app/page.jsx', "import { Card } from './Card.jsx';\nexport default function Page() {\n  return <main><Card active /><Card /></main>;\n}\n");

// 3. the checks
const results = [];
const step = (label, fn) => {
  const r = fn();
  const out = `${r.stdout ?? ''}`.trim();
  const ok = r.status === 0;
  results.push(ok);
  console.log(out || `${ok ? 'ok  ' : 'FAIL'} ${label}${ok ? '' : `\n${`${r.stderr ?? ''}`.trim().split('\n').slice(-15).join('\n')}`}`);
};
const build = (cwd, args, label) => {
  const b = run('npx', args, join(dir, cwd), { NEXT_TELEMETRY_DISABLED: '1' });
  if (b.status !== 0) return { status: 1, stdout: `FAIL ${label}: the build failed\n${`${b.stdout}\n${b.stderr}`.trim().split('\n').slice(-15).join('\n')}` };
  return run('node', ['build-check.mjs', join(dir, cwd, cwd === 'vite' ? 'dist' : '.next'), label]);
};

if (!local) step('CDN', () => run('node', ['cdn-check.mjs', version('browser')]));
step('Vite build', () => build('vite', ['vite', 'build'], 'Vite build'));
step('Next.js, Turbopack', () => build('next', ['next', 'build'], 'Next.js build, Turbopack'));
step('Next.js, webpack', () => {
  rmSync(join(dir, 'next', '.next'), { recursive: true, force: true });
  return build('next', ['next', 'build', '--webpack'], 'Next.js build, webpack');
});
step('React Native, js', () => run('node', ['rn-check.cjs', 'js']));
step('React Native, native', () => run('node', ['rn-check.cjs', 'native']));
step('React Native, web', () => run('node', ['rn-web-check.cjs']));

const failed = results.filter((ok) => !ok).length;
console.log(`\n${failed ? `${failed} of ${results.length} failed` : `all ${results.length} passed`}`);
if (failed || keep) console.log(`(the project is kept in ${dir})`);
else rmSync(dir, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
