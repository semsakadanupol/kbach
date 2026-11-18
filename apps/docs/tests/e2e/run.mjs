// Runs every end-to-end check against a production build of the docs site.
//
//   npm run test:e2e              build, then run all suites
//   npm run test:e2e -- layout    only the suites whose file name contains "layout"
//
// Each suite is a plain Node script driving Chromium through Playwright. It
// prints one "OK" / "FAIL" line per check and exits non-zero on a failure.
// They expect the built site on http://localhost:5176 (this script serves
// dist/ there with vite preview) and write screenshots under ./shots.
import { spawn } from 'node:child_process';
import { mkdirSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const docs = join(here, '..', '..');
const PORT = 5176;
const filter = process.argv[2] ?? '';

const suites = readdirSync(here)
  .filter((f) => f.endsWith('.mjs') && f !== 'run.mjs' && f.includes(filter))
  .sort();
if (suites.length === 0) {
  console.error('No suite matches "' + filter + '"');
  process.exit(1);
}

// Vite's own script, run by this Node with no shell between: killing the
// child then really stops the server (through npx and a shell, the server
// outlived this script and kept the port).
const vite = join(dirname(createRequire(join(docs, 'package.json')).resolve('vite/package.json')), 'bin', 'vite.js');
const server = spawn(process.execPath, [vite, 'preview', '--port', String(PORT), '--strictPort'], { cwd: docs, stdio: 'pipe' });
let serverLog = '';
await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('vite preview did not start:\n' + serverLog)), 30_000);
  const onData = (d) => {
    serverLog += d;
    if (serverLog.includes(':' + PORT)) {
      clearTimeout(timer);
      resolve();
    }
  };
  server.stdout.on('data', onData);
  server.stderr.on('data', onData);
  server.on('exit', (code) => reject(new Error('vite preview exited (' + code + '). Is port ' + PORT + ' free, and is there a build?\n' + serverLog)));
});
const stopServer = () => server.exitCode === null && server.kill();
process.on('exit', stopServer);

mkdirSync(join(here, 'shots'), { recursive: true });
const results = [];
for (const suite of suites) {
  const started = Date.now();
  const out = await new Promise((resolve) => {
    let text = '';
    const child = spawn(process.execPath, [suite], { cwd: here, stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.on('data', (d) => (text += d));
    child.stderr.on('data', (d) => (text += d));
    child.on('exit', (code) => resolve({ code, text }));
  });
  const ok = (out.text.match(/^OK /gm) ?? []).length;
  const failed = out.text.split('\n').filter((l) => l.startsWith('FAIL '));
  const passed = out.code === 0 && failed.length === 0 && ok > 0;
  results.push(passed);
  console.log((passed ? 'PASS ' : 'FAIL ') + suite.padEnd(36) + String(ok).padStart(3) + ' checks  ' + ((Date.now() - started) / 1000).toFixed(1) + 's');
  if (!passed) console.log(failed.length ? failed.join('\n') : out.text.split('\n').slice(-15).join('\n'));
}

stopServer();
const failures = results.filter((p) => !p).length;
console.log(failures ? failures + ' of ' + results.length + ' suites FAILED' : 'All ' + results.length + ' suites passed');
process.exit(failures ? 1 : 0);
