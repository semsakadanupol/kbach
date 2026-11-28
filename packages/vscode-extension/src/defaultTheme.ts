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
 * The theme this extension resolves classes against when a workspace has
 * no `kbach.config.js` of its own — Rust's own default palette (`PALETTE`,
 * generated from `theme.rs`'s `DEFAULT_COLORS`, see generatedPalette.ts's
 * own comment) plus the same spacing/screens/darkMode/container defaults
 * `@kbach/react-native`'s `theme.ts` uses. `spacing` deliberately stays
 * empty rather than listing the full scale table: the real Rust resolver
 * falls back to its own `n * 4px` formula for any step not explicitly
 * present (confirmed in core-engine/src/resolvers/mod.rs's own tests),
 * which produces byte-identical results to the table for every DEFAULT
 * step — the table only matters once a `kbach.config.js`'s
 * `extend.spacing` needs to override a specific step away from that
 * formula (kbachConfigResolve.ts's whole job).
 *
 * This is the BINDING-AGNOSTIC default — what `@kbach/react-native`'s
 * own `defaultTheme` ships, and what a project that doesn't depend on
 * either binding gets. A `@kbach/react` project resolves against
 * `WEB_DEFAULT_THEME` below instead (engine.ts's `baseThemeForRoot`
 * picks per project root), since that binding's defaults add one extra
 * color the native one doesn't have.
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
 * `@kbach/react`'s own default theme, as far as the engine can tell the
 * difference: `DEFAULT_THEME` plus the one JS-side-only extra color that
 * binding's `defaultTheme` bakes in (packages/react/src/theme.ts) —
 * `surface`, a mode-aware pair. Without it, `bg-surface` (valid at
 * runtime in every `@kbach/react` project) was flagged as an unknown
 * class. `defaultTheme.test.ts` reads that file directly to catch the two
 * drifting apart.
 */
export const WEB_DEFAULT_THEME: EngineTheme = {
  ...DEFAULT_THEME,
  colors: { ...PALETTE, surface: { light: '#f9fafb', dark: '#111827' } },
};
