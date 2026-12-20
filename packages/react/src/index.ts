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

// Dark mode: `useTheme()` works with or without `<ThemeProvider>`. The store's functions are
// exported too, for code outside React.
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
