import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';

/** An empty package that holds each name on npm. `npm install kbach-react` gives it while there's no stable release. */
export const PLACEHOLDER = '0.0.0-stage';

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

/** The installed version of `pkg`, or null when it isn't installed, can't be read or is the empty placeholder. */
export function installedVersion(root: string, pkg: string): string | null {
  const path = findInstalledPackageJson(root, pkg);
  if (!path) return null;
  try {
    const version = String(JSON.parse(readFileSync(path, 'utf-8')).version);
    return version === PLACEHOLDER ? null : version;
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
