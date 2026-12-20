// The core of Kbach's static CSS, shared by the Vite and PostCSS plugins: scan the sources for
// class strings, resolve them with the engine (Node build), and write kbach.css.
import { readFileSync } from 'fs';
import { join } from 'path';
import { generateCssForToken, suggestClassForToken, type RuleEntry } from '../vite-plugin/wasmNode';
import { extractClassCandidates, scanUsedTags, scanDir } from '../vite-plugin/scan';
import { formatKbachCSS } from '../vite-plugin/format';
import { scanProjectCssSelectors, warnIfUnknownClass } from '../vite-plugin/unknownClassWarnings';
import type { ThemeConfig } from '../theme';
import { withColorVariables } from '../colorVariables';

export interface KbachStaticCssEngineOptions {
  root: string;
  theme: ThemeConfig;
  /** Directories to scan for class strings, relative to `root`. */
  includeDirs: string[];
  /** Always-included class names — see KbachPluginOptions.safelist's own doc comment (vite-plugin/index.ts). */
  safelist: string[];
}

export interface KbachStaticCssEngine {
  /** Re-scans `filePath`'s tokens/tags, replacing whatever it previously contributed. */
  processFile(filePath: string, code: string): void;
  /** Drops everything `filePath` previously contributed (a delete/unlink). */
  removeFile(filePath: string): void;
  /** Walks every configured include dir once, calling `processFile` for each matched source file. */
  initialScan(): void;
  /** Resolves and registers every safelisted class name, once. */
  processSafelist(): void;
  /** Assembles the current kbach.css body from every file's (still-active) tokens. */
  generateCSS(): string;
  /** Populates the project-stylesheet index `processFile`'s unknown-class check reads — call once, before the first `processFile`/`initialScan`. */
  scanProjectCssSelectorsOnce(): void;
}

// Forward slashes, and lower case on Windows, so a file seen by `path.join` and by a bundler's
// watcher is one entry, and its old classes are removed when it changes.
function normPath(p: string): string {
  const fwd = p.replace(/\\/g, '/');
  return process.platform === 'win32' ? fwd.toLowerCase() : fwd;
}

// The safelist sits under a key no file path can have, so it counts like a file that's never
// removed.
const SAFELIST_KEY = '\0kbach-safelist';

export function createKbachStaticCssEngine(options: KbachStaticCssEngineOptions): KbachStaticCssEngine {
  const { root, theme, includeDirs, safelist } = options;
  // Classes in source stay as written, so light/dark colors resolve to their variable
  // (withColorVariables); formatKbachCSS defines the variables.
  const themeJson = JSON.stringify(withColorVariables(theme));

  // fileTokens: file path (or SAFELIST_KEY) -> tokens that entry contributes.
  // tokenRules: token -> resolved rules (cached, never regenerated unless new).
  const fileTokens = new Map<string, Set<string>>();
  const tokenRules = new Map<string, RuleEntry[]>();

  // fileTags: file path -> HTML tags that file's JSX renders — drives the
  // base reset's tag-based pruning (see reset.ts's buildResetCSS).
  const fileTags = new Map<string, Set<string>>();

  let projectCssClasses = new Set<string>();
  const warnedTokens = new Set<string>();

  function resolveToken(tok: string): RuleEntry[] {
    if (!tokenRules.has(tok)) {
      tokenRules.set(tok, generateCssForToken(tok, themeJson).rules);
    }
    return tokenRules.get(tok)!;
  }

  function processFile(filePath: string, code: string): void {
    const tokens = new Set<string>();
    const { tokens: candidates, checked } = extractClassCandidates(code);
    for (const tok of candidates) {
      tokens.add(tok);
      const rules = resolveToken(tok);
      // only a class written where a class is certain (className=, clsx(…)): see extractClassCandidates
      if (process.env.NODE_ENV !== 'production' && checked.has(tok)) {
        warnIfUnknownClass(tok, filePath, code, rules.length > 0, projectCssClasses, warnedTokens, (t) => suggestClassForToken(t, themeJson));
      }
    }
    fileTokens.set(normPath(filePath), tokens);
    fileTags.set(normPath(filePath), scanUsedTags(code));
  }

  function removeFile(filePath: string): void {
    fileTokens.delete(normPath(filePath));
    fileTags.delete(normPath(filePath));
  }

  function processSafelist(): void {
    if (safelist.length === 0) return;
    const tokens = new Set(safelist);
    for (const tok of tokens) resolveToken(tok);
    fileTokens.set(SAFELIST_KEY, tokens);
  }

  function activeTokens(): Set<string> {
    const active = new Set<string>();
    for (const tokens of fileTokens.values()) for (const t of tokens) active.add(t);
    return active;
  }

  function activeTags(): Set<string> {
    const active = new Set<string>();
    for (const tags of fileTags.values()) for (const t of tags) active.add(t);
    return active;
  }

  function generateCSS(): string {
    const active = activeTokens();
    const view = new Map<string, RuleEntry[]>();
    for (const tok of active) {
      const rules = tokenRules.get(tok);
      if (rules) view.set(tok, rules);
    }
    // Drops classes no file uses any more, so a long dev session doesn't keep them.
    for (const tok of tokenRules.keys()) {
      if (!active.has(tok)) tokenRules.delete(tok);
    }
    return formatKbachCSS(view, theme, activeTags());
  }

  function initialScan(): void {
    for (const dir of includeDirs) {
      scanDir(join(root, dir), processFile);
    }
  }

  function scanProjectCssSelectorsOnce(): void {
    projectCssClasses = scanProjectCssSelectors(root, includeDirs);
  }

  return { processFile, removeFile, initialScan, processSafelist, generateCSS, scanProjectCssSelectorsOnce };
}

/** Re-exported so callers (postcss-plugin, vite-plugin) don't need their own `fs` import just to read a file before handing it to `processFile`. */
export function readSourceFile(path: string): string {
  return readFileSync(path, 'utf-8');
}
