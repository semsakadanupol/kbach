import { readFileSync } from 'node:fs';
import { isPostcssConfigWired } from '../../codemods/postcssConfig';
import { findFirstExisting } from '../../fsFind';
import { findGlobalsCssFile } from '../../findGlobalsCss';
import { rel } from '../../ui';
import type { DoctorCheckResult } from '../types';

const POSTCSS_CONFIG_NAMES = ['postcss.config.js', 'postcss.config.mjs', 'postcss.config.cjs'];

/** Next.js counterpart to viteWiring.ts's check. */
export function checkPostcssConfigWiring(root: string): DoctorCheckResult {
  const path = findFirstExisting(root, POSTCSS_CONFIG_NAMES);
  if (!path) {
    return {
      label: 'postcss config has the kbach plugin',
      status: 'fail',
      fix: 'There is no postcss.config.js, .mjs or .cjs in the project folder.',
    };
  }
  const result = isPostcssConfigWired(readFileSync(path, 'utf-8'));
  if (!result.ok) {
    return {
      label: 'postcss config has the kbach plugin',
      status: 'fail',
      fix: `Couldn't read it (${result.reason}). Check that ${rel(root, path)} lists '@kbach/react/postcss'.`,
    };
  }
  return result.wired
    ? { label: 'postcss config has the kbach plugin', status: 'pass' }
    : {
        label: 'postcss config has the kbach plugin',
        status: 'fail',
        fix: `Add '@kbach/react/postcss': {} to plugins in ${rel(root, path)}.`,
      };
}

export function checkGlobalsCssMarkers(root: string): DoctorCheckResult {
  const path = findGlobalsCssFile(root);
  if (!path) {
    return {
      label: 'globals.css has the kbach marker pair',
      status: 'fail',
      fix: 'There is no globals.css in app/, src/app/, styles/ or src/styles/.',
    };
  }
  const source = readFileSync(path, 'utf-8');
  const hasMarkers = source.includes('/* kbach:start */') && source.includes('/* kbach:end */');
  return hasMarkers
    ? { label: 'globals.css has the kbach marker pair', status: 'pass' }
    : {
        label: 'globals.css has the kbach marker pair',
        status: 'fail',
        fix: `Add /* kbach:start */ and /* kbach:end */ to ${rel(root, path)}.`,
      };
}
