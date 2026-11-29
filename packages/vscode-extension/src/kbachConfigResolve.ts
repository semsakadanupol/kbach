import type { ColorEntry, ContainerConfig, EngineTheme } from './defaultTheme';

/**
 * A `kbach.config.js`-style theme customization — a LOCAL copy of
 * `@kbach/react`'s own `KbachConfig` type (packages/react/src/config.ts),
 * not an import: that package's compiled entry point bundles its React-
 * dependent code (hooks, `ThemeProvider`) into the same chunk as
 * `resolveKbachConfig`, with no standalone subpath export that avoids
 * pulling in a real `react` resolution — wrong for a package that, like
 * every other dependency this extension touches, deliberately stays
 * self-contained (see AGENTS.md's WASM-vendoring section for the same
 * reasoning applied to `@kbach/core-engine`). The type is duplicated
 * (zero runtime cost); the MERGE ALGORITHM below is a faithful port of
 * that package's own `resolveKbachConfig`/`resolveColors`/
 * `resolveColorEntry`/`applyOpacityToHex` — same behavior, kept in sync
 * deliberately, not reinvented.
 */
export interface KbachConfig {
  darkMode?: 'attribute' | 'class' | 'media';
  /** Named class bundles (`{ btn: 'px-4 py-2 rounded-lg' }`): a class string or an array of them, per name. */
  compose?: Record<string, string | string[]>;
  theme?: Partial<Pick<EngineTheme, 'colors' | 'spacing' | 'screens' | 'fontFamily'>>;
  extend?: {
    colors?: { [colorName: string]: ColorEntry | string | Record<string, string> | undefined; dark?: Record<string, string> };
    spacing?: Record<string, number>;
    screens?: Record<string, number>;
    fontFamily?: Record<string, string>;
    container?: ContainerConfig;
    /** The same as the top-level `compose`, read from here too (a name in both: the top-level one wins). */
    compose?: Record<string, string | string[]>;
    /** Custom `@keyframes`: steps as an object (`{ '50%': { transform: 'rotate(3deg)' } }`) or the block's body as CSS text. */
    keyframes?: Record<string, KeyframesSteps | string>;
    /** Named animations for `animate-<name>`: `{ wiggle: 'wiggle 1s ease-in-out infinite' }`. */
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

/** One `@keyframes` block as an object: each step -> its declarations. */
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

function resolveColorEntry(value: ColorEntry | string, lookup: (name: string) => ColorEntry | undefined): ColorEntry {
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
  if (base === undefined) return value;
  if (opacity === undefined) return base;
  return typeof base === 'string'
    ? applyOpacityToHex(base, opacity)
    : { light: applyOpacityToHex(base.light, opacity), dark: applyOpacityToHex(base.dark, opacity) };
}

function resolveColors(
  extend: { [colorName: string]: ColorEntry | string | Record<string, string> | undefined; dark?: Record<string, string> },
  existing: Record<string, ColorEntry>,
): Record<string, ColorEntry> {
  const { dark: darkExtend, ...lightExtend } = extend;

  const resolved: Record<string, ColorEntry> = {};
  const lookup = (name: string) => resolved[name] ?? existing[name];
  for (const [name, value] of Object.entries(lightExtend)) {
    if (typeof value === 'object' && value !== null && !('light' in value) && !('dark' in value)) continue;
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
      resolvedDark[name] = typeof entry === 'string' ? entry : entry.dark;
    }
    for (const [name, darkValue] of Object.entries(resolvedDark)) {
      const lightEntry = resolved[name];
      if (lightEntry === undefined || typeof lightEntry !== 'string') continue;
      resolved[name] = { light: lightEntry, dark: darkValue };
    }
  }

  return resolved;
}

/**
 * Merges a `KbachConfig` into `base` (this extension's `DEFAULT_THEME`) —
 * a pure function, no side effects. Faithful port of `@kbach/react`'s own
 * `resolveKbachConfig` — see this file's own top comment for why it's a
 * port rather than an import.
 */
export function resolveKbachConfig(config: KbachConfig, base: EngineTheme): EngineTheme {
  let theme: EngineTheme = { ...base, ...config.theme };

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
