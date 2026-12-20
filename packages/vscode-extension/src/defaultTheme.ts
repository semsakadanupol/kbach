import { PALETTE } from './generatedPalette';

/** A plain hex color, or a mode-aware pair — mirrors `@kbach/react`'s own `ColorEntry` (packages/react/src/theme.ts), and the Rust engine's `ColorValue` (core-engine/src/theme.rs) accepts both shapes directly in the theme JSON. */
export type ColorEntry = string | { light: string; dark: string };

export interface ContainerConfig {
  center?: boolean;
  padding?: string;
}

export interface EngineTheme {
  colors: Record<string, ColorEntry>;
  spacing: Record<string, number>;
  screens: Record<string, number>;
  fontFamily: Record<string, string>;
  darkMode: 'attribute' | 'class' | 'media';
  container: ContainerConfig;
  /** Custom `@keyframes` bodies by name, from `extend.keyframes` (see kbachConfigResolve.ts). */
  keyframes?: Record<string, string>;
  /** Named animations for `animate-<name>`, from `extend.animation`. */
  animation?: Record<string, string>;
  /** Named class bundles, from `compose` (kbachConfigResolve.ts). */
  compose?: Record<string, string>;
}

/**
 * The theme for a project without a `kbach.config.js`: the engine's palette and
 * @kbach/react-native's defaults. `spacing` stays empty, since the engine works out each step (n ×
 * 4px) itself. A @kbach/react project gets `WEB_DEFAULT_THEME` instead.
 */
export const DEFAULT_THEME: EngineTheme = {
  colors: PALETTE,
  spacing: {},
  screens: { sm: 640, md: 768, lg: 1024, xl: 1280, '2xl': 1536 },
  fontFamily: {},
  darkMode: 'media',
  container: {},
};

/**
 * @kbach/react's default theme: `DEFAULT_THEME` plus its `surface` color. defaultTheme.test.ts
 * checks the two stay the same.
 */
export const WEB_DEFAULT_THEME: EngineTheme = {
  ...DEFAULT_THEME,
  colors: { ...PALETTE, surface: { light: '#f9fafb', dark: '#111827' } },
};
