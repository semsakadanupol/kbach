import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as p from '@clack/prompts';
import { installPackage, installCommand } from '../pm';
import { installedVersion, listedInPackageJson } from '../installed';
import { writeFileAtomic } from '../fsAtomic';
import { isInteractive } from '../isInteractive';
import { writeKbachConfigIfNeeded, type DarkModeChoice } from '../configFile';
import { writeAiRules } from '../aiRules';
import type { PatchResult } from '../codemods/ast';
import { Changes, cancelAndExit, elapsed, markWritten, progress, rel } from '../ui';
import { gray, red } from '../style';
import { RUN } from '../version';
import type { InitFlowOptions } from './types';

/** A flow's options, with the record of what it changed. */
export interface Flow extends InitFlowOptions {
  changes: Changes;
}

/** The questions `init` asks before it writes anything. */
export interface Answers {
  darkMode: DarkModeChoice | null;
  aiRules: boolean;
}

async function ask<T>(question: Promise<T | symbol>): Promise<T> {
  const answer = await question;
  if (p.isCancel(answer)) cancelAndExit();
  return answer as T;
}

/**
 * Every question up front, so nothing is written until they're answered. `web`: the dark mode
 * question is only for the web; on a phone the mode follows the device with no setup.
 */
export async function askQuestions(opts: InitFlowOptions, web: boolean): Promise<Answers> {
  if (opts.yes) return { darkMode: null, aiRules: true };
  const darkMode = web
    ? await ask<DarkModeChoice | null>(
        p.select({
          message: 'How should dark mode switch?',
          options: [
            { value: null, label: 'Follow the system setting', hint: 'no config file needed' },
            { value: 'class' as const, label: 'With a toggle in the app', hint: "class=\"dark\" on <html>, darkMode: 'class'" },
            { value: 'attribute' as const, label: 'With a toggle, as an attribute', hint: "data-theme=\"dark\", darkMode: 'attribute'" },
          ],
          initialValue: null,
        }),
      )
    : null;
  const aiRules = await ask<boolean>(
    p.confirm({
      message: 'Add Kbach rules for AI assistants to AGENTS.md?',
      initialValue: true,
    }),
  );
  return { darkMode, aiRules };
}

/**
 * Installs `pkg` unless the project already has it. False when the install failed: the flow then
 * stops before editing anything, so the project isn't left pointing at a missing package.
 */
export async function installStep(opts: Flow, pkg: string): Promise<boolean> {
  const version = installedVersion(opts.root, pkg);
  if (version && listedInPackageJson(opts.root, pkg)) {
    p.log.step(`${pkg} ${gray(`${version} already installed`)}`);
    return true;
  }
  if (opts.dryRun) {
    p.log.success(`Would run ${installCommand(opts.pm, pkg)}`);
    return true;
  }
  const s = progress();
  const started = Date.now();
  s.start(`Installing ${pkg} with ${opts.pm}`);
  markWritten();
  try {
    await installPackage(opts.pm, pkg, opts.root);
  } catch (err) {
    s.stop(red(`Couldn't install ${pkg}`));
    // the last lines are where package managers say what went wrong
    p.log.error((err as Error).message.trim().split('\n').slice(-15).join('\n'));
    p.log.info(
      'Nothing else was changed. Fix the error above, then run init again, ' +
        `or install it yourself: ${installCommand(opts.pm, pkg)}`,
    );
    process.exitCode = 1;
    return false;
  }
  const installed = installedVersion(opts.root, pkg) ?? '';
  s.stop(`Installed ${pkg} ${gray(`${installed} in ${elapsed(started)}`.trim())}`);
  return true;
}

/**
 * Applies a codemod to `file`. Already done: says so. Unsure: leaves the file alone and shows the
 * snippet to paste.
 */
export function editStep(
  opts: Flow,
  file: string,
  patch: (source: string) => PatchResult | { changed: boolean; code: string },
  what: string,
  snippet: string,
): void {
  const result = patch(readFileSync(file, 'utf-8'));
  if ('reason' in result) {
    opts.changes.manual(`Couldn't safely edit ${rel(opts.root, file)} (${result.reason}). Add this yourself:`, snippet);
    return;
  }
  if (!result.changed) {
    opts.changes.kept(file);
    return;
  }
  if (!opts.dryRun) writeFileAtomic(file, result.code);
  opts.changes.updated(file, what);
}

/** Creates `file` with `content`. */
export function createStep(opts: Flow, file: string, content: string, what?: string): void {
  if (!opts.dryRun) writeFileAtomic(file, content);
  opts.changes.created(file, what);
}

/** Writes kbach.config.js for a toggle; following the system needs no file. */
export function darkModeStep(opts: Flow, choice: DarkModeChoice | null): void {
  const result = writeKbachConfigIfNeeded(opts.root, choice, opts.dryRun);
  const file = join(opts.root, 'kbach.config.js');
  if (result === 'created') opts.changes.created(file, `darkMode: '${choice}'`);
  else if (result === 'skipped-exists') opts.changes.kept(file, `already exists, left as it is (set darkMode: '${choice}' there)`);
}

/** Writes the AI rules into AGENTS.md and the other instruction files that exist. */
export function aiRulesStep(opts: Pick<Flow, 'root' | 'dryRun' | 'changes'>, wanted: boolean): void {
  if (!wanted) return;
  const results = writeAiRules(opts.root, opts.dryRun);
  for (const { path, result } of results) {
    const file = join(opts.root, path);
    if (result === 'created') opts.changes.created(file, 'Kbach rules for AI assistants');
    else if (result === 'added' || result === 'updated') opts.changes.updated(file, 'Kbach rules for AI assistants');
    else if (result === 'up-to-date') opts.changes.kept(file, 'AI rules already current');
  }
  if (results.find((r) => r.path === 'CLAUDE.md')?.result === 'skipped-missing') {
    p.log.info(gray('Claude Code reads CLAUDE.md, not AGENTS.md. If you use it, add a CLAUDE.md with the line @AGENTS.md'));
  }
}

/** The summary, the next steps, and the closing line. */
export function finish(opts: Flow, next: string[]): void {
  const { changes } = opts;
  p.log.info(changes.summary() + (opts.dryRun ? gray(' Dry run: nothing was written.') : ''));
  if (next.length) p.note(next.join('\n'), 'Next');
  if (changes.manualSteps) {
    const steps = changes.manualSteps === 1 ? 'one step' : `${changes.manualSteps} steps`;
    p.outro(`Almost done: ${steps} above to do by hand, then ${gray(`${RUN} doctor`)} checks it.`);
  } else {
    p.outro(opts.dryRun ? 'Run it again without --dry-run to make these changes.' : 'Kbach is ready.');
  }
}

/** Once, at the start: without a terminal the questions can't be asked. */
export function noTerminalNotice(opts: InitFlowOptions): InitFlowOptions {
  if (opts.yes || isInteractive()) return opts;
  p.log.info('No terminal to ask in, so the default answers are used (as with --yes).');
  return { ...opts, yes: true };
}
