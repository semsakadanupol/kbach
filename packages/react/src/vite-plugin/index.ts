import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync } from 'fs';
import { join, dirname, basename } from 'path';
import { rewriteVariantGroups } from './groups';
import { expandGroups } from './wasmNode';
import { pathToFileURL } from 'url';
import { createRequire } from 'module';
import type { Plugin } from 'vite';
import { writeKbachToFile, KBACH_START, KBACH_END } from './format';
import { isScannedSourceFile } from './scan';
import { defaultTheme } from '../theme';
import type { ThemeConfig } from '../theme';
import { resolveKbachConfig } from '../config';
import type { KbachConfig } from '../config';
import { themeScript } from '../themeScript';
import type { ThemeMode } from '../darkModeStore';
import { createKbachStaticCssEngine, readSourceFile, type KbachStaticCssEngine } from '../staticCss/engine';
import { kbachTag } from '../terminalWarn';

export interface KbachPluginOptions {
  /** Defaults to the same defaultTheme the runtime uses — pass your own to keep both in sync. */
  theme?: ThemeConfig;
  /**
   * A `kbach.config.js`-style config object, resolved the same way
   * `applyKbachConfig()` resolves it for the runtime — import the SAME
   * config file here and in your app's own `applyKbachConfig()` call, and
   * build-time CSS generation and runtime resolution always agree, with no
   * synchronization step needed (`resolveKbachConfig` is a pure function:
   * same input, same output, in Node.js here and in the browser there).
   * Ignored if `theme` is also supplied. Only needed for an explicit
   * override, though — if BOTH this and `theme` are omitted, `kbach()`
   * auto-discovers a `kbach.config.js` at the project root on its own (see
   * `loadConfigFile`'s own doc comment), the same zero-config convenience
   * `tailwind.config.js` gets from Tailwind's own PostCSS plugin.
   */
  config?: KbachConfig;
  /** Directories to scan for class strings (relative to Vite root). */
  include?: string[];
  /**
   * Class names to always include in the generated kbach.css, even if no
   * scan finds them literally in your source — for dynamically-built class
   * strings static extraction can't see (e.g. `` `bg-${color}-6` ``). Same
   * purpose as Tailwind's `safelist`.
   */
  safelist?: string[];
  /**
   * Path to the `kbach:start`/`kbach:end` marker file, relative to Vite's
   * resolved root. Not needed for the common case — `kbach()` auto-detects
   * it (see `findMainCSSFile`'s own doc comment) by finding wherever you
   * actually put the two marker comments, regardless of whether your
   * project's source root is `src/`, `app/` (React Router v7's framework
   * mode), or anything else in `include`. Set this explicitly only to
   * disambiguate a genuinely unusual layout (a marker file outside every
   * `include` directory, or more than one candidate present at once).
   */
  cssFile?: string;
  /**
   * The no-flash theme script (2026-11-29): with `darkMode: 'class'` or `'attribute'`, the plugin
   * puts a small script at the top of index.html's `<head>` that applies the saved light/dark
   * choice before the first paint (themeScript.ts). `{ defaultMode }` sets the mode for a visitor
   * with no saved choice, as your `<ThemeProvider defaultMode>` does ('system' by default); `false`
   * leaves index.html alone. Server-rendered apps have no index.html: they render
   * `<KbachThemeScript />` in `<head>` instead.
   */
  themeScript?: false | { defaultMode?: ThemeMode };
}

/**
 * Finds where to read/write the `kbach:start`/`kbach:end` marker file,
 * with no configuration required for the common case:
 *
 * 1. An explicit `cssFile` always wins (the one supported escape hatch).
 * 2. Otherwise, look for a `kbach.css` already containing BOTH markers in
 *    each `include` directory (in order) and the project root itself —
 *    wherever you actually created it is where this plugin keeps using it,
 *    regardless of which framework convention (`src/`, `app/`, ...) that
 *    is. This is what makes React Router v7's framework mode (`app/
 *    kbach.css`) and a plain Vite app (`src/kbach.css`) both "just work"
 *    with the exact same `kbach()` call — no per-framework option needed.
 * 3. No marked file exists yet (first run in a fresh project) — pick the
 *    first `include` directory that already exists as a real directory on
 *    disk, so the file this plugin is about to CREATE lands somewhere that
 *    won't need its own parent directory made up out of nothing.
 * 4. Nothing in `include` exists yet either (a genuinely empty project,
 *    scaffolded before its first source file) — fall back to the first
 *    configured `include` entry regardless; `writeMainCSSFile` (below)
 *    creates its parent directory unconditionally, so this never crashes
 *    even here.
 */
export function findMainCSSFile(root: string, includeDirs: string[], explicitCssFile?: string): string {
  if (explicitCssFile) return join(root, explicitCssFile);

  const searchDirs = [...includeDirs, '.'];
  for (const dir of searchDirs) {
    const candidate = join(root, dir, 'kbach.css');
    if (!existsSync(candidate)) continue;
    try {
      const content = readFileSync(candidate, 'utf-8');
      if (content.includes(KBACH_START) && content.includes(KBACH_END)) return candidate;
    } catch {
      // Unreadable — not a valid candidate, keep looking.
    }
  }

  for (const dir of includeDirs) {
    const full = join(root, dir);
    try {
      if (statSync(full).isDirectory()) return join(full, 'kbach.css');
    } catch {
      // Doesn't exist — not this one.
    }
  }

  return join(root, includeDirs[0] ?? 'src', 'kbach.css');
}

export const DEFAULT_SCAN_DIRS = ['src', 'app', 'pages', 'components'];

// A bulk change (git checkout/branch switch/rebase touching many files)
// fires one add/unlink/handleHotUpdate event per file in quick succession —
// without batching, each one independently re-walks every active token
// (generateCSS) and does a full kbach.css read+diff+write (writeKbachToFile),
// so N changed files means N full recomputations instead of one. Exported so
// tests can advance fake timers by exactly this amount rather than
// duplicating the constant.
export const CSS_SYNC_DEBOUNCE_MS = 50;

function writeFileEnsuringDir(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, 'utf-8');
}

function isEsmRequireFailure(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  // `ERR_REQUIRE_ESM` — older Node's classic "require() can't load a real
  // ESM module" error. The `ReferenceError`/"ES module scope" message
  // shape is newer Node's `require(esm)` support: it DOES attempt to run
  // the file as ESM (since the nearest package.json says "type": "module"),
  // which then throws on the file's own CJS-only `module`/`exports`
  // globals not existing there — a different failure shape, same root
  // cause (a `.js` file whose actual syntax doesn't match how this
  // project's package.json says `.js` files should be interpreted).
  return (err as NodeJS.ErrnoException).code === 'ERR_REQUIRE_ESM' || /is not defined in ES module scope/.test(err.message);
}

// Both loaders read the file fresh every time: the dev server is one
// long-lived process, and Node caches require() and import() by path, so
// a reload after an edit (see the plugin's config watcher) would
// otherwise get the old contents back.
async function importConfigModule(path: string): Promise<KbachConfig | undefined> {
  const url = pathToFileURL(path).href;
  let mod: { default?: KbachConfig };
  try {
    mod = (await nativeImport(url + '?t=' + Date.now())) as typeof mod;
  } catch (err) {
    // A vm sandbox with no native import() (vitest's module runner): a plain
    // import() works there, just without the cache-buster.
    if ((err as NodeJS.ErrnoException).code !== 'ERR_VM_DYNAMIC_IMPORT_CALLBACK_MISSING') throw err;
    mod = (await import(url)) as typeof mod;
  }
  return (mod.default ?? mod) as KbachConfig;
}

// Node's own import(), built at runtime so no bundler or module runner
// rewrites it (Vite loads its own config files the same way); the `?t=`
// query only busts Node's ESM cache through a real import().
const nativeImport = new Function('url', 'return import(url)') as (url: string) => Promise<unknown>;

function requireConfigModule(root: string, path: string): KbachConfig | undefined {
  const req = createRequire(root);
  delete req.cache[req.resolve(path)];
  const mod = req(path) as { default?: KbachConfig };
  return (mod.default ?? mod) as KbachConfig;
}

/** `kbach.config.js` / `.mjs` / `.cjs` directly in `root`. */
export function isConfigFile(root: string, file: string): boolean {
  const norm = (p: string) => p.replace(/\\/g, '/').toLowerCase();
  return /^kbach\.config\.(c|m)?js$/.test(basename(file)) && norm(dirname(file)) === norm(root);
}

/**
 * Auto-discovers a `kbach.config.*` file at the project root — `undefined`
 * if none exists (the common case: most projects have no customization at
 * all, so this is a silent, expected no-op, not a warning).
 *
 * Checks three filenames, in order, mirroring Node's own module-format
 * conventions rather than assuming one: `kbach.config.cjs` (always
 * CommonJS, `module.exports = {...}` — the one unambiguous choice
 * regardless of the project's package.json) and `kbach.config.mjs`
 * (always real ESM, `export default {...}`) are tried first, each loaded
 * the one way that's guaranteed correct for that extension. Only the bare
 * `kbach.config.js` — whose actual meaning depends on the nearest
 * package.json's `"type"` field, exactly like every other `.js` file in
 * the project — needs the fallback below: try `require()` first (correct
 * for `"type": "commonjs"`/no `"type"` field, the more common case), and
 * only on a failure that specifically indicates an ESM/CJS mismatch (see
 * `isEsmRequireFailure`), retry via a real dynamic `import()` instead. A
 * genuine syntax error in an otherwise-correctly-formatted config file is
 * NOT caught here — it propagates as a real, actionable build failure,
 * rather than being silently swallowed into a confusing second attempt.
 *
 * `require()` is built via `createRequire(root)` rather than
 * `createRequire(import.meta.url)` — this file is written as ESM source,
 * but tsup's CJS build output has no real `import.meta.url` (esbuild
 * leaves it `undefined` there), which would make `createRequire` throw for
 * anyone consuming this package's `require('@kbach/react/vite')` entry.
 * `root` works as `createRequire`'s base in either build: it's always an
 * absolute, already-`existsSync`-validated directory, and `require()`
 * given an already-absolute `path` doesn't consult the base for
 * resolution anyway — the base only matters for a relative specifier,
 * which this never passes it. `import()` needs a real `file://` URL, not
 * a bare Windows path (`C:\...` isn't a valid ESM specifier) — hence
 * `pathToFileURL`.
 */
export async function loadConfigFile(root: string): Promise<KbachConfig | undefined> {
  const cjsPath = join(root, 'kbach.config.cjs');
  if (existsSync(cjsPath)) return requireConfigModule(root, cjsPath);

  const mjsPath = join(root, 'kbach.config.mjs');
  if (existsSync(mjsPath)) return importConfigModule(mjsPath);

  const jsPath = join(root, 'kbach.config.js');
  if (!existsSync(jsPath)) return undefined;
  // An ES module goes through import() straight away: in a "type": "module"
  // project, AND a `.js` written with import/export in a project without one
  // (Next.js's default). Node 22+ can require() either, but the module then
  // lives in the ESM cache, which clearing require.cache doesn't touch, so an
  // edited config reloaded stale: the Vite watcher's reload, and every later
  // PostCSS run of a `next dev` (2026-11-29: only a restart picked it up).
  if (isEsmProject(root) || looksLikeEsModule(jsPath)) return importConfigModule(jsPath);
  try {
    return requireConfigModule(root, jsPath);
  } catch (err) {
    if (!isEsmRequireFailure(err)) throw err;
    return importConfigModule(jsPath);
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

/** Whether `root`'s package.json says `.js` files are ES modules. */
function isEsmProject(root: string): boolean {
  try {
    return (JSON.parse(readFileSync(join(root, 'package.json'), 'utf-8')) as { type?: string }).type === 'module';
  } catch {
    return false;
  }
}

/**
 * Resolves the theme to use, applying the same "explicit theme/config
 * always wins over kbach.config.js auto-discovery" precedence both
 * vite-plugin and postcss-plugin need identically.
 */
export async function resolveEffectiveTheme(root: string, options: { theme?: ThemeConfig; config?: KbachConfig }): Promise<ThemeConfig> {
  if (options.theme) return options.theme;
  if (options.config) return resolveKbachConfig(options.config);
  const discovered = await loadConfigFile(root);
  return discovered ? resolveKbachConfig(discovered) : defaultTheme;
}

/**
 * Build-time static CSS generation for Vite — scans source files for
 * Kbach class strings, resolves them through the same Rust engine the
 * runtime uses (via the Node-target WASM build, see wasmNode.ts), and
 * writes a real kbach.css. Auto-detects WHERE that file is (or should be
 * created) via `findMainCSSFile` — no per-framework config needed for
 * `src/`, `app/` (React Router v7's framework mode), or any other
 * `include` convention; create a file with `/* kbach:start *\/` / `/*
 * kbach:end *\/` markers wherever your project's source actually lives
 * and this plugin finds it there.
 *
 * The actual scanning/resolution/generation logic lives in
 * `staticCss/engine.ts`, shared with `postcss-plugin/index.ts` (Next.js/
 * webpack/Turbopack) — this file is now just the Vite-specific wiring:
 * plugin lifecycle hooks, the dev-server watcher, and the debounced
 * file-write.
 */
export function kbach(options: KbachPluginOptions = {}): Plugin {
  const includeDirs = options.include ?? DEFAULT_SCAN_DIRS;
  const safelist = options.safelist ?? [];

  // Placeholders, good enough for anything that (incorrectly) ran before
  // configResolved — real resolution happens there instead, once Vite's
  // actual project root is known; `process.cwd()` is only a rough guess
  // until then.
  let root = process.cwd();
  let theme = defaultTheme;
  let engine: KbachStaticCssEngine = createKbachStaticCssEngine({ root, theme, includeDirs, safelist });
  // Resolved once in configResolved (see findMainCSSFile) and reused for
  // the rest of this plugin instance's lifetime — a mid-session filesystem
  // scan on every single write would be wasteful, and re-detecting after
  // the first write could theoretically land on a DIFFERENT file if a
  // second marked candidate showed up mid-session, which would be far more
  // surprising than just committing to whatever was found first.
  let mainCSSFilePath = join(root, 'src', 'kbach.css');

  function mainCSSFile(): string {
    return mainCSSFilePath;
  }

  function syncMainCSSFile(server?: { watcher: { emit(event: string, ...args: unknown[]): unknown } }): void {
    const changed = writeKbachToFile(mainCSSFile(), engine.generateCSS(), readSourceFile, writeFileEnsuringDir);
    if (changed && server) server.watcher.emit('change', mainCSSFile());
  }

  // Coalesces same-tick/near-simultaneous events into a single
  // syncMainCSSFile call, trailing-edge — each new event pushes the sync
  // out rather than running immediately, so a burst settles to exactly one
  // recompute+write after CSS_SYNC_DEBOUNCE_MS of quiet, not one per file.
  // The engine's own per-file Maps are still updated synchronously per
  // event (cheap, and needed so a later event in the same burst sees prior
  // events' results) — only the expensive generateCSS+write is deferred.
  let syncTimer: ReturnType<typeof setTimeout> | null = null;
  function scheduleSync(server?: Parameters<typeof syncMainCSSFile>[0]): void {
    if (syncTimer) clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
      syncTimer = null;
      syncMainCSSFile(server);
    }, CSS_SYNC_DEBOUNCE_MS);
  }

  /**
   * Re-reads kbach.config.* and rebuilds everything that depends on it:
   * the theme, a fresh engine (its per-token CSS cache was built for the
   * old theme), the scan, and kbach.css. A config that fails to load
   * (a syntax error mid-edit) is reported and the current theme kept,
   * rather than taking the dev server down.
   */
  async function reloadConfig(server?: Parameters<typeof syncMainCSSFile>[0]): Promise<void> {
    if (options.theme || options.config) return; // an explicit theme/config option wins over the file
    try {
      theme = await resolveEffectiveTheme(root, options);
    } catch (err) {
      console.warn(`${kbachTag()} Couldn't reload kbach.config: ${(err as Error).message}`);
      return;
    }
    engine = createKbachStaticCssEngine({ root, theme, includeDirs, safelist });
    engine.scanProjectCssSelectorsOnce();
    engine.initialScan();
    engine.processSafelist();
    syncMainCSSFile(server);
  }

  return {
    name: 'kbach',
    enforce: 'pre',

    async configResolved(resolved) {
      root = resolved.root;
      theme = await resolveEffectiveTheme(root, options);
      engine = createKbachStaticCssEngine({ root, theme, includeDirs, safelist });
      mainCSSFilePath = findMainCSSFile(root, includeDirs, options.cssFile);
    },

    // The no-flash theme script, first in <head>, so the saved light/dark choice is on <html>
    // before anything paints (themeScript.ts). Only when a button can switch the theme: with
    // 'media' the CSS follows the system by itself. Read at request time, so a darkMode changed in
    // kbach.config.js while the dev server runs is followed.
    transformIndexHtml() {
      if (options.themeScript === false || theme.darkMode === 'media') return;
      return [{ tag: 'script', children: themeScript({ darkMode: theme.darkMode, defaultMode: options.themeScript?.defaultMode }), injectTo: 'head-prepend' }];
    },

    buildStart() {
      // Index project stylesheets BEFORE scanning JS/TSX — the unknown-
      // utility check needs the full picture of what's already styled
      // elsewhere, not a partial one.
      engine.scanProjectCssSelectorsOnce();
      engine.initialScan();
      engine.processSafelist();
      writeKbachToFile(mainCSSFile(), engine.generateCSS(), readSourceFile, writeFileEnsuringDir);
    },

    // handleHotUpdate covers edits; add/unlink (create/delete) land on the
    // raw watcher instead — Vite's handleHotUpdate hook only fires for
    // type === "update".
    configureServer(server) {
      const onAddOrUnlink = (file: string, isUnlink: boolean) => {
        if (file.includes('node_modules')) return;
        if (isConfigFile(root, file)) {
          void reloadConfig(server);
          return;
        }
        // only what the initial scan reads (not a build/ written while the server runs)
        if (!isScannedSourceFile(root, includeDirs, file)) return;
        if (isUnlink) {
          engine.removeFile(file);
        } else {
          try {
            engine.processFile(file, readSourceFile(file));
          } catch {
            engine.removeFile(file);
          }
        }
        scheduleSync(server);
      };
      server.watcher.on('add', (file) => onAddOrUnlink(file, false));
      server.watcher.on('unlink', (file) => onAddOrUnlink(file, true));
    },

    // Variant groups (`hover:(a b)`) expanded in your source files' strings, so the flat classes
    // reach the page: a browser splits a class attribute on spaces, and a group can never match a
    // selector as written (groups.ts; the engine's groups.rs does the expanding)
    transform(code, id) {
      const file = id.split('?')[0]!;
      if (file.includes('node_modules') || !/\.(?:[cm]?[jt]sx?)$/.test(file)) return null;
      const next = rewriteVariantGroups(code, expandGroups);
      // (line numbers kept, so the code doesn't move: no map of its own)
      return next === null ? null : { code: next, map: null };
    },

    async handleHotUpdate({ file, server }) {
      if (file.includes('node_modules')) return;
      // kbach.config.js changed: rebuild the theme and the whole kbach.css
      // now, instead of after a dev-server restart. Vite's own update for
      // the file (an app that imports it for applyKbachConfig) continues
      // as normal.
      if (isConfigFile(root, file)) {
        await reloadConfig(server);
        return;
      }
      if (!isScannedSourceFile(root, includeDirs, file)) return;
      try {
        engine.processFile(file, readSourceFile(file));
      } catch {
        engine.removeFile(file);
      }
      scheduleSync(server);
    },
  };
}
