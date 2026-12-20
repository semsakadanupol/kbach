import { existsSync, readFileSync } from 'node:fs';
import { join, normalize, relative, isAbsolute, sep } from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import type { KbachConfig } from './kbachConfigResolve';
import { evalWindowConfig, setsWindowConfig } from './htmlConfig';

/** Loads a project's `kbach.config.*` as @kbach/react's `loadConfigFile` does. */
function isEsmRequireFailure(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const code = (err as NodeJS.ErrnoException).code;
  // ERR_REQUIRE_ASYNC_MODULE: require() can't load ESM with top-level `await`, but import() can.
  return code === 'ERR_REQUIRE_ESM' || code === 'ERR_REQUIRE_ASYNC_MODULE' || /is not defined in ES module scope/.test(err.message);
}

/** Case-insensitive on Windows, where `require.cache` keys and VS Code's own `uri.fsPath` can disagree on drive-letter case. */
function pathKey(p: string): string {
  const n = normalize(p);
  return process.platform === 'win32' ? n.toLowerCase() : n;
}

/** A file inside `root`'s own source tree — not outside it, and not anything under a `node_modules`. */
function isProjectLocalFile(root: string, file: string): boolean {
  const rel = relative(root, file);
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel) && !rel.split(sep).includes('node_modules');
}

/**
 * The files each root's config loaded last time: the config and, for CommonJS, every file it
 * `require()`d. They're cleared from require.cache before a reload, and a change to any of them
 * reloads the theme (`rootsDependingOn`). An ES module's own imports can't be tracked.
 */
const configDependencies = new Map<string, { root: string; files: Set<string> }>();

/** Every project root whose last-loaded config depends on `file` (see `configDependencies`). */
export function rootsDependingOn(file: string): string[] {
  const key = pathKey(file);
  const roots: string[] = [];
  for (const { root, files } of configDependencies.values()) {
    if (files.has(key)) roots.push(root);
  }
  return roots;
}

// Both loaders get past Node's module cache: the editor runs for hours, and the cache would keep
// serving a config's first version. engine.ts decides when to reload.
async function importConfigModule(root: string, path: string): Promise<KbachConfig | undefined> {
  configDependencies.set(pathKey(root), { root, files: new Set([pathKey(path)]) });
  // A new query string makes each reload a new module; ESM has no cache to clear. Each reload
  // leaves one old copy in memory.
  const url = `${pathToFileURL(path).href}?t=${Date.now()}`;
  const mod = (await import(url)) as { default?: KbachConfig };
  return (mod.default ?? mod) as KbachConfig;
}

function requireConfigModule(root: string, path: string): KbachConfig | undefined {
  const req = createRequire(root);
  const resolved = req.resolve(path);
  // Clears only what this config loaded, never every local module (the extension's own included).
  const previous = configDependencies.get(pathKey(root))?.files ?? new Set<string>();
  for (const cachedPath of Object.keys(req.cache)) {
    if (cachedPath === resolved || previous.has(pathKey(cachedPath))) delete req.cache[cachedPath];
  }
  const before = new Set(Object.keys(req.cache));
  try {
    const mod = req(path) as { default?: KbachConfig };
    return (mod.default ?? mod) as KbachConfig;
  } finally {
    // In `finally` so a config whose HELPER has the syntax error still
    // records that helper — saving the fix to it then re-triggers a load.
    const files = new Set([pathKey(resolved)]);
    for (const cachedPath of Object.keys(req.cache)) {
      if (!before.has(cachedPath) && isProjectLocalFile(root, cachedPath)) files.add(pathKey(cachedPath));
    }
    configDependencies.set(pathKey(root), { root, files });
  }
}

/**
 * Loads `kbach.config.*` from `root`; undefined when there's none. `.cjs` and `.mjs` load their one
 * way; `.js` tries require() and falls back to import() only for an ESM/CJS mismatch. A syntax
 * error is thrown, so the caller can show it.
 */
export async function loadConfigFile(root: string): Promise<KbachConfig | undefined> {
  const cjsPath = join(root, 'kbach.config.cjs');
  if (existsSync(cjsPath)) return requireConfigModule(root, cjsPath);

  const mjsPath = join(root, 'kbach.config.mjs');
  if (existsSync(mjsPath)) return importConfigModule(root, mjsPath);

  const jsPath = join(root, 'kbach.config.js');
  if (!existsSync(jsPath)) {
    configDependencies.delete(pathKey(root));
    return undefined;
  }
  // A plain HTML project's config is a browser script (`window.kbachConfig = { … }`, which
  // @kbach/browser reads): require() would fail on `window`, so it runs in a sandbox (htmlConfig.ts).
  const jsCode = readFileSync(jsPath, 'utf-8');
  if (setsWindowConfig(jsCode)) {
    configDependencies.set(pathKey(root), { root, files: new Set([pathKey(jsPath)]) });
    return evalWindowConfig(jsCode, jsPath);
  }
  // An ES module goes straight to the cache-busted import(): Node 22+ can require() it, but into
  // the ESM cache, which clearing require.cache doesn't reach.
  if (isEsmProject(root) || looksLikeEsModule(jsPath)) return importConfigModule(root, jsPath);
  try {
    return requireConfigModule(root, jsPath);
  } catch (err) {
    if (!isEsmRequireFailure(err)) throw err;
    return importConfigModule(root, jsPath);
  }
}

/** Whether `root`'s package.json says `.js` files are ES modules. */
function isEsmProject(root: string): boolean {
  try {
    return (JSON.parse(readFileSync(join(root, 'package.json'), 'utf-8')) as { type?: string }).type === 'module';
  } catch {
    return false;
  }
}

/** Whether a `.js` file is written as an ES module: a top-level `export` or `import` statement, comments aside. */
function looksLikeEsModule(path: string): boolean {
  try {
    const code = readFileSync(path, 'utf-8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    return /^\s*(?:export\s|import\s*[\w{*'"])/m.test(code);
  } catch {
    return false;
  }
}
