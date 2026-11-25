// `npm run build`: the browser and Node WASM builds (wasm-pack), then the
// Android .so files when the NDK is available. Every cargo run gets
// rustEnv() (see rust-env.mjs: no build machine's paths in the binaries).
import { rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { rustEnv } from './rust-env.mjs';

const env = rustEnv();
// One command string: wasm-pack can be a .cmd shim on Windows, which needs a
// shell, and these arguments are all fixed, so nothing needs escaping.
function run(cmd, args) {
  const result = spawnSync([cmd, ...args].join(' '), { stdio: 'inherit', env, shell: true });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

run('wasm-pack', ['build', '--target', 'web', '--out-dir', 'dist']);
run('wasm-pack', ['build', '--target', 'nodejs', '--out-dir', 'dist-node']);
// wasm-pack writes a .gitignore of "*" into each, which would hide them from npm pack.
rmSync('dist/.gitignore', { force: true });
rmSync('dist-node/.gitignore', { force: true });
run('node', ['scripts/build-android-if-available.mjs']);
