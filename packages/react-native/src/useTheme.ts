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
  const isDark = useSyncExternalStore(subscribeGlobalDarkMode, getGlobalDarkMode);
  const mode = useSyncExternalStore(subscribeGlobalDarkMode, getGlobalThemeMode);
  return useMemo(
    () => ({ mode, isDark, setMode: setGlobalThemeMode, toggle: toggleGlobalDarkMode }),
    [mode, isDark],
  );
}
