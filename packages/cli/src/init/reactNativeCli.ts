import { join } from 'node:path';
import * as p from '@clack/prompts';
import { runCommand } from '../runCommand';
import { patchBabelConfigPlugin } from '../codemods/babelConfig';
import { findFirstExisting } from '../fsFind';
import { installedVersion } from '../installed';
import { confirmOrDefault } from '../confirmPrompt';
import { rel } from '../ui';
import { aiRulesStep, createStep, editStep, finish, installStep, type Answers, type Flow } from './steps';

const PACKAGE = '@kbach/react-native';
const PLUGIN_ENTRY = '@kbach/react-native/babel-plugin';

const BABEL_SNIPPET = `module.exports = {
  presets: ['module:@react-native/babel-preset'],
  plugins: ['${PLUGIN_ENTRY}'],
};`;

export function reactNativeCliPlan(root: string): string[] {
  const babel = findFirstExisting(root, ['babel.config.js']);
  return [
    installedVersion(root, PACKAGE) ? `use the installed ${PACKAGE}` : `install ${PACKAGE}`,
    babel ? `add the Kbach plugin to ${rel(root, babel)}` : 'create babel.config.js with the Kbach plugin',
    'offer to rebuild the Android app, which links the native engine',
  ];
}

export async function runReactNativeCliInit(opts: Flow, answers: Answers): Promise<void> {
  if (!(await installStep(opts, PACKAGE))) return;

  const babel = findFirstExisting(opts.root, ['babel.config.js']);
  if (babel) editStep(opts, babel, (src) => patchBabelConfigPlugin(src, PLUGIN_ENTRY), PLUGIN_ENTRY, BABEL_SNIPPET);
  else createStep(opts, join(opts.root, 'babel.config.js'), `${BABEL_SNIPPET}\n`, PLUGIN_ENTRY);

  aiRulesStep(opts, answers.aiRules);

  let rebuilt = false;
  if (!opts.dryRun) {
    // a native build takes minutes, so it's asked for, never assumed
    const rebuild = await confirmOrDefault('Rebuild the Android app now, to link the native engine? (npx react-native run-android)', false, opts.yes);
    if (rebuild) {
      try {
        await runCommand('npx', ['react-native', 'run-android'], opts.root);
        rebuilt = true;
      } catch (err) {
        p.log.error((err as Error).message);
      }
    }
  }

  finish(opts, [
    ...(rebuilt ? [] : ['npx react-native run-android     links the native engine (a reinstall isn’t enough)']),
    'npx react-native start --reset-cache     after a change to babel.config.js or kbach.config.js',
    '<View className="flex-1 items-center justify-center bg-white dark:bg-gray-12">',
  ]);
}
