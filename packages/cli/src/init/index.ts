import { existsSync } from 'node:fs';
import { join } from 'node:path';
import * as p from '@clack/prompts';
import { detectCandidates, isReactNativeWithoutExpo, FRAMEWORK_LABEL, WITHOUT_EXPO_HINT, type Framework } from '../detect';
import { detectPackageManager, type PackageManager } from '../pm';
import { findApps } from '../monorepo';
import { isInteractive } from '../isInteractive';
import { Changes, cancelAndExit, rel } from '../ui';
import { gray, kbachTag } from '../style';
import { VERSION } from '../version';
import { askQuestions, noTerminalNotice, type Answers, type Flow } from './steps';
import { runViteInit, vitePlan } from './vite';
import { runExpoInit, expoPlan } from './expo';
import { runNextInit, nextPlan } from './next';

export interface InitCliFlags {
  dryRun: boolean;
  yes: boolean;
  pm: PackageManager | null;
  cwd: string;
}

interface FrameworkFlow {
  web: boolean;
  /** What `init` will do in this folder, a line each. */
  plan: (root: string) => string[];
  run: (opts: Flow, answers: Answers) => Promise<void>;
}

const FLOWS: Record<Framework, FrameworkFlow> = {
  vite: { web: true, plan: vitePlan, run: runViteInit },
  next: { web: true, plan: nextPlan, run: runNextInit },
  expo: { web: false, plan: expoPlan, run: runExpoInit },
};

interface Target {
  root: string;
  framework: Framework;
  reason: string;
}

async function choose<T>(message: string, options: { value: T; label: string; hint?: string }[]): Promise<T> {
  // clack's option type is conditional on T; the cast keeps this helper generic
  const picked = await p.select({ message, options: options as never });
  if (p.isCancel(picked)) cancelAndExit();
  return picked as T;
}

/**
 * The folder and framework to set up. One framework: that one. Several: asks. None: looks for the
 * apps of a monorepo, then asks. Without a terminal it stops instead of guessing, since a wrong
 * guess edits the wrong files.
 */
async function pickTarget(root: string, start: string): Promise<Target | null> {
  const candidates = detectCandidates(root);
  const where = rel(start, root) === '.' ? 'this folder' : rel(start, root);

  if (candidates.length === 1) return { root, ...candidates[0]! };

  if (candidates.length > 1) {
    if (!isInteractive()) {
      const names = candidates.map((c) => FRAMEWORK_LABEL[c.framework]).join(' and ');
      p.log.error(`${where} has ${names}. Run init in a terminal to pick one.`);
      return null;
    }
    const framework = await choose(
      'This project has more than one framework. Which one should Kbach set up?',
      candidates.map((c) => ({ value: c.framework, label: FRAMEWORK_LABEL[c.framework], hint: c.reason })),
    );
    return { root, framework, reason: 'picked' };
  }

  if (isReactNativeWithoutExpo(root)) {
    p.log.error(WITHOUT_EXPO_HINT);
    return null;
  }

  const apps = findApps(root);
  if (apps.length) {
    if (!isInteractive()) {
      const subject = where === 'this folder' ? 'This folder' : where;
      const commands = apps.map((a) => `  npx kbach-cli init ${a.path}`).join('\n');
      p.log.error(`${subject} is a monorepo. Pick the app to set up:\n${commands}`);
      return null;
    }
    const app = await choose(
      'Which app should Kbach set up?',
      apps.map((a) => ({ value: a, label: a.path, hint: FRAMEWORK_LABEL[a.framework] })),
    );
    return pickTarget(app.dir, start);
  }

  if (!existsSync(join(root, 'package.json'))) {
    p.log.error(`There's no package.json in ${where}. Run init in your app's folder, or name it: npx kbach-cli init apps/web`);
    return null;
  }
  if (!isInteractive()) {
    p.log.error(`No Vite, Next.js or Expo found in ${where}'s package.json.`);
    return null;
  }
  p.log.warn(`No Vite, Next.js or Expo found in ${where}'s package.json.`);
  const framework = await choose(
    'Which one is it?',
    (['vite', 'next', 'expo'] as Framework[]).map((f) => ({ value: f, label: FRAMEWORK_LABEL[f] })),
  );
  return { root, framework, reason: 'picked' };
}

export async function runInit(flags: InitCliFlags): Promise<void> {
  p.intro(`${kbachTag()} init ${gray(VERSION)}`);
  const base = noTerminalNotice({ root: flags.cwd, pm: flags.pm ?? 'npm', dryRun: flags.dryRun, yes: flags.yes });

  const target = await pickTarget(flags.cwd, flags.cwd);
  if (!target) {
    process.exitCode = 1;
    p.outro('Nothing was changed.');
    return;
  }

  const pm = flags.pm ?? detectPackageManager(target.root);
  const where = rel(flags.cwd, target.root);
  const inFolder = where === '.' ? '' : ` in ${where}`;
  p.log.step(`${FRAMEWORK_LABEL[target.framework]}${inFolder} ${gray(`${target.reason} · ${pm}`)}`);

  const flow = FLOWS[target.framework];
  p.note(flow.plan(target.root).map((line) => `· ${line}`).join('\n'), flags.dryRun ? 'Kbach would' : 'Kbach will');

  const opts = { ...base, root: target.root, pm };
  const answers = await askQuestions(opts, flow.web);
  await flow.run({ ...opts, changes: new Changes(target.root, opts.dryRun) }, answers);
}
