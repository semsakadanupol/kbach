import { writeFileSync, renameSync, unlinkSync } from 'node:fs';

/**
 * Writes to a temp file, then renames it over `path`, so an interrupted write never leaves half a
 * file.
 */
export function writeFileAtomic(path: string, content: string): void {
  const tmp = `${path}.kbach-tmp-${process.pid}-${Date.now()}`;
  writeFileSync(tmp, content, 'utf-8');
  try {
    renameSync(tmp, path);
  } catch (err) {
    try { unlinkSync(tmp); } catch { /* best effort cleanup */ }
    throw err;
  }
}
