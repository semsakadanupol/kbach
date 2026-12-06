import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import type { KbachConfig } from './kbachConfigResolve';

/**
 * A plain HTML page (`@kbach/browser`, the CDN script) takes its config from
 * `window.kbachConfig`, set before the script loads, either inline:
 *
 *   <script>window.kbachConfig = { extend: { colors: { brand: '#ff6b35' } } };</script>
 *
 * or in a file of its own that the page loads first:
 *
 *   <script src="kbach.config.js"></script>   // window.kbachConfig = { … };
 *
 * Neither is a module, so `require()` can't read them (`window is not defined`). Both are run here
 * in a sandbox with a `window` (2026-12-06, with the extension's HTML support).
 */

/** Runs a script that sets `window.kbachConfig` (or `module.exports`) and returns that config; throws when it sets neither. */
export function evalWindowConfig(code: string, filename: string): KbachConfig {
  const module = { exports: {} as unknown };
  const sandbox: Record<string, unknown> = { module, exports: module.exports, console: { log() {}, warn() {}, error() {}, info() {} } };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;
  let failure: unknown;
  try {
    runInNewContext(code, sandbox, { filename, timeout: 1000 });
  } catch (err) {
    // the page's own script may go on to touch `document` after setting the config: what it set still counts
    failure = err;
  }
  const config = sandbox.kbachConfig ?? (isNonEmptyObject(module.exports) ? module.exports : undefined);
  if (config && typeof config === 'object') return config as KbachConfig;
  if (failure) throw failure;
  throw new Error('it doesn’t set window.kbachConfig');
}

function isNonEmptyObject(value: unknown): boolean {
  return !!value && typeof value === 'object' && Object.keys(value).length > 0;
}

/** Whether a `.js` file is written as a browser script that sets `window.kbachConfig` (not a module). */
export function setsWindowConfig(code: string): boolean {
  return /\bwindow\.kbachConfig\s*=/.test(code) && !/\bmodule\.exports\b|^\s*export\s/m.test(code);
}

/** The text of the page's first inline `<script>` (no `src`) that sets `window.kbachConfig`, or null. Comments aside. */
export function inlineConfigScript(html: string): string | null {
  const page = html.replace(/<!--[\s\S]*?-->/g, '');
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(page)) !== null) {
    if (/\bsrc\s*=/i.test(m[1]!)) continue;
    if (/\bwindow\.kbachConfig\s*=/.test(m[2]!)) return m[2]!;
  }
  return null;
}

/** The `src` of each `<script>` that loads a local `kbach.config.js` (`.cjs`/`.mjs` too); addresses on another site are left out. */
export function configScriptSources(html: string): string[] {
  const page = html.replace(/<!--[\s\S]*?-->/g, '');
  const out: string[] = [];
  const re = /<script\b[^>]*?\bsrc\s*=\s*(["'])([^"']+)\1[^>]*>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(page)) !== null) {
    const src = m[2]!.trim();
    if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(src)) continue; // https:, data:, //cdn…
    const path = src.split(/[?#]/)[0]!;
    if (/(?:^|\/)kbach\.config\.[cm]?js$/.test(path)) out.push(path);
  }
  return out;
}

/** Which config an HTML page uses, as the browser would find it: its inline one, else the file its `<script src>` loads. */
export type HtmlConfigSource = { kind: 'inline'; code: string } | { kind: 'file'; path: string; mtimeMs: number } | null;

export function htmlConfigSource(html: string, documentPath: string): HtmlConfigSource {
  const inline = inlineConfigScript(html);
  if (inline !== null) return { kind: 'inline', code: inline };
  for (const src of configScriptSources(html)) {
    // "/kbach.config.js" is the site's root, which a file on disk doesn't know: tried next to the page
    const path = resolve(dirname(documentPath), src.replace(/^\/+/, ''));
    try {
      return { kind: 'file', path, mtimeMs: statSync(path).mtimeMs };
    } catch {
      // not there: the next one, or none
    }
  }
  return null;
}

/** The config a source sets (throws as `evalWindowConfig` does). */
export function loadHtmlConfig(source: Exclude<HtmlConfigSource, null>, documentPath: string): KbachConfig {
  return source.kind === 'inline' ? evalWindowConfig(source.code, documentPath) : evalWindowConfig(readFileSync(source.path, 'utf-8'), source.path);
}

/**
 * Whether an HTML page is styled by Kbach, from the page itself: it loads `@kbach/browser` (or a
 * copy named kbach.js), sets `window.kbachConfig`, or loads a kbach.config.js. The extension
 * starts for every .html file, and a page on other CSS (Bootstrap, its own stylesheet) would
 * otherwise get every class flagged as unknown. `projectUsesKbach` (extension.ts) covers a page
 * whose project has Kbach some other way (a kbach.config.*, an @kbach/* dependency).
 */
export function pageLoadsKbach(html: string): boolean {
  const page = html.replace(/<!--[\s\S]*?-->/g, '');
  if (/<script\b[^>]*\bsrc\s*=\s*["'][^"']*(?:@kbach\/browser|\/kbach(?:\.min)?\.js)/i.test(page)) return true;
  return inlineConfigScript(page) !== null || configScriptSources(page).length > 0;
}

/** Whether a project root has Kbach: a kbach.config.* of its own, or an @kbach/* package in its package.json. */
export function projectHasKbach(root: string): boolean {
  if (['kbach.config.js', 'kbach.config.cjs', 'kbach.config.mjs'].some((f) => existsSync(join(root, f)))) return true;
  try {
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf-8')) as Record<string, Record<string, string> | undefined>;
    return ['dependencies', 'devDependencies', 'peerDependencies'].some((k) => Object.keys(pkg[k] ?? {}).some((d) => d.startsWith('@kbach/')));
  } catch {
    return false;
  }
}
