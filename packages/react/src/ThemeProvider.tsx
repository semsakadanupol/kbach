// Uses hooks, so a Next.js server component may only import it with 'use client'. Other bundlers
// ignore the line.
'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { seedDefaultMode, type ThemeMode } from './darkModeStore';

export interface ThemeProviderProps {
  children: ReactNode;
  /** Used on the first mount, only when the user hasn't chosen a mode before. */
  defaultMode?: ThemeMode;
}

let mountedProviderCount = 0;
let warnedMultipleProviders = false;

/**
 * Optional: `useTheme()` works without it. It only sets the starting `defaultMode`, once, and
 * renders `children` as they are.
 *
 * The store is global, so a second mounted provider is almost surely a mistake: it warns once in
 * development.
 */
export function ThemeProvider({ children, defaultMode = 'system' }: ThemeProviderProps) {
  useEffect(() => {
    mountedProviderCount++;
    if (mountedProviderCount > 1 && !warnedMultipleProviders && process.env.NODE_ENV !== 'production') {
      warnedMultipleProviders = true;
      // `%c` styles the line in a browser console. This only runs in an effect, so never on a
      // server.
      console.warn(
        '%c[Kbach]%c Multiple <ThemeProvider> instances are mounted at once.\n' +
          'Dark mode is one global store — useTheme() reads it everywhere, not scoped per provider — ' +
          'so their defaultMode seeds will fight over the same state.\n' +
          'Mount exactly one <ThemeProvider>, as high in the tree as convenient.',
        'background:#7c3aed;color:#fff;font-weight:600;padding:1px 6px;border-radius:3px',
        'font-weight:400',
      );
    }
    return () => {
      mountedProviderCount--;
    };
  }, []);

  // Seeds the default once per provider: Strict Mode runs effects twice, and the user may have
  // chosen a mode in between.
  const seeded = useRef(false);
  useEffect(() => {
    if (seeded.current) return;
    seeded.current = true;
    seedDefaultMode(defaultMode);
    // Not reactive to `defaultMode`: it's a starting value, and changing it later mustn't undo the
    // user's choice.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <>{children}</>;
}
