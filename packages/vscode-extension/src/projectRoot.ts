import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';

/**
 * The nearest folder at or above `startDir` with a package.json, or null. In a monorepo the
 * workspace folder is the root, not the app a file is in.
 */
export function findProjectRoot(startDir: string): string | null {
  let dir = startDir;
  for (;;) {
    if (existsSync(join(dir, 'package.json'))) return dir;
    const parent = dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}
