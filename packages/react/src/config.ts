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
    /**
     * Named font stacks: `{ display: '"Cal Sans", sans-serif' }`. Added to the three built-in names;
     * the same name replaces one.
     */
    fontFamily?: Record<string, string>;
    /** `{ center: true, padding: '2rem' }`: see `ContainerConfig`. */
    container?: ContainerConfig;
    /** The same as the top-level `compose`, which wins when a name is in both. */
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

/** `compose` as the class strings the engine reads: arrays joined, empty and non-string values left out. */
function composeMap(compose: Record<string, string | string[]>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [name, value] of Object.entries(compose)) {
    const text = Array.isArray(value) ? value.join(' ') : value;
    if (typeof text === 'string' && text.trim() !== '' && name.trim() !== '') out[name.trim()] = text.trim();
  }
  return out;
}

/** One `@keyframes` block: each step (`'50%'`, `'from'`, `'0%, 100%'`) -> its declarations. */
export type KeyframesSteps = Record<string, Record<string, string | number>>;

/** `animationTimingFunction` -> `animation-timing-function`; `--custom` properties as written. */
function cssProperty(name: string): string {
  return name.startsWith('--') ? name : name.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());
}

/** A keyframes entry as the CSS text inside `@keyframes name { ... }`, which is what the engine reads. */
function keyframesBody(steps: KeyframesSteps | string): string {
  if (typeof steps === 'string') return steps.trim();
  const blocks = Object.entries(steps).map(([step, declarations]) => {
    const body = Object.entries(declarations).map(([property, value]) => `${cssProperty(property)}: ${value}`);
    return `${step} { ${body.join('; ')} }`;
  });
  return blocks.join(' ');
}

/** `hex` with an opacity, which a config always writes as a plain percentage: `30` is 30%. */
function applyOpacityToHex(hex: string, opacityText: string): string {
  const rgb = parseHexRgb(hex);
  if (!rgb) return hex;
  const opacity = Number(opacityText) / 100;
  const alpha = Number.isFinite(opacity) ? Math.min(1, Math.max(0, opacity)) : 1;
  return `rgba(${rgb.join(',')},${alpha})`;
}

/** One `extend.colors` entry as a color. The rules are on `KbachConfig.extend.colors`. */
function resolveColorEntry(
  value: ColorEntry | string,
  lookup: (name: string) => ColorEntry | undefined,
): ColorEntry {
  if (typeof value !== 'string') {
    // Each side of a `{ light, dark }` pair is a color or a reference, resolved like any entry.
    const side = (reference: string, mode: 'light' | 'dark'): string => {
      const color = resolveColorEntry(reference, lookup);
      return typeof color === 'string' ? color : color[mode];
    };
    return { light: side(value.light, 'light'), dark: side(value.dark, 'dark') };
  }

  const slash = value.indexOf('/');
  const name = slash === -1 ? value : value.slice(0, slash);
  const opacity = slash === -1 ? undefined : value.slice(slash + 1);
  const base = lookup(name);
  if (base === undefined) return value; // not a color's name: CSS as it is (hex, `red`, `rgb(…)`)
  if (opacity === undefined) return base;
  return typeof base === 'string'
    ? applyOpacityToHex(base, opacity)
    : { light: applyOpacityToHex(base.light, opacity), dark: applyOpacityToHex(base.dark, opacity) };
}

/** An entry that is an object but not a `{ light, dark }` pair: a mistake, unless it's `dark` itself. */
function isStrayObject(value: unknown): boolean {
  return typeof value === 'object' && value !== null && !('light' in value) && !('dark' in value);
}

/** The `dark` group, each entry resolved against the palette and the entries before it. */
function resolveDarkGroup(dark: Record<string, string>, palette: Record<string, ColorEntry>): Record<string, string> {
  const resolved: Record<string, string> = {};
  const lookup = (name: string): string | undefined => {
    const found = resolved[name] ?? palette[name];
    return typeof found === 'string' ? found : undefined;
  };
  for (const [name, value] of Object.entries(dark)) {
    const color = resolveColorEntry(value, lookup);
    resolved[name] = typeof color === 'string' ? color : color.dark;
  }
  return resolved;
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
  const { dark, ...entries } = extend;

  const resolved: Record<string, ColorEntry> = {};
  const lookup = (name: string) => resolved[name] ?? existing[name];
  // In the order written, so a reference works when it comes after the color it names.
  for (const [name, value] of Object.entries(entries)) {
    if (isStrayObject(value)) continue;
    resolved[name] = resolveColorEntry(value as ColorEntry | string, lookup);
  }

  for (const [name, darkColor] of Object.entries(resolveDarkGroup(dark ?? {}, existing))) {
    const lightColor = resolved[name];
    if (typeof lightColor === 'string') resolved[name] = { light: lightColor, dark: darkColor };
  }

  return resolved;
}

/** The theme a `KbachConfig` makes, on top of `defaultTheme`. Changes nothing else. */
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
    const entries = Object.entries(config.extend.keyframes);
    const bodies = Object.fromEntries(entries.map(([name, steps]) => [name, keyframesBody(steps)]));
    theme = { ...theme, keyframes: { ...theme.keyframes, ...bodies } };
  }
  if (config.extend?.animation) {
    theme = { ...theme, animation: { ...theme.animation, ...config.extend.animation } };
  }
  // top level or under `extend` (where everything else goes, so that's where people put it):
  // both are read, the top-level one winning a name both have
  if (config.compose || config.extend?.compose) {
    const compose = composeMap({ ...config.extend?.compose, ...config.compose });
    theme = { ...theme, compose: { ...theme.compose, ...compose } };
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
