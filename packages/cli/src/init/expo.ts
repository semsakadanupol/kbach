import { createRequire } from 'node:module';
import { join } from 'node:path';
import * as p from '@clack/prompts';
import { installDevPackage, installCommand } from '../pm';
import { patchBabelConfigPlugin } from '../codemods/babelConfig';
import { findFirstExisting } from '../fsFind';
import { installedVersion } from '../installed';
import { markWritten, rel } from '../ui';
import { aiRulesStep, createStep, editStep, finish, installStep, type Answers, type Flow } from './steps';

const PACKAGE = '@kbach/react-native';
const PLUGIN_ENTRY = '@kbach/react-native/babel-plugin';

const BABEL_SNIPPET = `module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    plugins: ['${PLUGIN_ENTRY}'],
  };
};`;

/**
 * Whether `babel-preset-expo` resolves from the project root. Expo needs no babel.config.js, but
 * Kbach's plugin adds one, and Babel then looks for the preset from that file's folder. npm can
 * leave the preset nested under `node_modules/expo/node_modules/`, out of reach.
 */
function babelPresetExpoResolves(root: string): boolean {
  try {
    createRequire(join(root, 'package.json')).resolve('babel-preset-expo');
    return true;
  } catch {
    return false;
  }
}

export function expoPlan(root: string): string[] {
  const babel = findFirstExisting(root, ['babel.config.js']);
  return [
    installedVersion(root, PACKAGE) ? `use the installed ${PACKAGE}` : `install ${PACKAGE}`,
    babel ? `add the Kbach plugin to ${rel(root, babel)}` : 'create babel.config.js with the Kbach plugin',
  ];
}

export async function runExpoInit(opts: Flow, answers: Answers): Promise<void> {
  if (!(await installStep(opts, PACKAGE))) return;

  const babel = findFirstExisting(opts.root, ['babel.config.js']);
  if (babel) {
    editStep(opts, babel, (src) => patchBabelConfigPlugin(src, PLUGIN_ENTRY), PLUGIN_ENTRY, BABEL_SNIPPET);
  } else {
    createStep(opts, join(opts.root, 'babel.config.js'), `${BABEL_SNIPPET}\n`, PLUGIN_ENTRY);
    if (!opts.dryRun && !babelPresetExpoResolves(opts.root)) {
      // npm hid the preset inside expo's own folder, where the new babel.config.js can't reach it
      const s = p.spinner();
      s.start('Installing babel-preset-expo, which the new babel.config.js needs');
      markWritten();
      try {
        await installDevPackage(opts.pm, 'babel-preset-expo', opts.root);
        s.stop('Installed babel-preset-expo');
      } catch {
        s.stop(`Couldn't install babel-preset-expo. Run: ${installCommand(opts.pm, 'babel-preset-expo', true)}`);
      }
    }
  }

  aiRulesStep(opts, answers.aiRules);

  finish(opts, [
    'npx expo start --clear     clears the cache, so Metro reads the babel change',
    '<View className="flex-1 items-center justify-center bg-white dark:bg-gray-12">',
  ]);
}
