import { getTheme, detectDarkModeStrategyFromDom } from './theme';

/**
 * The dark mode store: one module-level state that works on its own. `<ThemeProvider>` and
 * `useTheme()` are optional React wrappers, and a plain script can call `toggleGlobalDarkMode()`.
 */
export type ThemeMode = 'light' | 'dark' | 'system';

const STORAGE_KEY = 'kbach-theme';
const listeners = new Set<() => void>();

function systemPrefersDark(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

// `window.localStorage`, not the bare global: Node 22+ has a `localStorage` of its own that hides
// jsdom's in tests.
function storage(): Storage | null {
  if (typeof window === 'undefined') return null;
  // In a frame sandboxed without allow-same-origin, reading localStorage throws.
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function readPersistedMode(): ThemeMode | null {
  const ls = storage();
  if (!ls) return null;
  try {
    const raw = ls.getItem(STORAGE_KEY);
    return raw === 'light' || raw === 'dark' || raw === 'system' ? raw : null;
  } catch {
    return null; // Private-browsing / storage-disabled — localStorage access can throw, not just return null.
  }
}

function resolveIsDark(m: ThemeMode): boolean {
  return m === 'system' ? systemPrefersDark() : m === 'dark';
}

/**
 * Writes the mode to the DOM the way the theme's strategy says, which must match the selectors
 * `css.rs::wrap_dark_scheme` writes. 'media' writes nothing: the CSS follows the system itself.
 *
 * It clears the other strategies' markers too, since the strategy can change while the page runs.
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

// The starting state, worked out once as the module loads, before the app renders, so nothing
// renders with a placeholder first. On a server it reads nothing and writes nothing. The strategy
// kbach.css was built with is read first (`detectDarkModeStrategyFromDom`).
detectDarkModeStrategyFromDom();

const persistedMode = readPersistedMode();
const hadPersistedMode = persistedMode !== null;
let mode: ThemeMode = persistedMode ?? 'system';
let isDark = resolveIsDark(mode);
applyToDom(isDark);

// Follows the system's setting live while the mode is 'system'.
if (typeof window !== 'undefined' && window.matchMedia) {
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  // The event carries the new value; asking matchMedia again would be redundant.
  const onSystemChange = (event: MediaQueryListEvent) => {
    if (mode !== 'system') return;
    isDark = event.matches;
    applyToDom(isDark);
    notify();
  };
  // `addEventListener` is the modern API; `addListener` is the
  // deprecated-but-still-required fallback for older Safari.
  if (mq.addEventListener) mq.addEventListener('change', onSystemChange);
  else mq.addListener(onSystemChange);
}

function notify(): void {
  for (const listener of listeners) listener();
}

/**
 * Writes the current mode to the DOM again, under the strategy the theme has now, without notifying
 * anyone. For `applyKbachConfig()`: the store wrote the mode as it loaded, under the default
 * strategy ('media', which writes nothing), before the app's config switched it to 'attribute' or
 * 'class'. Without this, `dark:` classes would wait for the next change of mode.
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

/** Explicit user choice — persisted, and takes priority over any later `<ThemeProvider defaultMode>` seed (see `seedDefaultMode` below). */
export function setGlobalThemeMode(nextMode: ThemeMode): void {
  mode = nextMode;
  isDark = resolveIsDark(nextMode);
  applyToDom(isDark);
  const ls = storage();
  if (ls) {
    try {
      ls.setItem(STORAGE_KEY, nextMode);
    } catch {
      // Private-browsing / storage-disabled / quota exceeded — the toggle
      // still works for this session, it just won't survive a reload.
    }
  }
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
 * Sets the starting mode, only if the user hasn't chosen one. Not saved: it's the app's default,
 * not the user's choice, so changing it later still takes effect.
 */
export function seedDefaultMode(fallback: ThemeMode): void {
  if (hadPersistedMode || mode === fallback) return;
  mode = fallback;
  isDark = resolveIsDark(fallback);
  applyToDom(isDark);
  notify();
}

/** Exported for tests only — resets every module-level field back to its as-if-just-imported state. */
export function _resetForTests(): void {
  mode = 'system';
  isDark = resolveIsDark(mode);
  listeners.clear();
}
