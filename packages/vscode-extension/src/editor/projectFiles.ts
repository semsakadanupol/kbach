// What to forget when a file that feeds a theme changes.
import * as vscode from 'vscode';
import * as path from 'node:path';
import { CONFIG_FILES } from '../detectFile';
import { invalidateAllThemes, invalidateThemeJsonForRoot } from '../engine';
import { rootsDependingOn } from '../kbachConfigLoader';
import { forgetCompletions } from './completion';
import { forgetDetection, forgetLoggedStatuses, forgetReactNativeFolders } from './fileStatus';
import { logInfo, shortPath } from './log';
import { forgetAllConfigProblems, forgetConfigProblem, forgetThemeColors } from './theme';

/** Every JS and JSON file: a config can `require()` helpers. `projectFileChanged` picks the ones that matter. */
export const PROJECT_FILES = '**/*.{js,cjs,mjs,json}';

/**
 * A file was saved, or changed on disk (`git pull`, another tool). If a theme depends on it, its
 * projects' themes are forgotten and the answer is true. That's a `kbach.config.*`, a `package.json`
 * (it decides the default theme), or a file a config `require()`s.
 */
export function projectFileChanged(uri: vscode.Uri): boolean {
  const { fsPath } = uri;
  if (uri.scheme !== 'file' || fsPath.split(/[\\/]/).includes('node_modules')) return false;

  const name = path.basename(fsPath);
  const roots = new Set(rootsDependingOn(fsPath));
  if (CONFIG_FILES.includes(name)) {
    roots.add(path.dirname(fsPath));
    forgetDetection();
    logInfo(`${shortPath(fsPath)} changed: reloading it`);
  }
  if (name === 'package.json') {
    roots.add(path.dirname(fsPath));
    forgetDetection();
    forgetReactNativeFolders();
  }
  if (roots.size === 0) return false;

  for (const root of roots) {
    invalidateThemeJsonForRoot(root);
    forgetConfigProblem(root);
  }
  forgetThemeCaches();
  return true;
}

/** These are kept by theme, so they're never wrong. Cleared so old themes don't pile up. */
function forgetThemeCaches(): void {
  forgetCompletions();
  forgetThemeColors();
}

/** Everything read from disk, except the stylesheets. */
export function forgetEverything(): void {
  forgetDetection();
  forgetLoggedStatuses();
  forgetReactNativeFolders();
  invalidateAllThemes();
  forgetAllConfigProblems();
  forgetThemeCaches();
}
