import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { findFirstExisting } from './fsFind';

export type Framework = 'expo' | 'vite' | 'next';

export interface Detection {
  framework: Framework;
  /** Why this framework was picked, shown after its name: "vite.config.ts found". */
  reason: string;
}

interface PackageJson {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}

function readPackageJson(root: string): PackageJson | null {
  const path = join(root, 'package.json');
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, 'utf-8'));
  } catch {
    return null;
  }
}

/**
 * Every framework the project's package.json points to, not just the first. With more than one,
 * `init` asks which, instead of guessing.
 */
export function detectCandidates(root: string): Detection[] {
  const pkg = readPackageJson(root);
  if (!pkg) return [];
  const deps = { ...pkg.dependencies, ...pkg.devDependencies };
  const candidates: Detection[] = [];

  if (deps.expo) {
    const configFound = findFirstExisting(root, ['app.json', 'app.config.js', 'app.config.ts']);
    candidates.push({
      framework: 'expo',
      reason: configFound ? `"expo" dependency + ${configFound.split(/[\\/]/).pop()}` : '"expo" dependency',
    });
  }

  if (deps.vite && deps.react && !deps['react-native']) {
    const configFound = findFirstExisting(root, ['vite.config.ts', 'vite.config.js', 'vite.config.mts', 'vite.config.mjs']);
    if (configFound) {
      candidates.push({ framework: 'vite', reason: `${configFound.split(/[\\/]/).pop()} found` });
    }
  }

  if (deps.next) {
    candidates.push({ framework: 'next', reason: '"next" dependency' });
  }

  return candidates;
}

/**
 * A React Native app without Expo. @kbach/react-native is made for Expo, so `init` and `doctor` say
 * how to add Expo instead of setting up something Kbach doesn't support.
 */
export function isReactNativeWithoutExpo(root: string): boolean {
  const pkg = readPackageJson(root);
  if (!pkg) return false;
  const deps = { ...pkg.dependencies, ...pkg.devDependencies };
  return !!deps['react-native'] && !deps.expo;
}

export const WITHOUT_EXPO_HINT =
  'This React Native app has no Expo, and Kbach supports React Native through Expo. Add Expo with: npx install-expo-modules@latest, then run this again.';

export const FRAMEWORK_LABEL: Record<Framework, string> = {
  expo: 'Expo',
  vite: 'Vite',
  next: 'Next.js',
};

export const FRAMEWORK_PACKAGE: Record<Framework, '@kbach/react' | '@kbach/react-native'> = {
  expo: '@kbach/react-native',
  vite: '@kbach/react',
  next: '@kbach/react',
};
