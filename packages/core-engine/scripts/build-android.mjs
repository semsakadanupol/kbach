#!/usr/bin/env node
// Builds the JNI bridge (src/jni_bridge.rs) for Android and writes the .so files into
// @kbach/react-native's jniLibs, which ship in its android/ folder.
//
// Needs cargo-ndk (`cargo install cargo-ndk`), the Android NDK (ANDROID_NDK_HOME, or cargo-ndk's
// ANDROID_NDK_ROOT/ANDROID_HOME fallbacks) and the Rust targets (`rustup target add
// aarch64-linux-android x86_64-linux-android`). `npm run build` runs it when the NDK is there
// (build-android-if-available.mjs).
//
// Usage: node build-android.mjs

import { spawnSync } from 'child_process';
import { rustEnv } from './rust-env.mjs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const thisDir = dirname(fileURLToPath(import.meta.url));
const coreEngineDir = join(thisDir, '..');
// @kbach/react-native's jniLibs folder. cargo-ndk names its output folders after the -t labels, so
// no copy step is needed.
const jniLibsDir = join(thisDir, '..', '..', 'react-native', 'android', 'src', 'main', 'jniLibs');

// The two targets @kbach/react-native ships: arm64-v8a for devices, x86_64 for emulators.
const targets = ['arm64-v8a', 'x86_64'];

const args = ['ndk', ...targets.flatMap((t) => ['-t', t]), '-o', jniLibsDir, 'build', '--release', '--lib'];

console.log(`Running: cargo ${args.join(' ')}`);
const result = spawnSync('cargo', args, { cwd: coreEngineDir, stdio: 'inherit', env: rustEnv() });

if (result.status !== 0) {
  console.error(
    '\nBuild failed. Common causes: cargo-ndk not installed (`cargo install cargo-ndk`), ' +
      'the Android NDK not found (set ANDROID_NDK_HOME), or the Android Rust targets not ' +
      'installed (`rustup target add aarch64-linux-android x86_64-linux-android`).',
  );
  process.exit(result.status ?? 1);
}

console.log(`\nDone — libkbach_core_engine.so refreshed under ${jniLibsDir}`);
