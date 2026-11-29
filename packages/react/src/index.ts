export { initKbach, isKbachReady } from './wasmLoader';
export { kb, disableRuntimeCSS, isRuntimeCSSDisabled } from './kb';
export { setTheme, getTheme, defaultTheme } from './theme';
export type { ThemeConfig, ColorEntry, ContainerConfig, DarkModeStrategy } from './theme';
export { KbachReset } from './KbachReset';
export { KbachThemeScript } from './KbachThemeScript';
export { themeScript } from './themeScript';
export type { ThemeScriptOptions } from './themeScript';

export { resolveKbachConfig, applyKbachConfig } from './config';
export type { KbachConfig, KeyframesSteps } from './config';

// Dark mode: `useTheme()` is the one hook — works anywhere, with or
// without a `<ThemeProvider>` mounted, since it reads darkModeStore.ts's
// global store directly. The raw store functions below remain exported
// for non-React usage (event handlers, plain scripts) — anything that
// isn't a React component and can't call a hook.
export { useTheme } from './useTheme';
export type { ThemeState } from './useTheme';
export { ThemeProvider } from './ThemeProvider';
export type { ThemeProviderProps } from './ThemeProvider';
export {
  getGlobalDarkMode,
  getGlobalThemeMode,
  setGlobalThemeMode,
  toggleGlobalDarkMode,
  subscribeGlobalDarkMode,
} from './darkModeStore';
export type { ThemeMode } from './darkModeStore';

export { useColors } from './useColors';
export type { ColorsAPI, ColorScale } from './useColors';

export { clsx } from './clsx';
export type { ClassValue, ClassDictionary, ClassArray } from './clsx';
