import { PALETTE } from './generatedPalette';

/**
 * A hex value (the same in both modes), or a `{ light, dark }` pair. Only `useColors()` reads the
 * pair form; a class name using such a color goes through `substituteModeAwareColorToken` first.
 */
export type ColorEntry = string | { light: string; dark: string };

/**
 * Tailwind's `theme.container`, like `ContainerConfig` in core-engine's theme.rs. `center` and
 * `padding` work on native; the max-width steps are web only.
 */
export interface ContainerConfig {
  center?: boolean;
  padding?: string;
}

// Its own type rather than @kbach/react's, so a React Native project doesn't need that package.
//
// `screens` is used: `sm:` to `2xl:` are checked against the live window width. Same px values as
// @kbach/react's defaultTheme; keep them the same by hand.
export interface ThemeConfig {
  colors: Record<string, ColorEntry>;
  spacing: Record<string, number>;
  screens: Record<string, number>;
  /**
   * e.g. "sans" -> "Inter, sans-serif". Write the full web stack: native keeps only the first name,
   * and Expo Web uses all of it.
   */
  fontFamily?: Record<string, string>;
  darkMode: 'attribute' | 'class' | 'media';
  /** Optional, matching `ContainerConfig`'s own `#[serde(default)]` on the Rust side. */
  container?: ContainerConfig;
  /** Named class bundles (`kbach.config.js`'s `compose`): name -> the classes it stands for (core-engine's compose.rs, jsEngine/compose.ts). */
  compose?: Record<string, string>;
}

// PALETTE is generated from DEFAULT_COLORS in packages/core-engine/src/theme.rs. Run 'npm run
// generate:colors' after changing it (see packages/core-engine/scripts/generate-palette.mjs).

export const defaultTheme: ThemeConfig = {
  colors: PALETTE,
  // Tailwind's default spacing: every step is n × 4px, with the .5 steps and "px" (1px). Steps not
  // listed still work through the formula; the table names the common ones and gives a theme
  // override something to change. The same as @kbach/react's theme.ts.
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
  // The same three stacks as `font_family_value` in core-engine's typography.rs. On native these
  // generic names do nothing; only a custom font name changes the text. Expo Web uses the full
  // stack.
  fontFamily: {
    sans: 'ui-sans-serif, system-ui, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji"',
    serif: 'ui-serif, Georgia, Cambria, "Times New Roman", Times, serif',
    mono: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
  },
  darkMode: 'attribute',
  // Empty by default, matching real Tailwind's own defaults.
  container: {},
};

// Not called `ThemeState`, which is useTheme.ts's public type.
interface ActiveThemeState {
  theme: ThemeConfig;
  json: string;
}

/**
 * The theme lives on `globalThis`, not in a module variable. On Expo Web the package loads twice in
 * one bundle: the app's `import` gets the ESM build and the Babel plugin's `require` gets the CJS
 * build, and each has its own module variables. `applyKbachConfig()` would then set the theme in
 * one copy while `useColors()` reads the other. Both copies share `globalThis`.
 */
const GLOBAL_STATE_KEY = '__kbachReactNativeThemeState__';

function getThemeState(): ActiveThemeState {
  const g = globalThis as unknown as Record<string, ActiveThemeState | undefined>;
  let state = g[GLOBAL_STATE_KEY];
  if (!state) {
    state = { theme: defaultTheme, json: JSON.stringify(defaultTheme) };
    g[GLOBAL_STATE_KEY] = state;
  }
  return state;
}

/**
 * Only replaces the theme when its content changed. babel-plugin.js runs `applyKbachConfig()` in
 * every app file, so editing kbach.config.js under Fast Refresh calls this for the whole app. A new
 * object each time would re-run every `useColors()` and every reactive element at once, which makes
 * Fast Refresh fail with "Unable to find node on an unmounted component". The JSON compared here is
 * built anyway for `getThemeJson`.
 */
export function setTheme(theme: ThemeConfig): void {
  const json = JSON.stringify(theme);
  const state = getThemeState();
  if (json === state.json) return;
  state.theme = theme;
  state.json = json;
}

export function getTheme(): ThemeConfig {
  return getThemeState().theme;
}

/** The active theme as JSON, built once per `setTheme`. nativeBridge.ts compares it to know when to clear its cache. */
export function getThemeJson(): string {
  return getThemeState().json;
}
