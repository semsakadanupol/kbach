import { readFileSync } from 'node:fs';
import { isViteConfigWired } from '../../codemods/viteConfig';
import { findFirstExisting } from '../../fsFind';
import { rel } from '../../ui';
import type { DoctorCheckResult } from '../types';

const VITE_CONFIG_NAMES = ['vite.config.ts', 'vite.config.js', 'vite.config.mts', 'vite.config.mjs'];

export function checkViteConfigWiring(root: string): DoctorCheckResult {
  const path = findFirstExisting(root, VITE_CONFIG_NAMES);
  if (!path) {
    return {
      label: 'vite.config has the kbach() plugin',
      status: 'fail',
      fix: 'There is no vite.config in the project folder.',
    };
  }
  const result = isViteConfigWired(readFileSync(path, 'utf-8'));
  if (!result.ok) {
    return {
      label: 'vite.config has the kbach() plugin',
      status: 'fail',
      fix: `Couldn't read it (${result.reason}). Check that ${rel(root, path)} has kbach() in plugins, before react().`,
    };
  }
  return result.wired
    ? { label: 'vite.config has the kbach() plugin', status: 'pass' }
    : {
        label: 'vite.config has the kbach() plugin',
        status: 'fail',
        fix: `Add kbach() to plugins in ${rel(root, path)}, before react().`,
      };
}
