import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { pageLoadsKbach } from './htmlConfig';

/** The languages the extension reads. `html`: a plain page on @kbach/browser. */
export const LANGUAGES = ['javascript', 'javascriptreact', 'typescript', 'typescriptreact', 'html'];

export const CONFIG_FILES = ['kbach.config.js', 'kbach.config.cjs', 'kbach.config.mjs'];

/** Whether the extension works in a file, and why: shown in the status bar's tooltip. */
export interface FileStatus {
  active: boolean;
  reason: string;
  /** The file that decided it (a package.json or a kbach.config.*), if one did. */
  source?: string;
}

// Dependencies and build output: classes there were written by someone else, or by a tool.
export const SKIPPED_DIRS = ['node_modules', 'dist', 'build', 'out', '.next', '.nuxt', '.expo', '.svelte-kit', '.turbo', '.vercel', '.output', '.git', 'coverage'];

export function isInSkippedDir(filePath: string): boolean {
  return filePath.split(/[\\/]/).slice(0, -1).some((dir) => SKIPPED_DIRS.includes(dir));
}

const SKIPPED_FILE = /(?:\.min\.[cm]?js|\.d\.[cm]?ts|\.generated\.[cm]?[jt]sx?|\.bundle\.[cm]?js)$/i;
// A bigger file is a bundle, or data. Checking it on every keystroke would slow the editor down.
const MAX_LENGTH = 1_000_000;

/** `import … from '@kbach/…'`, `require('@kbach/…')` or `import('@kbach/…')`. */
export function importsKbach(code: string): boolean {
  return /(?:\bfrom\s*|\brequire\s*\(\s*|\bimport\s*\(\s*|^\s*import\s*)['"]@kbach\//m.test(code);
}

interface PackageJson {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
}

function readPackageJson(dir: string): PackageJson | null {
  try {
    return JSON.parse(readFileSync(join(dir, 'package.json'), 'utf-8')) as PackageJson;
  } catch {
    return null;
  }
}

const allDeps = (pkg: PackageJson) => ({ ...pkg.peerDependencies, ...pkg.devDependencies, ...pkg.dependencies });

/**
 * What a folder says about Kbach, walking up from it:
 * - a `kbach.config.*` on the way: Kbach;
 * - a package.json with an `@kbach/*` package: Kbach;
 * - a package.json with other dependencies: that's the project, and it doesn't use Kbach. Stop.
 *   (A Tailwind app inside a Kbach monorepo stays quiet.)
 * - a package.json with no dependencies (`{"type":"module"}` in a subfolder): keep going.
 * It stops at a repository's root (a `.git` folder) or at `stopAt`, the workspace folder.
 */
export function detectFolder(startDir: string, stopAt: readonly string[] = []): FileStatus {
  let dir = startDir;
  let project: string | null = null;
  for (;;) {
    const config = CONFIG_FILES.find((f) => existsSync(join(dir, f)));
    if (config) return { active: true, reason: `${config} found`, source: join(dir, config) };

    const pkg = readPackageJson(dir);
    if (pkg) {
      const deps = allDeps(pkg);
      const kbach = Object.keys(deps).find((d) => d.startsWith('@kbach/'));
      if (kbach) return { active: true, reason: `${kbach} in package.json`, source: join(dir, 'package.json') };
      if (Object.keys(deps).length > 0) {
        project = join(dir, 'package.json');
        break;
      }
    }

    const parent = dirname(dir);
    if (parent === dir || existsSync(join(dir, '.git')) || stopAt.includes(dir)) break;
    dir = parent;
  }
  return project
    ? { active: false, reason: 'This project has no @kbach/ package and no kbach.config.js', source: project }
    : { active: false, reason: 'Not in a project that uses Kbach' };
}

/** Folder results, which read the disk. Cleared when a package.json or a config changes. */
const folderCache = new Map<string, FileStatus>();

export function clearDetectionCache(): void {
  folderCache.clear();
}

export interface DetectOptions {
  /** `kbach.detect: "always"`: every JS, TS and HTML file, Kbach or not. */
  always?: boolean;
  /** Where the walk up stops, besides a repository's root: the workspace folders. */
  stopAt?: readonly string[];
}

/**
 * Whether the extension works in this file, the way Prettier decides with its ignore list and
 * config: the language, then dependencies and build output, then the file itself (a page that
 * loads Kbach, an `@kbach/` import), then its project.
 *
 * `filePath` is null for an unsaved file: only its text can say.
 */
export function detectFile(filePath: string | null, languageId: string, text: string, options: DetectOptions = {}): FileStatus {
  if (!LANGUAGES.includes(languageId)) return { active: false, reason: 'Kbach reads JavaScript, TypeScript and HTML files' };
  if (filePath && (isInSkippedDir(filePath) || SKIPPED_FILE.test(basename(filePath)))) {
    return { active: false, reason: 'A dependency, build output or generated file' };
  }
  if (text.length > MAX_LENGTH) return { active: false, reason: 'Too large to check: over a million characters' };

  if (languageId === 'html' ? pageLoadsKbach(text) : importsKbach(text)) {
    return { active: true, reason: languageId === 'html' ? 'This page loads Kbach' : 'This file imports @kbach/' };
  }

  let folder: FileStatus | undefined;
  if (filePath) {
    const dir = dirname(filePath);
    folder = folderCache.get(dir);
    if (!folder) {
      folder = detectFolder(dir, options.stopAt);
      folderCache.set(dir, folder);
    }
    if (folder.active) return folder;
  }
  if (options.always) return { active: true, reason: 'kbach.detect is "always"' };
  return folder ?? { active: false, reason: 'An unsaved file that doesn’t import @kbach/' };
}
