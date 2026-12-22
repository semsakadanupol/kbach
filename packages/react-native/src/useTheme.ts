import { useMemo, useSyncExternalStore } from 'react';
import {
  getGlobalDarkMode,
  getGlobalThemeMode,
  setGlobalThemeMode,
  subscribeGlobalDarkMode,
  toggleGlobalDarkMode,
  type ThemeMode,
} from './darkModeStore';

export interface ThemeState {
  mode: ThemeMode;
  isDark: boolean;
  setMode: (mode: ThemeMode) => void;
  toggle: () => void;
}

/**
 * The hook for reading and changing dark mode. It reads the global store in darkModeStore.ts, so it
 * works in any component, with or without `<ThemeProvider>`.
 */
export function useTheme(): ThemeState {
  // The third argument is for server rendering (Expo Web's "server" and "static" output), where
  // React throws without it. The server can't know the visitor's setting, so it renders light and
  // 'system', as @kbach/react does; the browser switches to the real value after hydration.
  const isDark = useSyncExternalStore(subscribeGlobalDarkMode, getGlobalDarkMode, () => false);
  const mode = useSyncExternalStore<ThemeMode>(subscribeGlobalDarkMode, getGlobalThemeMode, () => 'system');
  return useMemo(
    () => ({ mode, isDark, setMode: setGlobalThemeMode, toggle: toggleGlobalDarkMode }),
    [mode, isDark],
  );
}
