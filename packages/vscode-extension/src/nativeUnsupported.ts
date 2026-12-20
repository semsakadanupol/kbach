import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { findProjectRoot } from './projectRoot';
import { splitRespectingBrackets } from './scanTokens';

/**
 * Whether the nearest package.json depends on `react-native` or `expo`. The nearest, since in a
 * monorepo the workspace folder is the root.
 */
export function isReactNativeProject(startDir: string): boolean {
  const root = findProjectRoot(startDir);
  if (!root) return false;
  const pkgPath = join(root, 'package.json');
  try {
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8'));
    const deps = { ...pkg.dependencies, ...pkg.devDependencies };
    return Boolean(deps['react-native'] || deps.expo);
  } catch {
    return false;
  }
}

const UNSUPPORTED_MODIFIER_RE = /^(group(-|$|\/)|peer(-|$|\/)|has-\[|@)/;
const UNSUPPORTED_PSEUDO_MODIFIERS = new Set(['before', 'after', 'first-letter', 'first-line', 'selection', 'marker', 'backdrop']);
const GRID_BASE_RE = /^(grid\b|grid-|col-|row-|auto-cols-|auto-rows-)/;

/**
 * Why `token` does nothing on React Native, or null: `group-*`, `peer-*`, `has-[…]`, container
 * queries, grid, and pseudo-elements like `before:`. They parse, apply nothing, and give no warning
 * there.
 */
export function nativeUnsupportedReason(token: string): string | null {
  const segments = splitRespectingBrackets(token);
  const modifiers = segments.slice(0, -1);
  const base = segments[segments.length - 1]!;

  for (const modifier of modifiers) {
    if (UNSUPPORTED_MODIFIER_RE.test(modifier)) {
      if (modifier.startsWith('group')) return `"${modifier}:" (group-* has no cascade to inherit through on native)`;
      if (modifier.startsWith('peer')) return `"${modifier}:" (peer-* has no cascade to inherit through on native)`;
      if (modifier.startsWith('has-[')) return `"${modifier}:" (has-[…] needs a real CSS :has(), which native has no equivalent of)`;
      return `"${modifier}:" (container queries have no native equivalent)`;
    }
    if (UNSUPPORTED_PSEUDO_MODIFIERS.has(modifier)) {
      return `"${modifier}:" (pseudo-elements have no native equivalent)`;
    }
  }

  if (GRID_BASE_RE.test(base)) return `"${base}" (CSS grid has no native equivalent)`;

  return null;
}
