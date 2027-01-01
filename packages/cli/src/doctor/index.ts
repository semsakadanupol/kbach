import * as p from '@clack/prompts';
import {
  detectCandidates,
  isReactNativeWithoutExpo,
  FRAMEWORK_LABEL,
  FRAMEWORK_PACKAGE,
  WITHOUT_EXPO_HINT,
  type Framework,
} from '../detect';
import { detectPackageManager, type PackageManager } from '../pm';
import { findApps } from '../monorepo';
import { checkPackageInstalled } from './checks/packageInstalled';
import { checkViteConfigWiring } from './checks/viteWiring';
import { checkKbachCssGenerated } from './checks/kbachCssGenerated';
import { checkConfigSyntax } from './checks/configSyntax';
import { checkBabelPluginWiring } from './checks/babelWiring';
import { checkPostcssConfigWiring, checkGlobalsCssMarkers } from './checks/postcssWiring';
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
  } else if (framework === 'expo') {
    results.push(checkBabelPluginWiring(root), ...checkDuplicateInstances(root));
  }

  const config = checkConfigSyntax(root);
  if (config) results.push(config);
  return results;
}

/** The checks `init` can fix: the package and the config wiring. */
const FIXED_BY_INIT = /installed$|plugin|marker|imported/;

/** Everything `doctor` found out about a folder. */
interface Report {
  flags: DoctorFlags;
  framework: Framework | null;
  pm: PackageManager;
  results: DoctorCheckResult[];
  failed: DoctorCheckResult[];
}

/** Exit code 0 when every check passes, 1 otherwise. */
export async function runDoctor(flags: DoctorFlags): Promise<number> {
  const started = Date.now();
  const framework = detectCandidates(flags.cwd)[0]?.framework ?? null;
  const pm = detectPackageManager(flags.cwd);
  const results = framework ? runChecks(flags.cwd, framework, pm) : [];
  const failed = results.filter((r) => r.status === 'fail');
  const report: Report = { flags, framework, pm, results, failed };

  if (flags.json) {
    printJson(report);
  } else {
    p.intro(`${kbachTag()} doctor ${gray(VERSION)}`);
    if (framework) printChecks(report, framework, started);
    else sayNothingToCheck(flags.cwd);
  }
  return framework && failed.length === 0 ? 0 : 1;
}

function printJson({ flags, framework, pm, results, failed }: Report): void {
  const apps = framework ? [] : findApps(flags.cwd).map((a) => ({ path: a.path, framework: a.framework }));
  const withoutExpo = !framework && isReactNativeWithoutExpo(flags.cwd);
  const output = {
    ok: !!framework && failed.length === 0,
    framework,
    packageManager: pm,
    checks: results,
    ...(apps.length ? { apps } : {}),
    ...(withoutExpo ? { hint: WITHOUT_EXPO_HINT } : {}),
  };
  console.log(JSON.stringify(output, null, 2));
}

/** No framework here: names the apps of a monorepo, or says why there's nothing to check. */
function sayNothingToCheck(cwd: string): void {
  const apps = findApps(cwd);
  if (isReactNativeWithoutExpo(cwd)) {
    p.log.warn(WITHOUT_EXPO_HINT);
  } else if (apps.length) {
    p.log.warn('This is a monorepo root. Check an app:');
    const width = Math.max(...apps.map((a) => a.path.length)) + 3;
    const commands = apps.map((a) => `npx kbach-cli doctor ${a.path.padEnd(width)}${gray(FRAMEWORK_LABEL[a.framework])}`);
    p.log.message(commands.join('\n'));
  } else {
    p.log.warn('No Vite, Next.js or Expo found in package.json, so there is nothing to check.');
  }
  p.outro(red('Nothing checked.'));
}

function printChecks({ flags, pm, results, failed }: Report, framework: Framework, started: number): void {
  p.log.step(`${FRAMEWORK_LABEL[framework]} ${gray(`· ${pm}`)}`);

  for (const { status, label, detail, fix } of results) {
    if (status === 'pass') p.log.success(label + (detail ? gray(`  ${detail}`) : ''));
    else p.log.error(label + (fix ? `\n${gray(`→ ${fix}`)}` : ''));
  }

  if (failed.some((r) => FIXED_BY_INIT.test(r.label))) {
    p.log.info(`Most of this is fixed by: npx kbach-cli init${flags.folder ? ` ${flags.folder}` : ''}`);
  }

  const problems = `${failed.length} problem${failed.length === 1 ? '' : 's'}.`;
  const verdict = failed.length === 0 ? green('All good.') : red(problems);
  p.outro(`${verdict} ${gray(`${results.length} checks in ${elapsed(started)}`)}`);
}
