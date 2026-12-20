import { Appearance } from 'react-native';
import { getTheme } from './theme';

/**
 * The dark-mode store: one module-level store is the source of truth; ThemeProvider and useTheme
 * are optional wrappers around it. The same design as @kbach/react's darkModeStore.ts, except:
 *
 * 1. No storage of its own. React Native has no built-in localStorage, and this package won't force
 *    a native dependency on everyone. The mode starts at 'system'; use `<ThemeProvider persist>` or
 *    call setGlobalThemeMode() at startup to restore one.
 * 2. Expo Web uses this file too, and its `dark:` CSS needs the page attribute or class, so
 *    `applyToDom` writes it. Native has no `document`, so there it does nothing.
 */
export type ThemeMode = 'light' | 'dark' | 'system';

const listeners = new Set<() => void>();

function systemPrefersDark(): boolean {
  return Appearance.getColorScheme() === 'dark';
}

function resolveIsDark(m: ThemeMode): boolean {
  return m === 'system' ? systemPrefersDark() : m === 'dark';
}

/**
 * Writes dark or light to the page in the form `getTheme().darkMode` asks for. Must match
 * `css.rs::wrap_dark_scheme`'s three strategies. Does nothing on native and for `'media'`. It
 * always clears the other strategies' markers, so changing the strategy leaves nothing old behind.
 */
function applyToDom(dark: boolean): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const strategy = getTheme().darkMode;
  root.classList.toggle('dark', strategy === 'class' && dark);
  root.classList.toggle('light', strategy === 'class' && !dark);
  if (strategy === 'attribute') {
    root.setAttribute('data-theme', dark ? 'dark' : 'light');
  } else {
    root.removeAttribute('data-theme');
  }
}

let mode: ThemeMode = 'system';
let isDark = resolveIsDark(mode);
applyToDom(isDark);
// True once setGlobalThemeMode has been called, even with 'system', so seedDefaultMode can't
// override a real choice.
let hasExplicitChoice = false;

// Follow the OS setting live while the mode is 'system'.
const subscription = Appearance.addChangeListener(({ colorScheme }) => {
  if (mode !== 'system') return;
  isDark = colorScheme === 'dark';
  applyToDom(isDark);
  notify();
});

function notify(): void {
  for (const listener of listeners) listener();
}

/**
 * Writes the current `isDark` to the page again, under the strategy active now. Doesn't change the
 * mode, so no `notify()`. Needed because this module first runs before the app's
 * `applyKbachConfig({ darkMode: 'attribute' })`; without it, `dark:` classes wouldn't apply on
 * first load. Does nothing on native.
 */
export function resyncDomWithActiveTheme(): void {
  applyToDom(isDark);
}

export function getGlobalDarkMode(): boolean {
  return isDark;
}

export function getGlobalThemeMode(): ThemeMode {
  return mode;
}

/** Explicit user choice — takes priority over any later `<ThemeProvider defaultMode>` seed (see `seedDefaultMode` below). Not persisted; see this module's own doc comment. */
export function setGlobalThemeMode(nextMode: ThemeMode): void {
  mode = nextMode;
  isDark = resolveIsDark(nextMode);
  hasExplicitChoice = true;
  applyToDom(isDark);
  notify();
}

export function toggleGlobalDarkMode(): void {
  setGlobalThemeMode(isDark ? 'light' : 'dark');
}

export function subscribeGlobalDarkMode(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Sets `fallback` as the starting mode, only if no mode was chosen yet. Called once by
 * `<ThemeProvider defaultMode>`.
 */
export function seedDefaultMode(fallback: ThemeMode): void {
  if (hasExplicitChoice || mode === fallback) return;
  mode = fallback;
  isDark = resolveIsDark(fallback);
  applyToDom(isDark);
  notify();
}

/** Exported for tests only — resets every module-level field back to its as-if-just-imported state. */
export function _resetForTests(): void {
  mode = 'system';
  isDark = resolveIsDark(mode);
  hasExplicitChoice = false;
  listeners.clear();
}

/** Exported for tests only — removes the Appearance change subscription so a test's mock doesn't leak into the next one. */
export function _unsubscribeForTests(): void {
  subscription.remove();
}
