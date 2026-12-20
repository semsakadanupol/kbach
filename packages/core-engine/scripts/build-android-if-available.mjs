#!/usr/bin/env node
// Runs build-android.mjs as the last step of "build", so the Android .so files are rebuilt with
// every Rust change wherever the NDK and cargo-ndk are installed. The .so files are committed
// prebuilt binaries; as a separate command they were easy to forget, and devices then ran old code.
//
// Machines without the toolchain (CI included) get a warning and exit 0, so Android tools aren't
// required for every core-engine change.
//
// It tries the real build instead of checking `cargo ndk --version` first: that check passes even
// when a child process can't find the NDK ("Could not find any NDK").
import { spawnSync } from 'child_process';

const result = spawnSync('node', ['scripts/build-android.mjs'], { stdio: 'inherit' });
if (result.status !== 0) {
  console.warn(
    '\n⚠ Skipping Android .so rebuild (see the error above) — likely missing ' +
      'cargo-ndk (`cargo install cargo-ndk`), the Android NDK ' +
      '(set ANDROID_NDK_HOME), or the Android Rust targets ' +
      '(`rustup target add aarch64-linux-android x86_64-linux-android`).\n' +
      '  packages/react-native/android/src/main/jniLibs/*.so will NOT reflect ' +
      'this change until you run `npm run build:android` on a machine where ' +
      'that build actually succeeds — a real native/CLI build will otherwise ' +
      'silently run stale code with no error.\n',
  );
}
process.exit(0);
