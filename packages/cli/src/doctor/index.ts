import * as p from '@clack/prompts';
import { detectCandidates, FRAMEWORK_LABEL, FRAMEWORK_PACKAGE, type Framework } from '../detect';
import { detectPackageManager, type PackageManager } from '../pm';
import { findApps } from '../monorepo';
import { checkPackageInstalled } from './checks/packageInstalled';
import { checkViteConfigWiring } from './checks/viteWiring';
import { checkKbachCssGenerated } from './checks/kbachCssGenerated';
import { checkConfigSyntax } from './checks/configSyntax';
import { checkBabelPluginWiring } from './checks/babelWiring';
import { checkPostcssConfigWiring, checkGlobalsCssMarkers } from './checks/postcssWiring';
import { checkNativeModuleInApk } from './checks/nativeModuleInApk';
import { checkDuplicateInstances } from './checks/duplicateInstances';
import { elapsed } from '../ui';
import { kbachTag, green, red, gray } from '../style';
import { VERSION } from '../version';
import type { DoctorCheckResult } from './types';

export interface DoctorFlags {
  cwd: string;
  json?: boolean;
  /** The folder as the reader typed it, for the commands this suggests. */
  folder?: string | null;
}

/** Every check for `framework`. Changes nothing. */
export function runChecks(root: string, framework: Framework | null, pm: PackageManager): DoctorCheckResult[] {
  const results: DoctorCheckResult[] = [];
  if (framework) results.push(checkPackageInstalled(root, FRAMEWORK_PACKAGE[framework], pm));

  if (framework === 'vite') {
    results.push(checkViteConfigWiring(root), checkKbachCssGenerated(root));
  } else if (framework === 'next') {
    results.push(checkPostcssConfigWiring(root), checkGlobalsCssMarkers(root));
  } else if (framework === 'expo' || framework === 'react-native-cli') {
    results.push(checkBabelPluginWiring(root));
    if (framework === 'react-native-cli') {
      const apk = checkNativeModuleInApk(root);
      if (apk) results.push(apk);
    }
    results.push(...checkDuplicateInstances(root));
  }

  const config = checkConfigSyntax(root);
  if (config) results.push(config);
  return results;
}

/** The checks `init` can fix: the package and the config wiring. */
const FIXED_BY_INIT = /installed$|plugin|marker|imported/;

/** Exit code 0 when every check passes, 1 otherwise. */
export async function runDoctor(flags: DoctorFlags): Promise<number> {
  const started = Date.now();
  const framework = detectCandidates(flags.cwd)[0]?.framework ?? null;
  const pm = detectPackageManager(flags.cwd);
  const results = framework ? runChecks(flags.cwd, framework, pm) : [];
  const failed = results.filter((r) => r.status === 'fail');

  if (flags.json) {
    const apps = framework ? [] : findApps(flags.cwd).map((a) => ({ path: a.path, framework: a.framework }));
    console.log(JSON.stringify({ ok: !!framework && failed.length === 0, framework, packageManager: pm, checks: results, ...(apps.length ? { apps } : {}) }, null, 2));
    return framework && failed.length === 0 ? 0 : 1;
  }

  p.intro(`${kbachTag()} doctor ${gray(VERSION)}`);

  if (!framework) {
    const apps = findApps(flags.cwd);
    if (apps.length) {
      p.log.warn('This is a monorepo root. Check an app:');
      const width = Math.max(...apps.map((a) => a.path.length)) + 3;
      p.log.message(apps.map((a) => `npx @kbach/cli doctor ${a.path.padEnd(width)}${gray(FRAMEWORK_LABEL[a.framework])}`).join('\n'));
    } else {
      p.log.warn('No Vite, Next.js, Expo or React Native found in package.json, so there is nothing to check.');
    }
    p.outro(red('Nothing checked.'));
    return 1;
  }

  p.log.step(`${FRAMEWORK_LABEL[framework]} ${gray(`· ${pm}`)}`);

  for (const r of results) {
    if (r.status === 'pass') {
      p.log.success(`${r.label}${r.detail ? gray(`  ${r.detail}`) : ''}`);
    } else {
      p.log.error(`${r.label}${r.fix ? `\n${gray(`→ ${r.fix}`)}` : ''}`);
    }
  }

  if (failed.some((r) => FIXED_BY_INIT.test(r.label))) {
    p.log.info(`Most of this is fixed by: npx @kbach/cli init${flags.folder ? ` ${flags.folder}` : ''}`);
  }

  const time = gray(`${results.length} checks in ${elapsed(started)}`);
  p.outro(failed.length === 0 ? `${green('All good.')} ${time}` : `${red(`${failed.length} problem${failed.length === 1 ? '' : 's'}.`)} ${time}`);
  return failed.length === 0 ? 0 : 1;
}
