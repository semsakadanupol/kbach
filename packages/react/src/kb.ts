import { generateCss } from './wasmLoader';
import { getTheme, getThemeJson } from './theme';
import { ensureColorVariablesInjected, withColorVariables } from './colorVariables';
import { BASE_RESET, RESET_STYLE_ID } from './reset';

interface RuleEntry {
  rule: string;
  order: number;
}

interface GenerateCssResult {
  /**
   * The className to use, which may differ from the input: a light/dark color that isn't hex is
   * expanded (`bg-surface` -> `bg-[#f9fafb] dark:bg-[#111827]`), and the rules match that text.
   */
  className: string;
  rules: RuleEntry[];
}

// With a static kbach.css that has every rule, call `disableRuntimeCSS()` once to skip injecting.
// `kb()` still returns the className. Without it, kb() still skips classes kbach.css defines (see
// `staticClasses`).
let runtimeCSSDisabled = false;

export function disableRuntimeCSS(): void {
  runtimeCSSDisabled = true;
}

export function isRuntimeCSSDisabled(): boolean {
  return runtimeCSSDisabled;
}

let styleEl: HTMLStyleElement | null = null;

// The live sheet's rules, kept sorted by `order` (stable), so which rule wins a tie depends on the
// utility, not on which kb() call came first.
const sheetKeys: string[] = [];
const ruleOrderByKey = new Map<string, number>();

function getStyleEl(): HTMLStyleElement {
  if (styleEl) return styleEl;
  styleEl = document.createElement('style');
  styleEl.setAttribute('data-kbach', '');
  document.head.appendChild(styleEl);
  return styleEl;
}

/** First position in `sheetKeys` whose order is strictly greater than `order` — valid because `sheetKeys` is always kept sorted by order. */
function findInsertionIndex(order: number): number {
  let lo = 0;
  let hi = sheetKeys.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (ruleOrderByKey.get(sheetKeys[mid]!)! > order) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

function injectRule(rule: string, order: number): void {
  if (ruleOrderByKey.has(rule)) return; // already live — no-op

  const sheet = getStyleEl().sheet;
  if (!sheet) return;

  const idx = findInsertionIndex(order);
  try {
    sheet.insertRule(rule, idx);
  } catch {
    // Invalid/unsupported rule text — skip rather than crash rendering, and
    // don't mark it as tracked so a later, valid re-attempt isn't blocked.
    return;
  }
  sheetKeys.splice(idx, 0, rule);
  ruleOrderByKey.set(rule, order);
}

// The reset goes in its own `<style>`, before every rule, once. Skipped when `<KbachReset/>` or
// kbach.css already put it on the page.
let resetChecked = false;

function ensureResetInjected(): void {
  if (resetChecked) return;
  resetChecked = true;
  if (document.getElementById(RESET_STYLE_ID)) return;

  const el = document.createElement('style');
  el.id = RESET_STYLE_ID;
  el.textContent = BASE_RESET;
  document.head.insertBefore(el, document.head.firstChild);
}

// kb() runs on every render, so a class string resolves once and is cached. Cleared when it grows
// past KB_CACHE_MAX, which keeps memory bounded.
const KB_CACHE_MAX = 500;
const kbCache = new Map<string, GenerateCssResult>();
// getThemeJson() returns the same string until the theme changes, so comparing references is
// enough.
let cachedForThemeJson: string | null = null;
// The theme the engine gets: light/dark colors as their CSS variables, as kbach.css has them. So
// `kb('bg-surface')` styles `.bg-surface` itself and returns it unchanged.
let engineThemeJson = '';
let hasModeAware = false;

function refreshEngineTheme(): void {
  const theme = getTheme();
  const withVars = withColorVariables(theme);
  hasModeAware = withVars !== theme;
  engineThemeJson = hasModeAware ? JSON.stringify(withVars) : getThemeJson();
}

// The classes the page's kbach.css already defines, which kb() leaves to it: in both sheets, the
// later runtime sheet would win every tie (a runtime `.grid` beat a static `lg:hidden`). kbach.css
// is found by the `--kb-dark-mode` it writes on :root, and read again when it's replaced or grows.
let staticOwner: Node | null = null;
let staticSheet: CSSStyleSheet | null = null;
let staticRuleCount = -1;
let staticTokens = new Set<string>();

function unescapeCssIdent(s: string): string {
  return s.replace(/\\([0-9a-fA-F]{1,6})\s?/g, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16))).replace(/\\(.)/g, '$1');
}

function isStaticKbachSheet(sheet: CSSStyleSheet): boolean {
  try {
    return Array.from(sheet.cssRules).some((r) => r instanceof CSSStyleRule && r.selectorText === ':root' && r.cssText.includes('--kb-dark-mode'));
  } catch {
    return false; // a cross-origin stylesheet can't be read
  }
}

function collectClasses(rules: CSSRuleList, into: Set<string>): void {
  for (const r of Array.from(rules)) {
    if (r instanceof CSSStyleRule) {
      for (const m of r.selectorText.matchAll(/\.((?:\\[0-9a-fA-F]{1,6}\s?|\\.|[\w-])+)/g)) into.add(unescapeCssIdent(m[1]!));
    } else if ('cssRules' in r) {
      collectClasses((r as CSSGroupingRule).cssRules, into);
    }
  }
}

function staticClasses(): Set<string> {
  if (typeof document === 'undefined') return staticTokens;
  let sheet = staticOwner && (staticOwner as HTMLStyleElement).sheet;
  if (!sheet || !isStaticKbachSheet(sheet)) {
    sheet = Array.from(document.styleSheets).find((s) => s !== styleEl?.sheet && isStaticKbachSheet(s)) ?? null;
    staticOwner = sheet?.ownerNode ?? null;
  }
  if (!sheet) {
    staticSheet = null;
    staticTokens = new Set();
    return staticTokens;
  }
  if (sheet !== staticSheet || sheet.cssRules.length !== staticRuleCount) {
    staticSheet = sheet;
    staticRuleCount = sheet.cssRules.length;
    staticTokens = new Set();
    collectClasses(sheet.cssRules, staticTokens);
  }
  return staticTokens;
}

/**
 * Resolves a class string with the engine, adds its rules to one `<style data-kbach>` in cascade
 * order, and returns the className to use (the input, unless a light/dark color that isn't hex was
 * expanded). Classes kbach.css defines are left to it.
 *
 * Call it after `await initKbach()` (wasmLoader.ts).
 */
export function kb(classString: string): string {
  const themeJson = getThemeJson();
  if (themeJson !== cachedForThemeJson) {
    kbCache.clear();
    cachedForThemeJson = themeJson;
    refreshEngineTheme();
  }

  const statics = runtimeCSSDisabled ? null : staticClasses();
  let toResolve = classString;
  let alreadyStatic = '';
  if (statics && statics.size > 0) {
    const tokens = classString.split(/\s+/).filter(Boolean);
    toResolve = tokens.filter((t) => !statics.has(t)).join(' ');
    alreadyStatic = tokens.filter((t) => statics.has(t)).join(' ');
  }

  let result = kbCache.get(toResolve);
  if (result === undefined) {
    const json = generateCss(toResolve, engineThemeJson);
    result = JSON.parse(json) as GenerateCssResult;
    if (kbCache.size >= KB_CACHE_MAX) kbCache.clear();
    kbCache.set(toResolve, result);
  }

  const { className, rules } = result;
  if (!runtimeCSSDisabled) {
    ensureResetInjected();
    if (hasModeAware) ensureColorVariablesInjected(getTheme());
    for (const { rule, order } of rules) {
      injectRule(rule, order);
    }
  }
  return alreadyStatic ? (alreadyStatic + ' ' + className).trim() : className;
}

/** Exported for tests only — resets injected-rule tracking, the <style> tag, the reset tag, the disableRuntimeCSS() flag, and the resolved-className cache. */
export function _resetForTests(): void {
  sheetKeys.length = 0;
  ruleOrderByKey.clear();
  styleEl?.remove();
  styleEl = null;
  runtimeCSSDisabled = false;
  resetChecked = false;
  document.getElementById(RESET_STYLE_ID)?.remove();
  kbCache.clear();
  cachedForThemeJson = null;
  staticOwner = null;
  staticSheet = null;
  staticRuleCount = -1;
  staticTokens = new Set();
}
