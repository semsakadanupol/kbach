import type { ReactNode } from 'react';
import type { ThemeMode } from './darkModeStore';

export interface KbachStylesProps {
  /** The app: in Expo Router, the root `_layout.tsx`'s `<Slot />` or `<Stack />`. */
  children?: ReactNode;
  /** The mode for a visitor with no saved choice, as `<ThemeProvider defaultMode>`. Default 'system'. */
  defaultMode?: ThemeMode;
}

/**
 * For Expo Web's server rendering; on a phone it renders just its children. See KbachStyles.web.tsx.
 */
export function KbachStyles({ children }: KbachStylesProps) {
  return children ?? null;
}
