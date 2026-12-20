// See ThemeProvider.tsx's own doc comment on this directive — this file
// calls useTheme() internally, so it's a hook too.
'use client';

import { useMemo } from 'react';
import { getTheme } from './theme';
import type { ColorEntry, ThemeConfig } from './theme';
import { useTheme } from './useTheme';
import { ensureColorVariablesInjected, parseHexRgb } from './colorVariables';

export interface ColorScale {
  /** `colors.blue[6]` -> raw value */
  readonly [shade: number]: string;
  /** `colors.blue['6/50']` -> shade 6 at 50% opacity */
  readonly [key: string]: string;
}

// An intersection: an interface's members must fit its own index signature, which `alpha` doesn't.
export type ColorsAPI = {
  /** `colors.white`, `colors.blue` (a shade family), `colors.surface`, ... */
  readonly [name: string]: string | ColorScale;
} & {
  /** Applies an opacity (0–100) to a hex, `rgb()`/`rgba()`, or `rgb(var(--kb-color-x))` color. */
  readonly alpha: (color: string, opacity?: number) => string;
  /**
   * The same as `colors.brand`, typed as `string`, for where a plain string is needed. Other keys
   * are `string | ColorScale`, since a name might be a color or a shade family. An unknown name
   * comes back as it is.
   */
  readonly get: (name: string) => string;
};

function applyOpacity(color: string, opacity: number): string {
  const a = Math.max(0, Math.min(1, opacity / 100));
  const varMatch = /^rgb\(var\((--[\w-]+)\)\)$/.exec(color);
  if (varMatch) return `rgba(var(${varMatch[1]}), ${a})`;
  if (color.startsWith('#')) {
    const rgb = parseHexRgb(color);
    return rgb ? `rgba(${rgb.join(',')},${a})` : color;
  }
  if (color.startsWith('rgb(')) return color.replace('rgb(', 'rgba(').replace(')', `,${a})`);
  if (color.startsWith('rgba(')) return color.replace(/,\s*[\d.]+\)$/, `,${a})`);
  return color;
}

/**
 * One color as a CSS value. A light/dark pair with a CSS variable comes back as
 * `rgb(var(--kb-color-name))`, which follows the mode with no re-render; other pairs resolve from
 * `isDark`.
 */
function resolveEntry(name: string, entry: ColorEntry, isDark: boolean): string {
  if (typeof entry === 'string') return entry;
  const light = parseHexRgb(entry.light);
  const dark = parseHexRgb(entry.dark);
  if (light && dark) return `rgb(var(--kb-color-${name}))`;
  return isDark ? entry.dark : entry.light;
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
    const value = resolveEntry(name, entry, isDark);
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
      // A flat name ("surface", "surface/50") resolves directly; anything else is a shade family
      // ("blue") with its own proxy.
      const direct = resolveNamed(key);
      if (direct !== undefined) return direct;
      if (!cache.has(key)) cache.set(key, makeFamilyProxy(key));
      return cache.get(key)!;
    },
  });
}

/**
 * Theme colors as values, for where a className won't do: an SVG `fill`, a canvas, a chart.
 * `colors.blue[6]` looks up `blue-6`. Any color can be a plain value or a `{ light, dark }` pair.
 *
 * ```ts
 * const colors = useColors();
 * colors.blue[6];         // "#3b82f6", the same in both modes
 * colors.blue['6/50'];    // the same, at 50% opacity
 * colors.surface;         // "rgb(var(--kb-color-surface))" if it's { light, dark }
 * colors.alpha(colors.surface, 50); // "rgba(var(--kb-color-surface), 0.5)"
 * colors.get('surface');  // the same as colors.surface, typed as string
 * ```
 */
export function useColors(): ColorsAPI {
  const { isDark } = useTheme();
  const theme = getTheme();
  ensureColorVariablesInjected(theme);
  // Memoized: the colors depend only on the theme and the mode.
  return useMemo(() => makeColorsProxy(theme, isDark), [theme, isDark]);
}
