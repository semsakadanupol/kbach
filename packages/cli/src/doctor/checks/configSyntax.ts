import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from '@babel/parser';
import type { DoctorCheckResult } from '../types';

/**
 * Only parses the file, never runs it. An unquoted key with a hyphen is a syntax error, so it's
 * caught here.
 */
export function checkConfigSyntax(root: string): DoctorCheckResult | null {
  const path = join(root, 'kbach.config.js');
  if (!existsSync(path)) return null; // no config file is a valid, common state — not a failure.

  const source = readFileSync(path, 'utf-8');
  try {
    parse(source, { sourceType: 'unambiguous', plugins: ['typescript'] });
    return { label: 'kbach.config.js parses', status: 'pass' };
  } catch (err) {
    const message = (err as Error).message;
    const hint = /-/.test(source)
      ? ' A key with a hyphen needs quotes: \'surface-dim\'.'
      : '';
    return {
      label: 'kbach.config.js parses',
      status: 'fail',
      fix: `${message}.${hint}`,
    };
  }
}
