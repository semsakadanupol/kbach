import { defaultTheme, setTheme } from './theme';
import type { ColorEntry, ContainerConfig, DarkModeStrategy, ThemeConfig } from './theme';
import { parseHexRgb } from './colorVariables';
import { resyncDomWithActiveTheme } from './darkModeStore';

/**
 * A `kbach.config.js`-style theme customization, in one plain object — same
 * `theme`/`extend`/`darkMode` shape real Tailwind's own config file uses,
 * simplified from old-kbach's version (no plugins, no color alias chains
 * with cycle detection, no live-update-listener store): a config object
 * goes in, a resolved `ThemeConfig` comes out, via one PURE function
 * (`resolveKbachConfig`) — same input always produces the same output, so
 * nothing needs to stay "in sync" the way old-kbach's Babel-injected config
 * singleton did. Call it identically from a Node.js build script
 * (`vite.config.ts`) and from browser/app code (`applyKbachConfig`) and
 * both get the exact same theme, no synchronization mechanism required.
 */
export interface KbachConfig {
  /** Applied on top of `defaultTheme`; `undefined` means "keep the default". */
  darkMode?: DarkModeStrategy;
  /**
   * Named class bundles (2026-11-29): `{ btn: 'px-4 py-2 rounded-lg', 'btn-primary': 'btn bg-blue-6
   * text-white hover:(bg-blue-7)' }`, then `className="btn-primary md:px-8"`. A value is a class
   * string (or an array of them) and can use variant groups and other names here; a name takes
   * variants and `!` like any class (`md:btn`, `btn!`). The name itself gets the CSS of its classes
   * (it stays on the element), and an element's own classes win over a name's in a tie. A name
   * here replaces a utility of the same name. `extend.compose` works the same way.
   */
  compose?: Record<string, string | string[]>;
  /**
   * REPLACES the named section of `defaultTheme` entirely (e.g. supplying
   * `theme.colors` drops the rest of the default palette) — use `extend`
   * instead to add to the defaults rather than replace them. `container`
   * isn't here (only under `extend` below) — it has no "defaults to
   * replace" the way colors/spacing/screens/fontFamily do, since real
   * Tailwind's own container config is inherently additive (center/padding
   * on top of the always-present breakpoint ladder), so there's no
   * meaningful distinction between "replace" and "extend" for it.
   */
  theme?: Partial<Pick<ThemeConfig, 'colors' | 'spacing' | 'screens' | 'fontFamily'>>;
  /** Merges INTO `defaultTheme` (or `theme` above, if also supplied) — the common case. */
  extend?: {
    /**
     * A value is either a literal color (a hex string, or `{ light, dark }`
     * — same mode-aware shape `useColors()`/`useTheme()` already support)
     * or a REFERENCE to another color name, optionally with an opacity
     * suffix. Two things can be referenced:
     * - A BUILT-IN palette color, always available regardless of ordering
     *   (`accent: 'orange-5'`, `accentSoft: 'orange-5/50'`).
     * - A custom color defined EARLIER in this same object
     *   (`{ brand: '#ff6b35', brandSoft: 'brand/30' }` — `brandSoft`
     *   resolves to `brand`'s own value at 30% opacity, computed once here
     *   rather than needing a `colors.alpha()` call at every use site).
     * A string that doesn't match any known color name (built-in or
     * already-defined-above) is treated as a literal CSS value instead
     * (`accent: 'red'` — REAL CSS `red`, since there's no color named "red"
     * to alias), never an error either way.
     *
     * `dark` is a reserved key, not a color name — a SECOND way to write a
     * mode-aware color, as a group instead of per-color: `{ surface:
     * 'gray-2', card: 'white', dark: { surface: 'gray-11', card: 'gray-9' } }`
     * makes `surface`/`card` mode-aware, while a name never mentioned under
     * `dark` (like a hypothetical always-the-same `brand` here) stays a
     * plain, mode-independent color. Equivalent to writing `surface: {
     * light: 'gray-2', dark: 'gray-11' }` directly — pick whichever reads
     * better for your config: per-color pairs when only a couple of colors
     * are mode-aware, the grouped block when most of them are and writing
     * "light"/"dark" twice per line would be repetitive. A name under
     * `dark` with no matching top-level (light) entry is skipped — mode-
     * aware colors need both sides written out. References inside `dark`
     * resolve against the built-in palette and OTHER entries within `dark`
     * itself (not the light-side custom colors, and not a light-side color
     * already written as a `{ light, dark }` pair) — self-contained, the
     * same way the light side already resolves independently of it.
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
     * Your own `@keyframes`, by name. Each is an object of steps (Tailwind's
     * shape: `{ '0%, 100%': { transform: 'rotate(-3deg)' }, '50%': {
     * transform: 'rotate(3deg)' } }`, camelCase or kebab-case properties) or
     * the block's body as CSS text. Use them through `animation` below, or
     * directly: `animate-[wiggle_1s_ease-in-out_infinite]`. Web only.
     */
    keyframes?: Record<string, KeyframesSteps | string>;
    /**
     * Named animations, used as `animate-<name>`: `{ wiggle: 'wiggle 1s
     * ease-in-out infinite' }`. The value is a CSS `animation`; the
     * keyframes it names (yours above, or a built-in `spin`/`ping`/`pulse`/
     * `bounce`, as in `'spin-slow': 'spin 3s linear infinite'`) come with it.
     * A name here replaces a built-in of the same name.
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
    // Each side of a { light, dark } pair is itself a color or a reference
    // (`{ light: 'gray-2', dark: 'gray-11' }`), resolved like a plain entry.
    // A side that resolves to a pair takes that pair's own side.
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
 * Resolves every color in `extend.colors` — the light/per-color entries
 * first (unchanged from before the grouped `dark` key existed: still
 * accepts a plain string OR an explicit `{ light, dark }` pair), then
 * `dark`'s entries (if present) as their OWN self-contained pass, each
 * resolving purely against ITSELF plus `existing` (the built-in palette,
 * plain-string entries only — see `KbachConfig.extend.colors`'s own doc
 * comment). A name is only made mode-aware BY the grouped block when it
 * appears on both sides; a `dark`-only name is skipped (no light value to
 * pair it with), and a light-side name already written as its own
 * `{ light, dark }` pair is left untouched by the grouped block entirely.
 */
function resolveColors(
  extend: { [colorName: string]: ColorEntry | string | Record<string, string> | undefined; dark?: Record<string, string> },
  existing: Record<string, ColorEntry>,
): Record<string, ColorEntry> {
  const { dark: darkExtend, ...lightExtend } = extend;

  const resolved: Record<string, ColorEntry> = {};
  const lookup = (name: string) => resolved[name] ?? existing[name];
  // Object.entries preserves declaration order, so an alias resolves
  // correctly as long as it's written AFTER the color it references —
  // the natural order anyone would write it in, and simpler to reason
  // about than old-kbach's depth-limited chain-walker.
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
 * `resolveKbachConfig()` + `setTheme()` in one call — the usual entry point
 * from app code. Returns the resolved theme (e.g. to also hand to the Vite
 * plugin's own `theme` option).
 *
 * Also re-syncs the DOM to the CURRENT dark-mode state right after
 * `setTheme()` — see `resyncDomWithActiveTheme`'s own doc comment for why
 * this is required, not optional: without it, an app that configures
 * `darkMode: 'attribute'`/`'class'` here can silently never apply its
 * `dark:` classes on initial load (even though `useTheme().isDark` reads
 * correctly) until some later, unrelated dark-mode event happens to fire.
 */
export function applyKbachConfig(config: KbachConfig): ThemeConfig {
  const theme = resolveKbachConfig(config);
  setTheme(theme);
  resyncDomWithActiveTheme();
  return theme;
}
