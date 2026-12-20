import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { listZipEntryNames } from '../../zipEntries';
import { rel } from '../../ui';
import type { DoctorCheckResult } from '../types';

const APK_CANDIDATES = [
  'android/app/build/outputs/apk/debug/app-debug.apk',
  'android/app/build/outputs/apk/release/app-release.apk',
];

/**
 * Whether the last built APK has the engine (`libkbach_core_engine.so`), and was built after the
 * package was installed. An APK from before an `npm update` has the old engine.
 */
export function checkNativeModuleInApk(root: string): DoctorCheckResult | null {
  const hasAndroidDir = existsSync(join(root, 'android'));
  if (!hasAndroidDir) return null; // Not a native-Android project — not applicable.

  let apkPath: string | null = null;
  let apkMtime = -Infinity;
  for (const candidate of APK_CANDIDATES) {
    const full = join(root, candidate);
    if (!existsSync(full)) continue;
    const mtime = statSync(full).mtimeMs;
    if (mtime > apkMtime) {
      apkMtime = mtime;
      apkPath = full;
    }
  }

  if (!apkPath) {
    return {
      label: 'Native module present in the last built APK',
      status: 'fail',
      fix: 'No APK built yet. Build one: npx react-native run-android',
    };
  }

  const entries = listZipEntryNames(apkPath);
  if (!entries) {
    return {
      label: 'Native module present in the last built APK',
      status: 'fail',
      fix: `Couldn't open ${rel(root, apkPath)}. Rebuild it: npx react-native run-android`,
    };
  }

  const hasNativeLib = entries.some((name) => /^lib\/[^/]+\/libkbach_core_engine\.so$/.test(name));
  if (!hasNativeLib) {
    return {
      label: 'Native module present in the last built APK',
      status: 'fail',
      fix: `${rel(root, apkPath)} was built without Kbach. Rebuild: npx react-native run-android`,
    };
  }

  const pkgJsonPath = join(root, 'node_modules', '@kbach', 'react-native', 'package.json');
  if (existsSync(pkgJsonPath) && statSync(pkgJsonPath).mtimeMs > apkMtime) {
    return {
      label: 'Native module present in the last built APK',
      status: 'fail',
      fix: `@kbach/react-native changed after the last build. Rebuild: npx react-native run-android`,
    };
  }

  return { label: 'Native module present in the last built APK', status: 'pass' };
}
