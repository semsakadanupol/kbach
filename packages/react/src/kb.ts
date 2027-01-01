import { generateCss } from './wasmLoader';
import { getTheme, getThemeJson } from './theme';
import { ensureColorVariablesInjected, withColorVariables } from './colorVariables';
import { ensureResetInjected, injectRule, resetLiveSheet } from './liveSheet';
import { forgetStaticSheet, staticClasses } from './staticSheet';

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
// staticSheet.ts).
let runtimeCSSDisabled = false;

export function disableRuntimeCSS(): void {
  runtimeCSSDisabled = true;
}

export function isRuntimeCSSDisabled(): boolean {
  return runtimeCSSDisabled;
}

// kb() runs on every render, so a class string resolves once and is cached. Cleared when it grows
// past KB_CACHE_MAX, which keeps memory bounded.
const KB_CACHE_MAX = 500;
const kbCache = new Map<string, GenerateCssResult>();

// getThemeJson() returns the same string until the theme changes, so comparing it is enough.
let cachedForThemeJson: string | null = null;
// The theme the engine gets: light/dark colors as their CSS variables, as kbach.css has them. So
// `kb('bg-surface')` styles `.bg-surface` itself and returns it unchanged.
let engineThemeJson = '';
let hasLightDarkColors = false;

/** After a theme change: drops the cache, and works out the new theme for the engine. */
function followTheme(): void {
  const themeJson = getThemeJson();
  if (themeJson === cachedForThemeJson) return;
  cachedForThemeJson = themeJson;
  kbCache.clear();

  const theme = getTheme();
  const withVariables = withColorVariables(theme);
  hasLightDarkColors = withVariables !== theme;
  engineThemeJson = hasLightDarkColors ? JSON.stringify(withVariables) : themeJson;
}

function resolveWithEngine(classString: string): GenerateCssResult {
  const cached = kbCache.get(classString);
  if (cached !== undefined) return cached;

  const result = JSON.parse(generateCss(classString, engineThemeJson)) as GenerateCssResult;
  if (kbCache.size >= KB_CACHE_MAX) kbCache.clear();
  kbCache.set(classString, result);
  return result;
}

/** The classes kbach.css already has, and the ones left for the engine. */
function splitByStaticCss(classString: string): { ready: string; toResolve: string } {
  const inStaticCss = staticClasses();
  if (inStaticCss.size === 0) return { ready: '', toResolve: classString };

  const all = classString.split(/\s+/).filter(Boolean);
  return {
    ready: all.filter((cls) => inStaticCss.has(cls)).join(' '),
    toResolve: all.filter((cls) => !inStaticCss.has(cls)).join(' '),
  };
}

/**
 * Resolves a class string with the engine, adds its rules to one `<style data-kbach>` in cascade
 * order, and returns the className to use (the input, unless a light/dark color that isn't hex was
 * expanded). Classes kbach.css defines are left to it.
 *
 * Call it after `await initKbach()` (wasmLoader.ts).
 */
export function kb(classString: string): string {
  followTheme();
  if (runtimeCSSDisabled) return resolveWithEngine(classString).className;

  const { ready, toResolve } = splitByStaticCss(classString);
  const { className, rules } = resolveWithEngine(toResolve);

  ensureResetInjected();
  if (hasLightDarkColors) ensureColorVariablesInjected(getTheme());
  for (const { rule, order } of rules) injectRule(rule, order);

  return ready ? `${ready} ${className}`.trim() : className;
}

/** For tests: back to a fresh page, with nothing cached or injected. */
export function _resetForTests(): void {
  runtimeCSSDisabled = false;
  kbCache.clear();
  cachedForThemeJson = null;
  resetLiveSheet();
  forgetStaticSheet();
}
