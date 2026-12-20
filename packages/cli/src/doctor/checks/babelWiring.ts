import { readFileSync } from 'node:fs';
import { isBabelPluginWired } from '../../codemods/babelConfig';
import { findFirstExisting } from '../../fsFind';
import { rel } from '../../ui';
import type { DoctorCheckResult } from '../types';

const PLUGIN_ENTRY = '@kbach/react-native/babel-plugin';

/** RN/Expo counterpart to viteWiring.ts's check — see its own doc comment for the shared pattern. */
export function checkBabelPluginWiring(root: string): DoctorCheckResult {
  const path = findFirstExisting(root, ['babel.config.js']);
  if (!path) {
    return {
      label: 'babel.config.js has the kbach plugin',
      status: 'fail',
      fix: 'There is no babel.config.js in the project folder.',
    };
  }
  const result = isBabelPluginWired(readFileSync(path, 'utf-8'), PLUGIN_ENTRY);
  if (!result.ok) {
    return {
      label: 'babel.config.js has the kbach plugin',
      status: 'fail',
      fix: `Couldn't read it (${result.reason}). Check that ${rel(root, path)} lists '${PLUGIN_ENTRY}' in plugins.`,
    };
  }
  return result.wired
    ? { label: 'babel.config.js has the kbach plugin', status: 'pass' }
    : {
        label: 'babel.config.js has the kbach plugin',
        status: 'fail',
        fix: `Add '${PLUGIN_ENTRY}' to plugins in ${rel(root, path)}.`,
      };
}
