import { defaultTheme, setTheme } from './theme';
import type { ColorEntry, ContainerConfig, DarkModeStrategy, ThemeConfig } from './theme';
import { parseHexRgb } from './colorVariables';
import { resyncDomWithActiveTheme } from './darkModeStore';

/**
 * A `kbach.config.js`: `theme`, `extend` and `darkMode`, as in Tailwind's config.
 * `resolveKbachConfig` turns it into a theme, the same in a build script and in the app.
 */
export interface KbachConfig {
  /** Applied on top of `defaultTheme`; `undefined` means "keep the default". */
  darkMode?: DarkModeStrategy;
  /**
   * Named class bundles: `{ btn: 'px-4 py-2 rounded-lg', 'btn-primary': 'btn bg-blue-6 text-white
   * hover:(bg-blue-7)' }`, then `className="btn-primary md:px-8"`. A value is a class string (or an
   * array of them) and may use variant groups and other names; a name takes variants and `!` like
   * any class (`md:btn`, `btn!`). The name itself gets the CSS and stays on the element, whose own
   * classes win a tie. A name replaces a utility of the same name. `extend.compose` works the same.
   */
  compose?: Record<string, string | string[]>;
  /**
   * Replaces these parts of the default theme: `theme.colors` drops the default palette. Use
   * `extend` to add to the defaults instead. `container` is only under `extend`.
   */
  theme?: Partial<Pick<ThemeConfig, 'colors' | 'spacing' | 'screens' | 'fontFamily'>>;
  /** Merges INTO `defaultTheme` (or `theme` above, if also supplied) — the common case. */
  extend?: {
    /**
     * A value is a color (hex, or `{ light, dark }`) or a reference to another color, with or
     * without an opacity suffix:
     * - a palette color, from anywhere (`accent: 'orange-5'`, `accentSoft: 'orange-5/50'`);
     * - a color written earlier in this object (`{ brand: '#ff6b35', brandSoft: 'brand/30' }`). Any
     *   other string is used as CSS as it is (`accent: 'red'`).
     *
     * `dark` is not a color: it holds the dark side of colors written above, as a group (`{
     * surface: 'gray-2', card: 'white', dark: { surface: 'gray-11', card: 'gray-9' } }`), the same
     * as writing `surface: { light: 'gray-2', dark: 'gray-11' }`. A name only under `dark` is
     * skipped. References inside `dark` resolve against the palette and other `dark` entries.
     */
    colors?: { [colorName: string]: ColorEntry | string | Record<string, string> | undefined; dark?: Record<string, string> };
    spacing?: Record<string, number>;
    screens?: Record<string, number>;
    /** Named font stacks, e.g. `{ display: '"Cal Sans", sans-serif' }` — adds to (or overrides one of) `defaultTheme.fontFamily`'s three names. */
    fontFamily?: Record<string, string>;
    /** `{ center: true, padding: '2rem' }` — see `ContainerConfig`'s own doc comment. */
    container?: ContainerConfig;
    /** The same as the top-level `compose`, read from here too (a name in both: the top-level one wins). */
    compose?: Record<string, string | string[]>;
    /**
     * Your own `@keyframes`, by name: an object of steps (Tailwind's shape: `{ '0%, 100%': {
     * transform: 'rotate(-3deg)' }, '50%': { transform: 'rotate(3deg)' } }`) or the block's body as
     * CSS text. Use them through `animation` below, or `animate-[wiggle_1s_ease-in-out_infinite]`.
     * Web only.
     */
    keyframes?: Record<string, KeyframesSteps | string>;
    /**
     * Named animations, used as `animate-<name>`: `{ wiggle: 'wiggle 1s ease-in-out infinite' }`.
     * The value is a CSS `animation`; the keyframes it names (yours, or `spin`, `ping`, `pulse`,
     * `bounce`) come with it. A name here replaces a built-in one.
     */
    animation?: Record<string, string>;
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

/** One `@keyframes` block as an object: each step (`'50%'`, `'from'`, `'0%, 100%'`) -> its declarations. */
export type KeyframesSteps = Record<string, Record<string, string | number>>;

/** `animationTimingFunction` -> `animation-timing-function`; `--custom` properties as written. */
function cssProperty(name: string): string {
  return name.startsWith('--') ? name : name.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());
}

/** A keyframes entry as the CSS text inside `@keyframes name { ... }`, which is what the engine reads. */
function keyframesBody(steps: KeyframesSteps | string): string {
  if (typeof steps === 'string') return steps.trim();
  return Object.entries(steps)
    .map(([step, decls]) => step + ' { ' + Object.entries(decls).map(([p, v]) => cssProperty(p) + ': ' + v).join('; ') + ' }')
    .join(' ');
}

/** `opacityText` is always a plain 0–100 percentage ("30" -> 30%) — no bracket/fraction shape to disambiguate the way a class-name slash suffix has, since this is a config VALUE, not parsed source text. */
function applyOpacityToHex(hex: string, opacityText: string): string {
  const rgb = parseHexRgb(hex);
  if (!rgb) return hex;
  const a = Number(opacityText) / 100;
  const clamped = Number.isFinite(a) ? Math.min(1, Math.max(0, a)) : 1;
  return `rgba(${rgb.join(',')},${clamped})`;
}

/** Resolves a single `extend.colors` entry — see `KbachConfig.extend.colors`'s own doc comment for the alias/opacity rules. */
function resolveColorEntry(
  value: ColorEntry | string,
  lookup: (name: string) => ColorEntry | undefined,
): ColorEntry {
  if (typeof value !== 'string') {
    // Each side of a `{ light, dark }` pair is a color or a reference, resolved like any entry.
    const side = (v: string, mode: 'light' | 'dark'): string => {
      const r = resolveColorEntry(v, lookup);
      return typeof r === 'string' ? r : r[mode];
    };
    return { light: side(value.light, 'light'), dark: side(value.dark, 'dark') };
  }

  const slash = value.indexOf('/');
  const name = slash === -1 ? value : value.slice(0, slash);
  const opacity = slash === -1 ? undefined : value.slice(slash + 1);
  const base = lookup(name);
  if (base === undefined) return value; // not a known color name — a literal CSS value (hex, "red", "rgb(...)", ...)
  if (opacity === undefined) return base;
  return typeof base === 'string'
    ? applyOpacityToHex(base, opacity)
    : { light: applyOpacityToHex(base.light, opacity), dark: applyOpacityToHex(base.dark, opacity) };
}

/**
 * Resolves `extend.colors`: first the entries above `dark`, then `dark`'s own, against themselves
 * and the palette. A name becomes light/dark through `dark` only when it's on both sides; a name
 * already written as a pair is left alone.
 */
function resolveColors(
  extend: { [colorName: string]: ColorEntry | string | Record<string, string> | undefined; dark?: Record<string, string> },
  existing: Record<string, ColorEntry>,
): Record<string, ColorEntry> {
  const { dark: darkExtend, ...lightExtend } = extend;

  const resolved: Record<string, ColorEntry> = {};
  const lookup = (name: string) => resolved[name] ?? existing[name];
  // In the order written, so a reference works when it comes after the color it names.
  for (const [name, value] of Object.entries(lightExtend)) {
    if (typeof value === 'object' && value !== null && !('light' in value) && !('dark' in value)) continue; // a stray non-ColorEntry object under a name other than "dark" — ignore rather than crash
    resolved[name] = resolveColorEntry(value as ColorEntry | string, lookup);
  }

  if (darkExtend) {
    const resolvedDark: Record<string, string> = {};
    const lookupDark = (name: string): string | undefined => {
      const found = resolvedDark[name] ?? existing[name];
      return typeof found === 'string' ? found : undefined;
    };
    for (const [name, value] of Object.entries(darkExtend)) {
      const entry = resolveColorEntry(value, lookupDark);
      resolvedDark[name] = typeof entry === 'string' ? entry : entry.dark; // dark-block values are always plain strings going in; typeof-string going out unless a bad reference resolved to something else
    }
    for (const [name, darkValue] of Object.entries(resolvedDark)) {
      const lightEntry = resolved[name];
      if (lightEntry === undefined || typeof lightEntry !== 'string') continue; // no matching plain light value — skip (also skips a name already written as its own {light,dark} pair)
      resolved[name] = { light: lightEntry, dark: darkValue };
    }
  }

  return resolved;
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
  if (config.extend?.keyframes) {
    const bodies = Object.fromEntries(Object.entries(config.extend.keyframes).map(([name, steps]) => [name, keyframesBody(steps)]));
    theme = { ...theme, keyframes: { ...theme.keyframes, ...bodies } };
  }
  if (config.extend?.animation) {
    theme = { ...theme, animation: { ...theme.animation, ...config.extend.animation } };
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
 * `resolveKbachConfig()` and `setTheme()` in one call. Returns the theme.
 *
 * Also writes the current dark mode to the DOM again: the store wrote it at import time, under the
 * default strategy, before this config switched it (see `resyncDomWithActiveTheme`).
 */
export function applyKbachConfig(config: KbachConfig): ThemeConfig {
  const theme = resolveKbachConfig(config);
  setTheme(theme);
  resyncDomWithActiveTheme();
  return theme;
}
