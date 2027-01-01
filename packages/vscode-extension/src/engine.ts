import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DEFAULT_THEME, WEB_DEFAULT_THEME, type EngineTheme } from './defaultTheme';
import { findProjectRoot } from './projectRoot';
import { loadConfigFile } from './kbachConfigLoader';
import { resolveKbachConfig } from './kbachConfigResolve';
import { htmlConfigSource, loadHtmlConfig } from './htmlConfig';

/**
 * The engine's Node build, copied into dist/ by scripts/copy-engine.mjs. `kbach-core-engine` is a
 * workspace link in this monorepo, which an installed .vsix doesn't have. The path is built at run
 * time so the bundler leaves the file alone: it finds its `.wasm` next to itself.
 *
 * Tests run on src/ with no build, and use the package instead.
 */
const vendoredPath = join(__dirname, 'kbach_core_engine.js');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { generate_css, suggest_class } = require(existsSync(vendoredPath) ? vendoredPath : 'kbach-core-engine/node') as {
  generate_css(classString: string, themeJson: string): string;
  suggest_class?(token: string, themeJson: string): string;
};

export const DEFAULT_THEME_JSON = JSON.stringify(DEFAULT_THEME);
export const WEB_DEFAULT_THEME_JSON = JSON.stringify(WEB_DEFAULT_THEME);

interface GenerateCssResult {
  className: string;
  rules: { rule: string; order: number }[];
}

/**
 * The default theme for a project: `WEB_DEFAULT_THEME` when it depends on kbach-react and not
 * kbach-react-native (Expo Web uses the native defaults), else `DEFAULT_THEME`.
 */
function baseThemeForRoot(root: string): { theme: EngineTheme; json: string } {
  try {
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf-8'));
    const deps = { ...pkg.dependencies, ...pkg.devDependencies, ...pkg.peerDependencies };
    if (deps['kbach-react'] && !deps['kbach-react-native']) return { theme: WEB_DEFAULT_THEME, json: WEB_DEFAULT_THEME_JSON };
  } catch {
    // unreadable/malformed package.json — the binding-agnostic default is the safe answer
  }
  return { theme: DEFAULT_THEME, json: DEFAULT_THEME_JSON };
}

/**
 * Each project root's theme, cached: loading a config reads files and runs JS.
 *
 * It holds the promise, not the string: diagnostics, colors and hover ask at once when a file
 * opens, and share one load. And a load still running when the cache is cleared can't write its old
 * result back.
 */
const themeJsonCache = new Map<string, Promise<string>>();

/** Drops a cached theme for `root` — called when that project's `kbach.config.*` (or a file it loads, or its package.json) changes, so the next resolution re-reads it instead of serving a stale cached value indefinitely. */
export function invalidateThemeJsonForRoot(root: string): void {
  themeJsonCache.delete(root);
  themeJsonCache.delete(root + WEB_KEY);
}

/** Drops every cached theme: Kbach: Restart. */
export function invalidateAllThemes(): void {
  themeJsonCache.clear();
  htmlThemeCache.clear();
}

// The cache key of a root's theme as an HTML page sees it (on the web default, `web` below)
const WEB_KEY = '|web';

async function loadThemeJson(root: string, web: boolean): Promise<string> {
  const base = web ? { theme: WEB_DEFAULT_THEME, json: WEB_DEFAULT_THEME_JSON } : baseThemeForRoot(root);
  const config = await loadConfigFile(root);
  return config ? JSON.stringify(resolveKbachConfig(config, base.theme)) : base.json;
}

/**
 * The theme for a file under `startDir`: its project's `kbach.config.*` merged over the project's
 * default (see `baseThemeForRoot`), or the default theme outside a project. Cached per root.
 *
 * Rejects when the config fails to load, so the caller can tell the user. After that the root uses
 * its default theme until the config changes, so a broken file isn't reported on every keystroke.
 */
export function resolveThemeJsonForDir(startDir: string, options: { web?: boolean } = {}): Promise<string> {
  const web = !!options.web;
  const root = findProjectRoot(startDir);
  if (!root) return Promise.resolve(web ? WEB_DEFAULT_THEME_JSON : DEFAULT_THEME_JSON);
  const key = web ? root + WEB_KEY : root;
  const cached = themeJsonCache.get(key);
  if (cached !== undefined) return cached;

  const pending = loadThemeJson(root, web);
  themeJsonCache.set(key, pending);
  pending.catch(() => {
    // Only if nothing invalidated (and re-started) this root in the meantime.
    if (themeJsonCache.get(key) === pending) themeJsonCache.set(key, Promise.resolve(web ? WEB_DEFAULT_THEME_JSON : baseThemeForRoot(root).json));
  });
  return pending;
}

/** Themes from an HTML page's own config, by what it was read from (the inline script's text, or the file and its mtime). */
const htmlThemeCache = new Map<string, string>();

/**
 * The theme for an HTML page, found the way the page finds it (htmlConfig.ts): an inline
 * `window.kbachConfig`, else a `kbach.config.js` the page loads, else the project's config. All on
 * kbach-react's default theme, which the CDN script uses.
 *
 * Cached by the config's content, so a saved change is read on the next call. Throws when the
 * config's script fails; the next call tries again.
 */
export async function resolveHtmlThemeJson(html: string, documentPath: string): Promise<string> {
  const source = htmlConfigSource(html, documentPath);
  if (!source) return resolveThemeJsonForDir(dirname(documentPath), { web: true });
  const key = source.kind === 'inline' ? 'inline:' + source.code : 'file:' + source.path + ':' + source.mtimeMs;
  const cached = htmlThemeCache.get(key);
  if (cached !== undefined) return cached;
  const json = JSON.stringify(resolveKbachConfig(loadHtmlConfig(source, documentPath), WEB_DEFAULT_THEME));
  if (htmlThemeCache.size > 50) htmlThemeCache.clear();
  htmlThemeCache.set(key, json);
  return json;
}

/**
 * Resolves one class with the real engine, as every other part of Kbach does. No rules means the
 * engine doesn't know it, the same signal as the build's "Unknown class" warning.
 */
export function resolveToken(token: string, themeJson: string = DEFAULT_THEME_JSON): GenerateCssResult {
  const json = generate_css(token, themeJson);
  try {
    return JSON.parse(json) as GenerateCssResult;
  } catch {
    return { className: token, rules: [] };
  }
}

export function isKnownToken(token: string, themeJson: string = DEFAULT_THEME_JSON): boolean {
  if (isMarkerClass(token)) return true;
  if (resolveToken(token, themeJson).rules.length > 0) return true;
  // A light/dark color works in the static build through its CSS variable, for every color utility
  // (`ring-line`, `decoration-accent/40`). Only tried when the first try finds nothing.
  const viaVariables = withColorVariablesJson(themeJson);
  return viaVariables !== themeJson && resolveToken(token, viaVariables).rules.length > 0;
}

/**
 * `group` and `peer`, named or not, and `not-prose`: markers for `group-*`/`peer-*` and `prose`, with no CSS of their own. Same
 * as kbach-react's unknownClassWarnings.ts.
 */
function isMarkerClass(token: string): boolean {
  const base = token.split(':').pop() ?? token;
  if (base === 'not-prose') return true;
  const slash = base.lastIndexOf('/');
  const name = slash === -1 ? base : base.slice(0, slash);
  return (name === 'group' || name === 'peer') && (slash === -1 || slash < base.length - 1);
}

const variableThemeCache = new Map<string, string>();

/**
 * The theme JSON with each light/dark color as `rgb(var(--kb-color-<name>))`, as kbach-react's
 * static build gives it. Memoized per theme.
 */
function withColorVariablesJson(themeJson: string): string {
  const cached = variableThemeCache.get(themeJson);
  if (cached !== undefined) return cached;
  const hex = (v: unknown) => typeof v === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v.trim());
  let result = themeJson;
  try {
    const theme = JSON.parse(themeJson) as { colors?: Record<string, unknown> };
    let changed = false;
    for (const [name, value] of Object.entries(theme.colors ?? {})) {
      const pair = value as { light?: unknown; dark?: unknown } | string;
      if (typeof pair === 'object' && pair !== null && hex(pair.light) && hex(pair.dark)) {
        theme.colors![name] = 'rgb(var(--kb-color-' + name + '))';
        changed = true;
      }
    }
    if (changed) result = JSON.stringify(theme);
  } catch {
    // not JSON: leave it
  }
  if (variableThemeCache.size > 20) variableThemeCache.clear();
  variableThemeCache.set(themeJson, result);
  return result;
}

/**
 * The engine's "did you mean": a Tailwind shade mapped to Kbach's (`bg-blue-500` -> `bg-blue-6`),
 * else a one-letter typo fix. Null when there's none.
 */
export function suggestFromEngine(token: string, themeJson: string = DEFAULT_THEME_JSON): string | null {
  return suggest_class?.(token, themeJson) || null;
}

/** A class's rules to read: not `@property`, which only keeps its variables off its children. */
export function shownRules(result: GenerateCssResult): GenerateCssResult['rules'] {
  return result.rules.filter((r) => !r.rule.startsWith('@property'));
}

/** The resolved CSS declaration(s) for a token, joined for display — e.g. `padding: 16px`. */
export function describeToken(token: string, themeJson: string = DEFAULT_THEME_JSON): string | null {
  const result = resolveToken(token, themeJson);
  if (result.rules.length === 0) return null;
  return shownRules(result)
    .map((r) => {
      // The innermost `{…}`, the declarations only, for the hover card. Under a variant the rule
      // ends with the wrapper's brace, so the last innermost pair is the one.
      const matches = [...r.rule.matchAll(/\{([^{}]*)\}/g)];
      const last = matches[matches.length - 1];
      return last ? last[1]!.trim() : r.rule;
    })
    .join('; ');
}
