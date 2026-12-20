import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { writeFileAtomic } from './fsAtomic';

/** `null` (follow the system) is the default, so no file is written for it. */
export type DarkModeChoice = 'media' | 'attribute' | 'class';

/**
 * Creates `kbach.config.js` unless there is one, so a second `init` changes nothing. CommonJS,
 * since React Native's babel plugin loads it with `require()`; Vite and PostCSS read CommonJS too.
 */
export function writeKbachConfigIfNeeded(
  root: string,
  strategy: DarkModeChoice | null,
  dryRun: boolean,
): 'created' | 'skipped-exists' | 'skipped-default' {
  if (strategy === null) return 'skipped-default';
  const path = join(root, 'kbach.config.js');
  if (existsSync(path)) return 'skipped-exists';
  const content = `module.exports = {\n  darkMode: '${strategy}',\n};\n`;
  if (!dryRun) writeFileAtomic(path, content);
  return 'created';
}
