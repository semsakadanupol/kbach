import { defaultTheme, setTheme } from './theme';
import type { ColorEntry, ContainerConfig, ThemeConfig } from './theme';
import { resyncDomWithActiveTheme } from './darkModeStore';

/**
 * A `kbach.config.js` theme customization, like @kbach/react's `KbachConfig`, except that
 * mode-aware colors are written in the `dark` key of `extend.colors`, not as `{ light, dark }` per
 * color. Aliases and opacity only work on plain hex colors; a reference to a mode-aware color is
 * used as a literal CSS value. `resolveKbachConfig` turns a config into a `ThemeConfig`.
 */
export interface KbachConfig {
  darkMode?: ThemeConfig['darkMode'];
  /**
   * Named class sets: `{ btn: 'px-4 py-2 rounded-lg', 'btn-primary': 'btn bg-blue-6
   * active:(opacity-75)' }`, then `className="btn-primary"`. Same as @kbach/react's `compose`: a
   * value is a class string (or an array of them) and can use groups and other names; a name takes
   * variants and `!` (`md:btn`). The element's own classes win over a name's in a tie.
   */
  compose?: Record<string, string | string[]>;
  /**
   * Replaces that part of `defaultTheme`. Use `extend` to add instead. `container` is only under
   * `extend`.
   */
  theme?: Partial<Pick<ThemeConfig, 'colors' | 'spacing' | 'screens' | 'fontFamily'>>;
  /** Merges INTO `defaultTheme` (or `theme` above, if also supplied) — the common case. */
  extend?: {
    /**
     * A value is a hex color, or the name of another color with an optional opacity: a built-in
     * color (`accent: 'orange-5'`, `accentSoft: 'orange-5/50'`) or a custom one defined earlier
     * here (`{ brand: '#ff6b35', brandSoft: 'brand/30' }`). An unknown name is used as a literal
     * CSS value.
     *
     * `dark` is not a color name: it holds dark-mode values for the other names. `{ surface:
     * 'gray-2', dark: { surface: 'gray-11' } }` makes `surface` change with the mode. A name only
     * under `dark` is skipped. Names inside `dark` refer to built-in colors and other `dark`
     * entries.
     */
    colors?: { [colorName: string]: string | Record<string, string> | undefined; dark?: Record<string, string> };
    spacing?: Record<string, number>;
    screens?: Record<string, number>;
    /**
     * Named font stacks, e.g. `{ display: '"Cal Sans", sans-serif' }`. Write the full web stack:
     * native keeps only the first name, and Expo Web uses all of it.
     */
    fontFamily?: Record<string, string>;
    /** `{ center: true, padding: '2rem' }` — see `ContainerConfig`'s own doc comment. */
    container?: ContainerConfig;
    /** The same as the top-level `compose`, read from here too (a name in both: the top-level one wins). */
    compose?: Record<string, string | string[]>;
  };
}

/** `compose`'s values as the class strings the engine reads (an array joined), empty or non-string ones left out. */
function composeMap(compose: Record<string, string | string[]>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [name, value] of Object.entries(compose)) {
    const text = Array.isArray(value) ? value.join(' ') : value;
    if (typeof text === 'string' && text.trim() !== '' && name.trim() !== '') out[name.trim()] = text.trim();
  }
  return out;
}

function parseHexRgb(hex: string): [number, number, number] | null {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  let h = m[1]!;
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function applyOpacityToHex(hex: string, opacityText: string): string {
  const rgb = parseHexRgb(hex);
  if (!rgb) return hex;
  const a = Number(opacityText) / 100;
  const clamped = Number.isFinite(a) ? Math.min(1, Math.max(0, a)) : 1;
  return `rgba(${rgb.join(',')},${clamped})`;
}

function resolveColorEntry(value: string, lookup: (name: string) => string | undefined): string {
  const slash = value.indexOf('/');
  const name = slash === -1 ? value : value.slice(0, slash);
  const opacity = slash === -1 ? undefined : value.slice(slash + 1);
  const base = lookup(name);
  if (base === undefined) return value; // not a known color name — a literal CSS value
  return opacity === undefined ? base : applyOpacityToHex(base, opacity);
}

/**
 * Resolves `extend.colors`: the plain entries first, then `dark`'s entries the same way, each
 * against itself and the built-in colors. A name is mode-aware only when it's on both sides.
 */
function resolveColors(
  extend: { [colorName: string]: string | Record<string, string> | undefined; dark?: Record<string, string> },
  existing: Record<string, ColorEntry>,
): Record<string, ColorEntry> {
  const { dark: darkExtend, ...lightExtend } = extend;

  // A mode-aware existing color counts as "not found" for aliases.
  const resolvedLight: Record<string, string> = {};
  const lookupLight = (name: string): string | undefined => {
    const found = resolvedLight[name] ?? existing[name];
    return typeof found === 'string' ? found : undefined;
  };
  for (const [name, value] of Object.entries(lightExtend)) {
    if (typeof value !== 'string') continue; // guards against a stray non-string value under a name other than "dark"
    resolvedLight[name] = resolveColorEntry(value, lookupLight);
  }

  const result: Record<string, ColorEntry> = { ...resolvedLight };
  if (darkExtend) {
    const resolvedDark: Record<string, string> = {};
    const lookupDark = (name: string): string | undefined => {
      const found = resolvedDark[name] ?? existing[name];
      return typeof found === 'string' ? found : undefined;
    };
    for (const [name, value] of Object.entries(darkExtend)) {
      resolvedDark[name] = resolveColorEntry(value, lookupDark);
    }
    for (const [name, darkValue] of Object.entries(resolvedDark)) {
      const lightValue = resolvedLight[name];
      if (lightValue === undefined) continue;
      result[name] = { light: lightValue, dark: darkValue };
    }
  }
  return result;
}

/** Merges a `KbachConfig` into `defaultTheme` — a pure function, no side effects. */
export function resolveKbachConfig(config: KbachConfig): ThemeConfig {
  let theme: ThemeConfig = { ...defaultTheme, ...config.theme };

  if (config.extend?.colors) {
    theme = { ...theme, colors: { ...theme.colors, ...resolveColors(config.extend.colors, theme.colors) } };
  }
  if (config.extend?.spacing) {
    theme = { ...theme, spacing: { ...theme.spacing, ...config.extend.spacing } };
  }
  if (config.extend?.screens) {
    theme = { ...theme, screens: { ...theme.screens, ...config.extend.screens } };
  }
  if (config.extend?.fontFamily) {
    theme = { ...theme, fontFamily: { ...theme.fontFamily, ...config.extend.fontFamily } };
  }
  if (config.extend?.container) {
    theme = { ...theme, container: { ...theme.container, ...config.extend.container } };
  }
  // top level or under `extend` (where everything else goes, so that's where people put it):
  // both are read, the top-level one winning a name both have
  if (config.compose || config.extend?.compose) {
    theme = { ...theme, compose: { ...theme.compose, ...composeMap({ ...config.extend?.compose, ...config.compose }) } };
  }
  if (config.darkMode) {
    theme = { ...theme, darkMode: config.darkMode };
  }

  return theme;
}

/**
 * `resolveKbachConfig()` plus `setTheme()`. On Expo Web it also re-applies the current dark mode to
 * the page, because the dark-mode strategy may have just changed (see `resyncDomWithActiveTheme`).
 */
export function applyKbachConfig(config: KbachConfig): ThemeConfig {
  const theme = resolveKbachConfig(config);
  setTheme(theme);
  resyncDomWithActiveTheme();
  return theme;
}
