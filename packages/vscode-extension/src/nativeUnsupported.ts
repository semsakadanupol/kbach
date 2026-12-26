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

const UNSUPPORTED_MODIFIER_RE = /^(group(-|$|\/)|peer(-|$|\/)|has-\[|@|(not-)?(stuck|snapped|scrollable)(-|$))/;
const UNSUPPORTED_PSEUDO_MODIFIERS = new Set(['before', 'after', 'first-letter', 'first-line', 'selection', 'marker', 'backdrop']);
const GRID_BASE_RE = /^(grid\b|grid-|col-|row-|auto-cols-|auto-rows-)/;
/** Other web-only utilities, and what native lacks for them. A leading `-` or `!` is allowed. */
const WEB_ONLY_BASES: [RegExp, string][] = [
  [/^[!-]*(animate-|stagger-)/, 'animations are web only'],
  [/^[!-]*((scroll-)?[pm][xytrbl]?|inset(-[xy])?|top|right|bottom|left)-safe(-|$)|^!?(min-|max-)?[hw]-([a-z]+-safe|safe-[a-z]+)$/, 'safe areas are web only; use react-native-safe-area-context'],
  [/^[!-]*[a-z-]+-fluid-/, 'fluid sizes are web only'],
  [/^!?(anchor|anchored)([/-]|$)|^!?(min-|max-)?[wh]-anchor$/, 'anchored popups are web only'],
  [/^!?(corner|clip)-/, 'corner shapes and clipping are web only'],
  [/^!?text-(gradient$|stroke(-|$))/, 'outlined and gradient text are web only'],
];

/**
 * Why `token` does nothing on React Native, or null: `group-*`, `peer-*`, `has-[…]`, container
 * queries, grid, animations, pseudo-elements like `before:` and the rest of `WEB_ONLY_BASES`. They
 * parse, apply nothing, and give no warning there.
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
      if (!modifier.startsWith('@')) return `"${modifier}:" (scroll states have no native equivalent)`;
      return `"${modifier}:" (container queries have no native equivalent)`;
    }
    if (UNSUPPORTED_PSEUDO_MODIFIERS.has(modifier)) {
      return `"${modifier}:" (pseudo-elements have no native equivalent)`;
    }
  }

  if (GRID_BASE_RE.test(base)) return `"${base}" (CSS grid has no native equivalent)`;

  for (const [pattern, reason] of WEB_ONLY_BASES) {
    if (pattern.test(base)) return `"${base}" (${reason})`;
  }

  return null;
}

/** `kbach.lint.nativeUnsupported` at each level, as VS Code's `inspect()` gives it. */
export interface NativeLevels {
  globalValue?: string;
  workspaceValue?: string;
  workspaceFolderValue?: string;
}

/**
 * What "Toggle Web-Only Warnings" writes to switch the warnings the other way: at which level
 * (the folder's, if the folder sets it, so the write isn't hidden under it; else the
 * workspace's), and the value. `undefined` takes that level's value away, which turns them back
 * on at the level the user set above it. In an Expo app that also runs on the web, web-only
 * classes are often on purpose, so the warnings are easy to turn off and on again.
 */
export function toggleNativeLevel(levels: NativeLevels): { level: 'workspaceFolder' | 'workspace'; value: string | undefined; on: boolean } {
  const level = levels.workspaceFolderValue !== undefined ? 'workspaceFolder' : 'workspace';
  const above = level === 'workspaceFolder' ? (levels.workspaceValue ?? levels.globalValue) : levels.globalValue;
  const now = levels.workspaceFolderValue ?? levels.workspaceValue ?? levels.globalValue ?? 'warning';
  if (now !== 'ignore') return { level, value: 'ignore', on: false };
  // turning them on: back to what the levels above say, unless they say ignore too
  return (above ?? 'warning') === 'ignore' ? { level, value: 'warning', on: true } : { level, value: undefined, on: true };
}
