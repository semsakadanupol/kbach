// See ThemeProvider.tsx's own doc comment on this directive — same reason,
// this file calls hooks too.
'use client';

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
 * Reads and sets dark mode, from the global store (darkModeStore.ts), so it works in any component,
 * with or without `<ThemeProvider>`.
 */
export function useTheme(): ThemeState {
  const isDark = useSyncExternalStore(subscribeGlobalDarkMode, getGlobalDarkMode, () => false);
  const mode = useSyncExternalStore<ThemeMode>(subscribeGlobalDarkMode, getGlobalThemeMode, () => 'system');
  return useMemo(
    () => ({ mode, isDark, setMode: setGlobalThemeMode, toggle: toggleGlobalDarkMode }),
    [mode, isDark],
  );
}
