import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { DoctorCheckResult } from '../types';

const SKIP_DIRS = new Set(['.bin', '.git']);
const MAX_DEPTH = 4;

function readVersion(pkgDir: string): string | null {
  try {
    return JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf-8')).version ?? null;
  } catch {
    return null;
  }
}

function isFolder(path: string): boolean {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}

/**
 * A second copy of `packageName` nested in another package's node_modules: in a monorepo, Metro can
 * load both, and they don't share state. Only the first few levels are searched, which is where
 * such a copy sits.
 */
function findNestedCopies(nodeModulesDir: string, packageName: string, depth = 0): string[] {
  if (depth > MAX_DEPTH) return [];
  let entries: string[];
  try {
    entries = readdirSync(nodeModulesDir);
  } catch {
    return [];
  }

  const found: string[] = [];
  for (const entry of entries) {
    if (entry.startsWith('.') && !entry.startsWith('@')) continue;
    if (SKIP_DIRS.has(entry)) continue;
    const entryPath = join(nodeModulesDir, entry);
    if (!isFolder(entryPath)) continue;

    if (entry.startsWith('@')) {
      // a scope (`@expo`): the packages are inside it
      found.push(...findNestedCopies(entryPath, packageName, depth));
      continue;
    }

    const ownNodeModules = join(entryPath, 'node_modules');
    const nestedPkg = join(ownNodeModules, ...packageName.split('/'));
    if (existsSync(nestedPkg)) found.push(nestedPkg);
    found.push(...findNestedCopies(ownNodeModules, packageName, depth + 1));
  }
  return found;
}

function checkOne(root: string, packageName: string): DoctorCheckResult {
  const label = `no duplicate ${packageName} instances`;
  const topLevel = join(root, 'node_modules', ...packageName.split('/'));
  if (!existsSync(topLevel)) {
    return { label, status: 'pass' }; // not installed: another check says so
  }
  const topVersion = readVersion(topLevel);

  const nested = findNestedCopies(join(root, 'node_modules'), packageName).filter((p) => p !== topLevel);
  if (nested.length === 0) return { label, status: 'pass' };

  const distinctVersions = new Set([topVersion, ...nested.map(readVersion)]);
  const versionNote = distinctVersions.size > 1 ? ` (different versions: ${[...distinctVersions].join(', ')})` : '';

  return {
    label,
    status: 'fail',
    fix:
      `Found ${nested.length} extra ${packageName} instance(s) nested under another package${versionNote} — ` +
      `add a metro.config.js resolver.resolveRequest override pointing '${packageName}' at ${topLevel} ` +
      `(see "Monorepos" in kbach-react-native's AGENTS.md).`,
  };
}

export function checkDuplicateInstances(root: string): DoctorCheckResult[] {
  return [checkOne(root, 'react-native'), checkOne(root, 'react')];
}
