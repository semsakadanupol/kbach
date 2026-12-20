import { useEffect, useRef, type ReactNode } from 'react';
import { getGlobalThemeMode, seedDefaultMode, subscribeGlobalDarkMode, type ThemeMode } from './darkModeStore';

/**
 * The shape of `@react-native-async-storage/async-storage`'s default export, so it can be passed
 * straight to `persist`. Any async key-value store with these two methods works.
 *
 * The app passes the storage in. This package can't import AsyncStorage "if installed": Metro
 * resolves every import at bundle time, so a missing package breaks the bundle.
 */
export interface ThemeStorageAdapter {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

const PERSIST_STORAGE_KEY = 'kbach-theme'; // same key @kbach/react's web version uses, for parity — no actual collision risk, each platform has its own storage

function isThemeMode(value: string | null): value is ThemeMode {
  return value === 'light' || value === 'dark' || value === 'system';
}

export interface ThemeProviderProps {
  children: ReactNode;
  /**
   * Used once on first mount, only if no mode was chosen yet. A saved mode from `persist` wins over
   * it.
   */
  defaultMode?: ThemeMode;
  /**
   * Keeps the mode across app launches. Off by default. Pass a storage adapter to turn it on:
   * ```tsx
   * import AsyncStorage from '@react-native-async-storage/async-storage';
   * <ThemeProvider persist={AsyncStorage}>...
   * ```
   * The saved mode is read once on mount. Every later change is saved while this provider is
   * mounted.
   */
  persist?: ThemeStorageAdapter | false;
}

let mountedProviderCount = 0;
let warnedMultipleProviders = false;

/**
 * Optional: `useTheme()` reads the global store and works without it. This only sets the starting
 * mode, and optionally saves it. It renders `children` as they are, with no Context.
 *
 * The store is global, so a second provider is almost always a mistake; it warns once in
 * development.
 */
export function ThemeProvider({ children, defaultMode = 'system', persist = false }: ThemeProviderProps) {
  useEffect(() => {
    mountedProviderCount++;
    if (mountedProviderCount > 1 && !warnedMultipleProviders) {
      warnedMultipleProviders = true;
      // Plain text: the on-device LogBox shows raw text only.
      console.warn(
        '[Kbach] Multiple <ThemeProvider> instances are mounted at once.\n' +
          'Dark mode is one global store — useTheme() reads it everywhere, not scoped per provider — so their defaultMode/persist seeds will fight over the same state.\n' +
          'Mount exactly one <ThemeProvider>, as high in the tree as convenient.',
      );
    }
    return () => {
      mountedProviderCount--;
    };
  }, []);

  // Seed only once per provider, so React Strict Mode's second mount can't undo a toggle. A saved
  // mode wins over `defaultMode`. `seedDefaultMode` never overrides a choice that was made first,
  // so a toggle before the async read finishes is kept.
  const seeded = useRef(false);
  useEffect(() => {
    if (seeded.current) return;
    seeded.current = true;
    if (!persist) {
      seedDefaultMode(defaultMode);
      return;
    }
    let cancelled = false;
    persist
      .getItem(PERSIST_STORAGE_KEY)
      .then((stored) => {
        if (cancelled) return;
        if (isThemeMode(stored)) seedDefaultMode(stored);
        else seedDefaultMode(defaultMode);
      })
      .catch(() => {
        if (!cancelled) seedDefaultMode(defaultMode);
      });
    return () => {
      cancelled = true;
    };
    // Not reactive on purpose: a later prop change must not override what the user picked.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Save every later mode change while mounted. The seed above also triggers one write of the value
  // just read; that's harmless.
  useEffect(() => {
    if (!persist) return;
    return subscribeGlobalDarkMode(() => {
      persist.setItem(PERSIST_STORAGE_KEY, getGlobalThemeMode()).catch(() => {
        // Saving failed. The mode still works for this session.
      });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [persist]);

  return <>{children}</>;
}
