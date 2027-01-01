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
   * A `kbach.config.js` object, resolved as `applyKbachConfig()` does at run time, so the build and
   * the app agree. Ignored when `theme` is given. With neither, `kbach()` finds `kbach.config.*` at
   * the project root itself.
   */
  config?: KbachConfig;
  /** Directories to scan for class strings (relative to Vite root). */
  include?: string[];
  /**
   * Classes to always include, even when no source file has them as written: for class names built
   * at run time (`` `bg-${color}-6` ``). Like Tailwind's `safelist`.
   */
  safelist?: string[];
  /**
   * The file with the `kbach:start`/`kbach:end` markers, relative to Vite's root. Usually not
   * needed: `kbach()` finds the marked file in `src/`, `app/` or any `include` folder
   * (`findMainCSSFile`).
   */
  cssFile?: string;
  /**
   * The no-flash theme script: with `darkMode: 'class'` or `'attribute'`, the plugin puts a small
   * script first in index.html's `<head>`, which applies the saved light/dark choice before the
   * first paint. `{ defaultMode }` is the mode for a visitor with no saved choice, as your
   * `<ThemeProvider defaultMode>` ('system' by default); `false` leaves index.html alone.
   * Server-rendered apps render `<KbachThemeScript />` in `<head>` instead.
   */
  themeScript?: false | { defaultMode?: ThemeMode };
}

/**
 * Where the marked CSS file is, with no config:
 * 1. `cssFile`, when given.
 * 2. A `kbach.css` with both markers, in each `include` folder in order, then the root.
 * 3. Otherwise the first `include` folder that exists, for a new file.
 * 4. Otherwise the first `include` entry; the folder is created when the file is written.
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

// Many files changing at once (a branch switch) write kbach.css once, after this quiet time.
// Exported for tests.
export const CSS_SYNC_DEBOUNCE_MS = 50;

function writeFileEnsuringDir(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, 'utf-8');
}

function isEsmRequireFailure(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  // Either way, the file's syntax doesn't match its package.json "type": older Node has a code for
  // it, newer Node throws a ReferenceError when it runs a CommonJS `.js` as ESM.
  if ((err as NodeJS.ErrnoException).code === 'ERR_REQUIRE_ESM') return true;
  return /is not defined in ES module scope/.test(err.message);
}

// Both loaders read the file fresh: Node caches modules by path, and the dev server runs for hours.
async function importConfigModule(path: string): Promise<KbachConfig | undefined> {
  // The `?t=` query only busts Node's ESM cache. The comments keep a bundler
  // that takes this file in from turning the import into one of its own.
  const url = pathToFileURL(path).href + '?t=' + Date.now();
  const loaded = await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ /* @vite-ignore */ url);
  const mod = loaded as { default?: KbachConfig };
  return (mod.default ?? mod) as KbachConfig;
}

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
 * Finds and loads `kbach.config.*` at the project root; undefined when there's none (the usual
 * case). `.cjs` and `.mjs` load their one way. A bare `.js` depends on package.json's "type": it
 * tries `require()`, and falls back to `import()` only for an ESM/CJS mismatch. A syntax error is
 * thrown, as a real build error.
 *
 * `createRequire(root)`, not `import.meta.url`: the CommonJS build has no `import.meta.url`.
 * `import()` takes a `file://` URL, not a Windows path.
 */
export async function loadConfigFile(root: string): Promise<KbachConfig | undefined> {
  const cjsPath = join(root, 'kbach.config.cjs');
  if (existsSync(cjsPath)) return requireConfigModule(root, cjsPath);

  const mjsPath = join(root, 'kbach.config.mjs');
  if (existsSync(mjsPath)) return importConfigModule(mjsPath);

  const jsPath = join(root, 'kbach.config.js');
  if (!existsSync(jsPath)) return undefined;
  // An ES module goes to import() straight away: any `.js` in a "type": "module" project, and one
  // written with import/export without it (Next.js's default). Node 22+ can require() them, but
  // into the ESM cache, which clearing require.cache doesn't reach, so an edited config was read
  // stale.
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
 * The theme to use: an explicit theme or config wins over kbach.config.js. Shared by both plugins.
 */
export async function resolveEffectiveTheme(
  root: string,
  options: { theme?: ThemeConfig; config?: KbachConfig },
): Promise<ThemeConfig> {
  if (options.theme) return options.theme;
  if (options.config) return resolveKbachConfig(options.config);
  const discovered = await loadConfigFile(root);
  return discovered ? resolveKbachConfig(discovered) : defaultTheme;
}

/**
 * Kbach's CSS for Vite: scans the sources for classes, resolves them with the engine's Node build,
 * and writes kbach.css wherever the marked file is (`findMainCSSFile`). The work is done in
 * staticCss/engine.ts, shared with the PostCSS plugin; this is the Vite wiring.
 */
export function kbach(options: KbachPluginOptions = {}): Plugin {
  const includeDirs = options.include ?? DEFAULT_SCAN_DIRS;
  const safelist = options.safelist ?? [];

  // Placeholders until configResolved knows Vite's root.
  let root = process.cwd();
  let theme = defaultTheme;
  let engine: KbachStaticCssEngine = createKbachStaticCssEngine({ root, theme, includeDirs, safelist });
  // Found once in configResolved and kept, so it never moves to another file mid-session.
  let mainCSSFilePath = join(root, 'src', 'kbach.css');

  function mainCSSFile(): string {
    return mainCSSFilePath;
  }

  function syncMainCSSFile(server?: { watcher: { emit(event: string, ...args: unknown[]): unknown } }): void {
    const changed = writeKbachToFile(mainCSSFile(), engine.generateCSS(), readSourceFile, writeFileEnsuringDir);
    if (changed && server) server.watcher.emit('change', mainCSSFile());
  }

  // A burst of events becomes one write of kbach.css, once things are quiet for
  // CSS_SYNC_DEBOUNCE_MS. Each event still updates the file's classes at once.
  let syncTimer: ReturnType<typeof setTimeout> | null = null;
  function scheduleSync(server?: Parameters<typeof syncMainCSSFile>[0]): void {
    if (syncTimer) clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
      syncTimer = null;
      syncMainCSSFile(server);
    }, CSS_SYNC_DEBOUNCE_MS);
  }

  /**
   * Reads kbach.config.* again and rebuilds what depends on it: the theme, the engine, the scan and
   * kbach.css. A config that fails to load (a syntax error mid-edit) is reported, and the current
   * theme kept.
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

    // The no-flash theme script, first in <head>. Only when the theme can be switched: with 'media'
    // the CSS follows the system. Read per request, so a changed darkMode is followed.
    transformIndexHtml() {
      if (options.themeScript === false || theme.darkMode === 'media') return;
      const script = themeScript({ darkMode: theme.darkMode, defaultMode: options.themeScript?.defaultMode });
      return [{ tag: 'script', children: script, injectTo: 'head-prepend' }];
    },

    buildStart() {
      // Project stylesheets first: the unknown-class check needs to know what they style.
      engine.scanProjectCssSelectorsOnce();
      engine.initialScan();
      engine.processSafelist();
      writeKbachToFile(mainCSSFile(), engine.generateCSS(), readSourceFile, writeFileEnsuringDir);
    },

    // Created and deleted files come from the watcher: handleHotUpdate only fires for edits.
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

    // Variant groups in source files' strings become the flat classes (groups.ts).
    transform(code, id) {
      const file = id.split('?')[0]!;
      if (file.includes('node_modules') || !/\.(?:[cm]?[jt]sx?)$/.test(file)) return null;
      const next = rewriteVariantGroups(code, expandGroups);
      // (line numbers kept, so the code doesn't move: no map of its own)
      return next === null ? null : { code: next, map: null };
    },

    async handleHotUpdate({ file, server }) {
      if (file.includes('node_modules')) return;
      // kbach.config.js changed: rebuild the theme and kbach.css now. Vite's own update for the
      // file goes on as usual.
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
