import { readdirSync, type Dirent } from 'node:fs';
import { join } from 'node:path';

const SKIP_DIRS = new Set(['node_modules', 'dist', 'build', 'coverage']);
const MAX_DEPTH = 6;

/** The nearest `kbach.css` under `dir`, or null. Skips hidden folders, dependencies and build output. */
export function findKbachCssFile(dir: string, depth = 0): string | null {
  let entries: Dirent[];
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return null;
  }
  if (entries.some((e) => e.isFile() && e.name === 'kbach.css')) return join(dir, 'kbach.css');
  if (depth === MAX_DEPTH) return null;
  for (const e of entries) {
    if (!e.isDirectory() || e.name.startsWith('.') || SKIP_DIRS.has(e.name)) continue;
    const found = findKbachCssFile(join(dir, e.name), depth + 1);
    if (found) return found;
  }
  return null;
}
