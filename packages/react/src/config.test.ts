import { describe, it, expect, afterEach } from 'vitest';
import { resolveKbachConfig, applyKbachConfig } from './config';
import { defaultTheme, getTheme, setTheme } from './theme';
import { setGlobalThemeMode, _resetForTests as _resetDarkModeForTests } from './darkModeStore';

describe('resolveKbachConfig', () => {
  afterEach(() => {
    setTheme(defaultTheme);
  });

  // Custom keyframes, as asked for in July 2026 (lost in the move to the Rust engine, restored): the
  // object form is written as the CSS text the engine reads; a string is kept as written.
  it('extend.keyframes and extend.animation: steps as objects or CSS text, for animate-<name>', () => {
    const theme = resolveKbachConfig({
      extend: {
        keyframes: {
          wiggle: { '0%, 100%': { transform: 'rotate(-3deg)', animationTimingFunction: 'ease-in' }, '50%': { transform: 'rotate(3deg)', opacity: 0.5 } },
          glow: '  from { --glow: 0 } to { --glow: 1 }  ',
          vars: { to: { '--kb-x': '1px' } },
        },
        animation: { wiggle: 'wiggle 1s ease-in-out infinite' },
      },
    });
    expect(theme.keyframes).toEqual({
      wiggle: '0%, 100% { transform: rotate(-3deg); animation-timing-function: ease-in } 50% { transform: rotate(3deg); opacity: 0.5 }',
      glow: 'from { --glow: 0 } to { --glow: 1 }',
      vars: 'to { --kb-x: 1px }',
    });
    expect(theme.animation).toEqual({ wiggle: 'wiggle 1s ease-in-out infinite' });
    // nothing changes for a config without them
    expect(resolveKbachConfig({}).keyframes).toBeUndefined();
  });

  it('compose: class strings by name, an array joined, empty ones left out (2026-11-29)', () => {
    const theme = resolveKbachConfig({ compose: { btn: '  px-4 py-2 ', card: ['p-4', 'rounded-xl'], empty: '', ' ': 'p-1' } });
    expect(theme.compose).toEqual({ btn: 'px-4 py-2', card: 'p-4 rounded-xl' });
    expect(resolveKbachConfig({}).compose).toBeUndefined();
  });

  it('compose under extend works too, the top-level one winning a name both have', () => {
    // where a kbach.config.js written for 1.1.1-beta.1 put it, and it was silently ignored
    expect(resolveKbachConfig({ extend: { compose: { btn: ['px-4', 'py-2'] } } }).compose).toEqual({ btn: 'px-4 py-2' });
    expect(resolveKbachConfig({ compose: { btn: 'p-1', card: 'p-4' }, extend: { compose: { btn: 'p-9', link: 'underline' } } }).compose).toEqual({
      btn: 'p-1',
      card: 'p-4',
      link: 'underline',
    });
  });

  it('returns defaultTheme unchanged for an empty config', () => {
    expect(resolveKbachConfig({})).toEqual(defaultTheme);
  });

  it('extend.colors adds to the default palette without dropping it', () => {
    const theme = resolveKbachConfig({ extend: { colors: { brand: '#ff6b35' } } });
    expect(theme.colors.brand).toBe('#ff6b35');
    expect(theme.colors['blue-6']).toBe(defaultTheme.colors['blue-6']); // defaults still present
  });

  it('theme.colors REPLACES the default palette entirely', () => {
    const theme = resolveKbachConfig({ theme: { colors: { brand: '#ff6b35' } } });
    expect(theme.colors).toEqual({ brand: '#ff6b35' });
  });

  it('extend.spacing/screens merge additively', () => {
    const theme = resolveKbachConfig({ extend: { spacing: { '128': 512 }, screens: { '3xl': 1920 } } });
    expect(theme.spacing['128']).toBe(512);
    expect(theme.spacing['4']).toBe(defaultTheme.spacing['4']);
    expect(theme.screens['3xl']).toBe(1920);
    expect(theme.screens.sm).toBe(defaultTheme.screens.sm);
  });

  it('darkMode overrides the strategy', () => {
    expect(resolveKbachConfig({ darkMode: 'class' }).darkMode).toBe('class');
    expect(resolveKbachConfig({}).darkMode).toBe(defaultTheme.darkMode);
  });

  it('extend.fontFamily adds a new name without dropping the defaults', () => {
    const theme = resolveKbachConfig({ extend: { fontFamily: { display: '"Cal Sans", sans-serif' } } });
    expect(theme.fontFamily?.display).toBe('"Cal Sans", sans-serif');
    expect(theme.fontFamily?.sans).toBe(defaultTheme.fontFamily?.sans);
  });

  it('extend.fontFamily can override one of the three default names', () => {
    const theme = resolveKbachConfig({ extend: { fontFamily: { sans: 'Inter, sans-serif' } } });
    expect(theme.fontFamily?.sans).toBe('Inter, sans-serif');
    expect(theme.fontFamily?.mono).toBe(defaultTheme.fontFamily?.mono);
  });

  it('theme.fontFamily REPLACES the default font stacks entirely', () => {
    const theme = resolveKbachConfig({ theme: { fontFamily: { sans: 'Inter, sans-serif' } } });
    expect(theme.fontFamily).toEqual({ sans: 'Inter, sans-serif' });
  });

  it('extend.container merges center/padding on top of the (empty-by-default) container config', () => {
    const theme = resolveKbachConfig({ extend: { container: { center: true, padding: '2rem' } } });
    expect(theme.container).toEqual({ center: true, padding: '2rem' });
  });

  it('container is empty by default, matching real Tailwind\'s own defaults', () => {
    expect(resolveKbachConfig({}).container).toEqual({});
  });

  it('a color value that references another color name resolves to that color, not a literal string', () => {
    const theme = resolveKbachConfig({ extend: { colors: { brand: 'blue-6' } } });
    expect(theme.colors.brand).toBe(defaultTheme.colors['blue-6']);
  });

  it('a color value can reference a built-in kbach palette color directly, with or without opacity', () => {
    // The 26-family default palette is already IN theme.colors by the time
    // extend.colors resolves (resolveKbachConfig merges defaultTheme first)
    // — so a reference doesn't need to be declared earlier in the SAME
    // extend.colors object the way a custom alias does; every default
    // palette name is already available to reference from the start.
    const theme = resolveKbachConfig({ extend: { colors: { brand: 'orange-5', brandSoft: 'orange-5/50' } } });
    expect(theme.colors.brand).toBe(defaultTheme.colors['orange-5']);
    expect(theme.colors.brandSoft).toBe('rgba(251,146,60,0.5)');
  });

  it('a color reference with an opacity suffix resolves to an rgba() at that opacity', () => {
    const theme = resolveKbachConfig({ extend: { colors: { brand: '#ff6b35', brandSoft: 'brand/30' } } });
    expect(theme.colors.brandSoft).toBe('rgba(255,107,53,0.3)');
  });

  it('an opacity alias chain resolves correctly when declared in dependency order', () => {
    const theme = resolveKbachConfig({
      extend: { colors: { brand: '#ff6b35', brandSoft: 'brand/50', brandSofter: 'brandSoft/50' } },
    });
    // brandSoft is itself an rgba() string by the time brandSofter resolves
    // against it — applyOpacityToHex only decomposes real hex, so a
    // reference to an ALREADY-rgba'd alias just passes through unchanged
    // rather than double-applying opacity incorrectly.
    expect(theme.colors.brandSoft).toBe('rgba(255,107,53,0.5)');
  });

  it('a mode-aware color reference resolves both sides at the given opacity', () => {
    const theme = resolveKbachConfig({
      extend: {
        colors: {
          surface: { light: '#f9fafb', dark: '#111827' },
          surfaceSoft: 'surface/50',
        },
      },
    });
    expect(theme.colors.surfaceSoft).toEqual({ light: 'rgba(249,250,251,0.5)', dark: 'rgba(17,24,39,0.5)' });
  });

  it('a string that does not match any known color name is treated as a literal CSS value', () => {
    const theme = resolveKbachConfig({ extend: { colors: { accent: 'red' } } });
    expect(theme.colors.accent).toBe('red');
  });

  it('a mode-aware color object passes through unchanged (no aliasing on an object value)', () => {
    const theme = resolveKbachConfig({ extend: { colors: { surface: { light: '#fff', dark: '#000' } } } });
    expect(theme.colors.surface).toEqual({ light: '#fff', dark: '#000' });
  });

  it('a color named on both sides of the grouped "dark" block becomes a mode-aware { light, dark } entry', () => {
    const theme = resolveKbachConfig({
      extend: { colors: { surface: 'gray-2', dark: { surface: 'gray-11' } } },
    });
    expect(theme.colors.surface).toEqual({ light: defaultTheme.colors['gray-2'], dark: defaultTheme.colors['gray-11'] });
  });

  it('a color named only outside the grouped "dark" block stays a plain, mode-independent string', () => {
    const theme = resolveKbachConfig({
      extend: { colors: { brand: '#ff6b35', surface: 'gray-2', dark: { surface: 'gray-11' } } },
    });
    expect(theme.colors.brand).toBe('#ff6b35');
  });

  it('a color named only under the grouped "dark" block (no matching light value) is skipped entirely', () => {
    const theme = resolveKbachConfig({ extend: { colors: { dark: { onlyDark: 'gray-11' } } } });
    expect(theme.colors.onlyDark).toBeUndefined();
  });

  it('the grouped "dark" block does not touch a color already written as its own { light, dark } pair', () => {
    const theme = resolveKbachConfig({
      extend: { colors: { surface: { light: '#fff', dark: '#000' }, dark: { surface: 'gray-11' } } },
    });
    expect(theme.colors.surface).toEqual({ light: '#fff', dark: '#000' });
  });

  // Regression: a reference inside a per-color pair was passed through as
  // the bare name, so bg-surface compiled to "background-color: gray-2".
  it('resolves palette and custom-color references inside a per-color { light, dark } pair', () => {
    const theme = resolveKbachConfig({
      extend: { colors: { brand: { light: '#ff6b35', dark: '#ff8c5a' }, tile: { light: 'gray-2', dark: 'gray-11/50' }, accent: { light: 'brand', dark: 'brand/30' } } },
    });
    expect(theme.colors.tile).toEqual({ light: defaultTheme.colors['gray-2'], dark: 'rgba(3,7,18,0.5)' });
    // a side referencing another pair takes that pair's own side
    expect(theme.colors.accent).toEqual({ light: '#ff6b35', dark: 'rgba(255,140,90,0.3)' });
  });

  it('the grouped "dark" block resolves its own opacity/alias references against itself and the palette, not the light side', () => {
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
    expect((theme.colors.brandSoft as { light: string }).light).toBe('rgba(255,107,53,0.3)');
    // brandSoft's "brand" reference INSIDE the dark block resolves to the
    // dark block's OWN "#ff8c5a", not the light side's "#ff6b35".
    expect((theme.colors.brandSoft as { dark: string }).dark).toBe('rgba(255,140,90,0.3)');
  });
});

describe('applyKbachConfig', () => {
  afterEach(() => {
    setTheme(defaultTheme);
    _resetDarkModeForTests();
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.classList.remove('dark', 'light');
  });

  it('resolves the config AND calls setTheme() with the result', () => {
    const theme = applyKbachConfig({ extend: { colors: { brand: '#ff6b35' } } });
    expect(getTheme()).toBe(theme);
    expect(getTheme().colors.brand).toBe('#ff6b35');
  });

  it('re-syncs the DOM to the current dark state under the newly configured strategy', () => {
    // Regression: reproduces a real bug found via a headless-browser check
    // (system dark, darkMode:'attribute' via applyKbachConfig) — isDark
    // becomes true here while the active strategy is still the default
    // ('media', no DOM write needed), so nothing has ever written
    // `data-theme` yet.
    setGlobalThemeMode('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBeNull();

    // setTheme() alone (which is all applyKbachConfig used to call) has NO
    // DOM side effect — switching strategy here must not leave `isDark`'s
    // already-true value stranded, unreflected in the DOM, until some LATER
    // unrelated dark-mode event happens to fire one.
    applyKbachConfig({ darkMode: 'attribute' });
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  });
});
