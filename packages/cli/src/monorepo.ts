import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { detectCandidates, type Framework } from './detect';
import { rel } from './ui';

export interface App {
  dir: string;
  /** The folder as typed after `init`: "apps/web". */
  path: string;
  framework: Framework;
}

/** The workspace folders package.json or pnpm-workspace.yaml names, else apps/* and packages/*. */
function workspacePatterns(root: string): string[] {
  try {
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf-8'));
    const ws = Array.isArray(pkg.workspaces) ? pkg.workspaces : pkg.workspaces?.packages;
    if (Array.isArray(ws) && ws.length) return ws.filter((w: unknown): w is string => typeof w === 'string');
  } catch {
    // no package.json, or not JSON: look in the usual places
  }
  const pnpm = join(root, 'pnpm-workspace.yaml');
  if (existsSync(pnpm)) {
    const found = [...readFileSync(pnpm, 'utf-8').matchAll(/^\s*-\s*['"]?([^'"#\n]+?)['"]?\s*$/gm)].map((m) => m[1]!);
    if (found.length) return found;
  }
  return ['apps/*', 'packages/*'];
}

const isDir = (path: string) => {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
};

/** The folders a pattern names, one level deep: "apps/*" is every folder in apps/. */
function expand(root: string, pattern: string): string[] {
  if (pattern.startsWith('!')) return [];
  const clean = pattern.replace(/\/\*\*?$/, '/*').replace(/^\.\//, '');
  if (!clean.endsWith('/*')) return isDir(join(root, clean)) ? [join(root, clean)] : [];
  const parent = join(root, clean.slice(0, -2));
  if (!isDir(parent)) return [];
  return readdirSync(parent)
    .filter((name) => name !== 'node_modules' && !name.startsWith('.'))
    .map((name) => join(parent, name))
    .filter(isDir);
}

/**
 * The apps of a monorepo that Kbach can set up, for a root with no framework of its own. At most
 * 20, sorted by folder.
 */
export function findApps(root: string): App[] {
  const dirs = new Set(workspacePatterns(root).flatMap((pattern) => expand(root, pattern)));
  const apps: App[] = [];
  for (const dir of dirs) {
    const framework = detectCandidates(dir)[0]?.framework;
    if (framework) apps.push({ dir, path: rel(root, dir), framework });
  }
  return apps.sort((a, b) => a.path.localeCompare(b.path)).slice(0, 20);
}
