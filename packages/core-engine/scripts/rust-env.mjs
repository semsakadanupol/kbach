// The environment every engine build runs cargo with (wasm-pack's two
// builds, the Android .so files, and verify-generated's .so drift check).
//
// Rust writes source file paths into the binary for panic messages: the
// crate's own files, every dependency under CARGO_HOME, and the standard
// library under RUSTUP_HOME. Built as-is on a maintainer's machine, the
// published .wasm and .so files carried that machine's home folder (and so
// its user name) through core-engine 1.0.0-beta.23. --remap-path-prefix
// rewrites those prefixes to neutral ones. The paths come from this machine
// at build time, so no one's home folder is written into the repo, and the
// output is the same on every machine (verify-generated compares bytes).
//
// CARGO_ENCODED_RUSTFLAGS (flags separated by 0x1f), not RUSTFLAGS, so a
// path with a space in it stays one flag. Any RUSTFLAGS already set are kept.
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const crateDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export function rustEnv(base = process.env) {
  const home = homedir();
  // When several prefixes match a path, rustc uses the LAST one given, so the
  // broad home folder comes first and the more specific folders after it.
  const remaps = [
    [home, '/home'],
    [crateDir, '/kbach-core-engine'],
    [base.RUSTUP_HOME || join(home, '.rustup'), '/rustup'],
    [base.CARGO_HOME || join(home, '.cargo'), '/cargo'],
  ];
  const existing = base.CARGO_ENCODED_RUSTFLAGS
    ? base.CARGO_ENCODED_RUSTFLAGS.split('\x1f')
    : (base.RUSTFLAGS || '').split(' ').filter(Boolean);
  // Idempotent: a child script that calls rustEnv() again on an env that
  // already has these flags gets the very same flags, not a second copy.
  const ours = remaps.map(([from, to]) => `--remap-path-prefix=${from}=${to}`);
  const flags = [...existing.filter((f) => !ours.includes(f)), ...ours];
  const env = { ...base, CARGO_ENCODED_RUSTFLAGS: flags.join('\x1f') };
  delete env.RUSTFLAGS;
  return env;
}
