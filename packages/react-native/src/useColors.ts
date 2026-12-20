import { useMemo } from 'react';
import { getTheme } from './theme';
import type { ColorEntry, ThemeConfig } from './theme';
import { useTheme } from './useTheme';

export interface ColorScale {
  /** `colors.blue[6]` -> raw value */
  readonly [shade: number]: string;
  /** `colors.blue['6/50']` -> shade 6 at 50% opacity */
  readonly [key: string]: string;
}

// A type intersection, because `alpha`'s function type doesn't fit the index signature of a single
// interface.
export type ColorsAPI = {
  /** `colors.white`, `colors.blue` (a shade family), ... */
  readonly [name: string]: string | ColorScale;
} & {
  /** Applies an opacity (0–100) to any color string this hook can return. */
  readonly alpha: (color: string, opacity?: number) => string;
  /**
   * The same as `colors.brand`, but typed as `string`. Use it where a `string` is required (a style
   * prop, a chart library). Other keys are `string | ColorScale` because a key can be a color or a
   * shade family, and the config's colors aren't known to TypeScript. A name with no theme entry
   * returns the name itself.
   */
  readonly get: (name: string) => string;
};

function parseHexRgb(hex: string): [number, number, number] | null {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  let h = m[1]!;
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function applyOpacity(color: string, opacity: number): string {
  const a = Math.max(0, Math.min(1, opacity / 100));
  if (color.startsWith('#')) {
    const rgb = parseHexRgb(color);
    return rgb ? `rgba(${rgb.join(',')},${a})` : color;
  }
  if (color.startsWith('rgb(')) return color.replace('rgb(', 'rgba(').replace(')', `,${a})`);
  if (color.startsWith('rgba(')) return color.replace(/,\s*[\d.]+\)$/, `,${a})`);
  return color;
}

/**
 * Resolves one color to a value. There's no CSS variable option here, even on Expo Web: a `{ light,
 * dark }` entry becomes the side that matches `isDark`.
 */
function resolveEntry(entry: ColorEntry, isDark: boolean): string {
  return typeof entry === 'string' ? entry : isDark ? entry.dark : entry.light;
}

function makeColorsProxy(theme: ThemeConfig, isDark: boolean): ColorsAPI {
  const alpha = (color: string, opacity?: number) =>
    opacity === undefined ? color : applyOpacity(color, opacity);
  const cache = new Map<string, ColorScale>();

  function resolveNamed(key: string): string | undefined {
    let name = key;
    let opacity: number | undefined;
    if (key.includes('/')) {
      const slash = key.indexOf('/');
      name = key.slice(0, slash);
      opacity = Number(key.slice(slash + 1));
    }
    const entry = theme.colors[name];
    if (entry === undefined) return undefined;
    const value = resolveEntry(entry, isDark);
    return opacity === undefined ? value : applyOpacity(value, opacity);
  }

  function makeFamilyProxy(family: string): ColorScale {
    return new Proxy({} as ColorScale, {
      get(_, prop) {
        const key = String(prop);
        if (key === 'then') return undefined;
        return resolveNamed(`${family}-${key}`);
      },
    });
  }

  const get = (name: string): string => resolveNamed(name) ?? name;

  return new Proxy({ alpha, get } as unknown as ColorsAPI, {
    get(_, prop) {
      const key = String(prop);
      if (key === 'then') return undefined;
      if (key === 'alpha') return alpha;
      if (key === 'get') return get;
      const direct = resolveNamed(key);
      if (direct !== undefined) return direct;
      if (!cache.has(key)) cache.set(key, makeFamilyProxy(key));
      return cache.get(key)!;
    },
  });
}

/**
 * Theme colors as real values, for places that need a color, not a `className` (a chart, an SVG
 * `fill`). `colors.blue[6]` looks up `"blue-6"`.
 *
 * A color can be a string (the same in both modes) or a `{ light, dark }` pair.
 *
 * ```ts
 * const colors = useColors();
 * colors.blue[6];        // "#3b82f6": the same in both modes
 * colors.blue['6/50'];   // the same, at 50% opacity
 * colors.brand;          // follows isDark if defined as { light, dark }
 * colors.get('brand');   // same value as colors.brand, typed as plain `string`
 * ```
 */
export function useColors(): ColorsAPI {
  const { isDark } = useTheme();
  const theme = getTheme();
  // The colors depend only on (theme, isDark), so build the Proxy once per pair.
  return useMemo(() => makeColorsProxy(theme, isDark), [theme, isDark]);
}
