import { describe, it, expect, afterEach, vi } from 'vitest';

// config.ts imports darkModeStore.ts, which imports 'react-native'; the real one doesn't load in
// Node.
vi.mock('react-native', () => ({
  Appearance: { getColorScheme: () => 'light', addChangeListener: () => ({ remove: vi.fn() }) },
}));

import { resolveKbachConfig, applyKbachConfig } from './config';
import { defaultTheme, getTheme, setTheme } from './theme';

describe('resolveKbachConfig', () => {
  afterEach(() => {
    setTheme(defaultTheme);
  });

  it('compose: class strings by name, an array joined, empty ones left out, like @kbach/react', () => {
    const theme = resolveKbachConfig({ compose: { btn: ' px-4 py-2 ', card: ['p-4', 'rounded-xl'], empty: '' } });
    expect(theme.compose).toEqual({ btn: 'px-4 py-2', card: 'p-4 rounded-xl' });
  });

  it('compose under extend works too, the top-level one winning a name both have', () => {
    expect(resolveKbachConfig({ extend: { compose: { btn: ['px-4', 'py-2'] } } }).compose).toEqual({ btn: 'px-4 py-2' });
    expect(resolveKbachConfig({ compose: { btn: 'p-1' }, extend: { compose: { btn: 'p-9', link: 'underline' } } }).compose).toEqual({ btn: 'p-1', link: 'underline' });
  });

  it('extend.colors adds to the default palette without dropping it', () => {
    const theme = resolveKbachConfig({ extend: { colors: { brand: '#ff6b35' } } });
    expect(theme.colors.brand).toBe('#ff6b35');
    expect(theme.colors['blue-6']).toBe(defaultTheme.colors['blue-6']);
  });

  it('a color value can reference a built-in kbach palette color directly, with or without opacity', () => {
    const theme = resolveKbachConfig({ extend: { colors: { brand: 'orange-5', brandSoft: 'orange-5/50' } } });
    expect(theme.colors.brand).toBe(defaultTheme.colors['orange-5']);
    expect(theme.colors.brandSoft).toBe('rgba(251,146,60,0.5)');
  });

  it('a color reference with an opacity suffix resolves to an rgba() at that opacity', () => {
    const theme = resolveKbachConfig({ extend: { colors: { brand: '#ff6b35', brandSoft: 'brand/30' } } });
    expect(theme.colors.brandSoft).toBe('rgba(255,107,53,0.3)');
  });

  it('a color named on both sides of "dark" becomes a mode-aware { light, dark } entry', () => {
    const theme = resolveKbachConfig({
      extend: { colors: { surface: 'gray-2', dark: { surface: 'gray-11' } } },
    });
    expect(theme.colors.surface).toEqual({ light: defaultTheme.colors['gray-2'], dark: defaultTheme.colors['gray-11'] });
  });

  it('"dark" resolves its own opacity/alias references against itself and the palette, not the light side', () => {
    const theme = resolveKbachConfig({
      extend: {
        colors: {
          brand: '#ff6b35',
          brandSoft: 'brand/30',
          dark: { brand: '#ff8c5a', brandSoft: 'brand/30' },
        },
      },
    });
    expect(theme.colors.brand).toEqual({ light: '#ff6b35', dark: '#ff8c5a' });
    // Light's own brandSoft still resolves against light's own brand.
    expect((theme.colors.brandSoft as { light: string }).light).toBe('rgba(255,107,53,0.3)');
    // A reference inside `dark` uses dark's own `brand`.
    expect((theme.colors.brandSoft as { dark: string }).dark).toBe('rgba(255,140,90,0.3)');
  });

  it('a { light, dark } pair, as @kbach/react writes it, is a mode-aware color too', () => {
    const theme = resolveKbachConfig({
      extend: { colors: { surface: { light: '#ffffff', dark: 'gray-11' }, brand: '#ff6b35', ring: { light: 'brand/30', dark: 'brand/60' } } },
    });
    expect(theme.colors.surface).toEqual({ light: '#ffffff', dark: defaultTheme.colors['gray-11'] });
    // each side refers to the other entries' same side (brand is plain, so both sides have it)
    expect(theme.colors.ring).toEqual({ light: 'rgba(255,107,53,0.3)', dark: 'rgba(255,107,53,0.6)' });
  });

  it('a pair and a "dark" entry for the same name: the "dark" entry wins', () => {
    const theme = resolveKbachConfig({ extend: { colors: { surface: { light: '#ffffff', dark: '#000000' }, dark: { surface: '#111111' } } } });
    expect(theme.colors.surface).toEqual({ light: '#ffffff', dark: '#111111' });
  });

  it('an object that is not a pair is skipped', () => {
    const theme = resolveKbachConfig({ extend: { colors: { odd: { light: '#ffffff' } } } });
    expect(theme.colors.odd).toBeUndefined();
  });
});

describe('applyKbachConfig', () => {
  afterEach(() => {
    setTheme(defaultTheme);
  });

  it('resolves the config AND calls setTheme() with the result', () => {
    const theme = applyKbachConfig({ extend: { colors: { brand: '#ff6b35' } } });
    expect(getTheme()).toBe(theme);
    expect(getTheme().colors.brand).toBe('#ff6b35');
  });

  it('re-applying the exact same config keeps getTheme() reference-stable', () => {
    // babel-plugin.js runs applyKbachConfig() again on every Fast Refresh, with the same config.
    const config = { extend: { colors: { brand: '#ff6b35' } } };
    applyKbachConfig(config);
    const first = getTheme();
    applyKbachConfig(config);
    expect(getTheme()).toBe(first);
  });
});
