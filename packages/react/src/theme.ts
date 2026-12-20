import { PALETTE } from './generatedPalette';

/** A plain hex color, or a mode-aware pair auto-expanded into a light/dark class pair by the Rust engine. */
export type ColorEntry = string | { light: string; dark: string };

export type DarkModeStrategy = 'attribute' | 'class' | 'media';

/** `theme.container`, as in theme.rs's `ContainerConfig`. `padding` is one value at every width. */
export interface ContainerConfig {
  center?: boolean;
  padding?: string;
}

export interface ThemeConfig {
  /** e.g. "blue-6" -> "#2563eb", or "surface" -> { light, dark } */
  colors: Record<string, ColorEntry>;
  /** e.g. "4" -> 16 (px) */
  spacing: Record<string, number>;
  /** e.g. "sm" -> 640 (min-width px) */
  screens: Record<string, number>;
  /**
   * Font stacks by name ("sans" -> "ui-sans-serif, system-ui, ..."). The engine has the three
   * defaults built in; they're listed here too so a config can read them.
   */
  fontFamily?: Record<string, string>;
  darkMode: DarkModeStrategy;
  /** Optional, matching `ContainerConfig`'s own `#[serde(default)]` on the Rust side — an omitted theme.container behaves exactly like `{}`. */
  container?: ContainerConfig;
  /**
   * Custom `@keyframes`: name -> the block's body as CSS text. `resolveKbachConfig` writes them
   * from `extend.keyframes`. An `animation` naming one brings its block.
   */
  keyframes?: Record<string, string>;
  /** Named animations for `animate-<name>`: name -> an `animation` value (`'wiggle 1s ease-in-out infinite'`). */
  animation?: Record<string, string>;
  /** Named class bundles (`kbach.config.js`'s `compose`): name -> the classes it stands for (core-engine's compose.rs). */
  compose?: Record<string, string>;
}

// PALETTE is generated from the engine's theme.rs: `npm run generate:colors`.
export const defaultTheme: ThemeConfig = {
  colors: {
    ...PALETTE,
    surface: { light: '#f9fafb', dark: '#111827' },
  },
  // Tailwind's spacing steps, n × 4px, and "px". The engines work out any step not listed
  // (`p-0.25`, `w-13`); the table names the usual ones and gives a config something to change. "px"
  // must stay, since it isn't a number.
  spacing: {
    '0': 0, 'px': 1,
    '0.5': 2, '1': 4, '1.5': 6, '2': 8, '2.5': 10, '3': 12, '3.5': 14,
    '4': 16, '5': 20, '6': 24, '7': 28, '8': 32, '9': 36, '10': 40,
    '11': 44, '12': 48, '14': 56, '16': 64, '20': 80, '24': 96, '28': 112,
    '32': 128, '36': 144, '40': 160, '44': 176, '48': 192, '52': 208,
    '56': 224, '60': 240, '64': 256, '72': 288, '80': 320, '96': 384,
  },
  screens: {
    sm: 640,
    md: 768,
    lg: 1024,
    xl: 1280,
    '2xl': 1536,
  },
  // The same three stacks the engine falls back to, so a config can extend them.
  fontFamily: {
    sans: 'ui-sans-serif, system-ui, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji"',
    serif: 'ui-serif, Georgia, Cambria, "Times New Roman", Times, serif',
    mono: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
  },
  // 'media' as in Tailwind: `dark:` follows the system with no JS at all, but a toggle in the app
  // can't change it. Use 'class' or 'attribute' for an in-app toggle.
  darkMode: 'media',
  // Empty by default, matching real Tailwind's own defaults (no forced
  // centering/padding) — see `ContainerConfig`'s own doc comment.
  container: {},
};

let activeTheme: ThemeConfig = defaultTheme;
let activeThemeJson: string = JSON.stringify(defaultTheme);

export function setTheme(theme: ThemeConfig): void {
  activeTheme = theme;
  activeThemeJson = JSON.stringify(theme);
}

export function getTheme(): ThemeConfig {
  return activeTheme;
}

/** Memoized JSON serialization of the active theme — passed across the WASM boundary. */
export function getThemeJson(): string {
  return activeThemeJson;
}

const DARK_MODE_STRATEGIES: ReadonlySet<DarkModeStrategy> = new Set(['attribute', 'class', 'media']);

/**
 * Reads the strategy kbach.css was built with, from the `--kb-dark-mode` it sets on :root, so an
 * app that only uses the static plugin needs no `applyKbachConfig()` for it. darkModeStore.ts calls
 * this once, before its first write.
 *
 * Does nothing on a server, without the variable, or with a value it doesn't know. An explicit
 * `setTheme()` or `applyKbachConfig()` always wins.
 */
export function detectDarkModeStrategyFromDom(): void {
  if (typeof document === 'undefined') return;
  const raw = getComputedStyle(document.documentElement).getPropertyValue('--kb-dark-mode').trim() as DarkModeStrategy;
  if (!DARK_MODE_STRATEGIES.has(raw) || raw === activeTheme.darkMode) return;
  setTheme({ ...activeTheme, darkMode: raw });
}
