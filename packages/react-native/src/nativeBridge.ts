import { Dimensions } from 'react-native';
import { getTheme, getThemeJson } from './theme';
import { getGlobalDarkMode } from './darkModeStore';
import { resolveStyleJsWithWarnings } from './jsEngine/resolveStyle';

// A string or number, or one of React Native's two nested shapes: `shadowOffset: {width, height}`
// and `transform: [{translateX: 16}, {rotate: '45deg'}, ...]`.
type StyleValue =
  | string
  | number
  | { width: number; height: number }
  | Array<Record<string, string | number>>;
export interface StyleObject {
  [key: string]: StyleValue;
}

/**
 * Turns a class string into a style object for React Native's `style` prop, with the JS engine in
 * ./jsEngine (a copy of resolve_style.rs). Synchronous. Plain JavaScript, so it runs in Expo Go,
 * in Expo development and release builds, on Android and on iOS, with no native code to install.
 *
 * `dark:` follows `getGlobalDarkMode()` (darkModeStore.ts), read on every call, so
 * `setGlobalThemeMode()` and `toggle()` work; in 'system' mode the store follows Appearance. This
 * function doesn't subscribe to anything; elements re-render through `ReactiveElement` in
 * jsxRuntimeCore.ts.
 *
 * `pressed` turns `active:` on; only Pressable knows it, so the caller passes it. `width` (from
 * `Dimensions.get('window').width`, read on every call) picks the `sm:` to `2xl:` breakpoints.
 *
 * An arbitrary value React Native can't use (a percentage calc, a `var(...)`) is dropped from the
 * style and reported with `console.warn` in development.
 */
// The result depends only on (classString, pressed, colorScheme, width, theme), and jsx() runs on
// every render, so results are cached. The cache is cleared whole when it passes
// RESOLVE_STYLE_CACHE_MAX, which keeps memory bounded without LRU bookkeeping.
const RESOLVE_STYLE_CACHE_MAX = 500;
const resolveStyleCache = new Map<string, StyleObject>();
// getThemeJson() returns the same string until setTheme() changes it, so comparing references is
// enough to know the theme changed.
let cachedForThemeJson: string | null = null;

export function resolveStyle(classString: string, pressed = false): StyleObject {
  const colorScheme = getGlobalDarkMode() ? 'dark' : 'light';
  const width = Dimensions.get('window').width;
  const themeJson = getThemeJson();
  if (themeJson !== cachedForThemeJson) {
    resolveStyleCache.clear();
    cachedForThemeJson = themeJson;
  }

  const cacheKey = `${classString}|${pressed}|${colorScheme}|${width}`;
  const cached = resolveStyleCache.get(cacheKey);
  // Always return a copy: jsxRuntimeCore.ts changes the returned object, and a shared cached object
  // would carry that into other results.
  if (cached !== undefined) return { ...cached };

  const { style, warnings } = resolveStyleJsWithWarnings(classString, getTheme(), colorScheme, pressed, width);
  warnIfDev(classString, warnings);
  if (resolveStyleCache.size >= RESOLVE_STYLE_CACHE_MAX) resolveStyleCache.clear();
  resolveStyleCache.set(cacheKey, style);
  return { ...style };
}

// Each warning text prints once; reactive elements re-resolve often and would repeat it. index.js
// and jsx-runtime.js each have their own set, so a warning can print twice; that's harmless.
// Cleared whole past WARNED_MESSAGES_MAX.
const WARNED_MESSAGES_MAX = 500;
const warnedMessages = new Set<string>();

// The first "..." part of a warning: the class or value it's about.
const QUOTED_TOKEN_RE = /"([^"]*)"/;

/**
 * Marks the one class the warning is about inside the full className, keeping the spacing. Spaces
 * are ignored and the match looks inside each class, because the quoted text can be only the value
 * (`calc(100% - 4px)` from `p-[calc(100%-4px)]`), with spaces the engine added. Returns the string
 * unchanged if nothing matches.
 */
function highlightToken(classString: string, warning: string): string {
  const match = QUOTED_TOKEN_RE.exec(warning);
  if (match === null) return classString;
  const quoted = match[1]!.replace(/\s+/g, '');
  if (quoted === '') return classString;
  const parts = classString.split(/(\s+)/);
  const idx = parts.findIndex((part) => part.replace(/\s+/g, '').includes(quoted));
  if (idx === -1) return classString;
  parts[idx] = `»${parts[idx]}«`;
  return parts.join('');
}

function warnIfDev(classString: string, warnings: string[]): void {
  if (warnings.length === 0) return;
  if (typeof __DEV__ !== 'undefined' && !__DEV__) return;
  for (const warning of warnings) {
    // The className on its own line, one fact per line.
    const message = `${warning}\nFrom className: "${highlightToken(classString, warning)}"`;
    if (warnedMessages.has(message)) continue;
    if (warnedMessages.size >= WARNED_MESSAGES_MAX) warnedMessages.clear();
    warnedMessages.add(message);
    console.warn(message);
  }
}
