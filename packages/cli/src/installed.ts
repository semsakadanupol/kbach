import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';

/**
 * Finds `node_modules/<pkg>/package.json` in `root` or a folder above it, as Node does: a workspace
 * installs packages in a parent folder.
 */
export function findInstalledPackageJson(root: string, pkg: string): string | null {
  let dir = root;
  for (;;) {
    const candidate = join(dir, 'node_modules', ...pkg.split('/'), 'package.json');
    if (existsSync(candidate)) return candidate;
    const parent = dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

/** The installed version of `pkg`, or null when it isn't installed or can't be read. */
export function installedVersion(root: string, pkg: string): string | null {
  const path = findInstalledPackageJson(root, pkg);
  if (!path) return null;
  try {
    return String(JSON.parse(readFileSync(path, 'utf-8')).version);
  } catch {
    return null;
  }
}

/** Whether the project's own package.json lists `pkg`. */
export function listedInPackageJson(root: string, pkg: string): boolean {
  try {
    const json = JSON.parse(readFileSync(join(root, 'package.json'), 'utf-8'));
    return Boolean(json.dependencies?.[pkg] ?? json.devDependencies?.[pkg]);
  } catch {
    return false;
  }
}
