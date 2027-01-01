import { describe, it, expect } from 'vitest';
import { resolveStyleJs, resolveStyleJsWithWarnings } from './resolveStyle';
import type { ThemeConfig } from '../theme';

/**
 * The same inputs and results as the Rust engine's native tests. When you change the native logic
 * in resolve_style.rs or resolvers/mod.rs, change these too.
 */

const W = 400;

function theme(overrides: Partial<ThemeConfig> = {}): ThemeConfig {
  return {
    colors: { 'blue-6': '#2563eb', 'blue-8': '#1e40af', ...overrides.colors },
    spacing: { ...overrides.spacing },
    screens: { ...overrides.screens },
    darkMode: 'attribute',
    ...overrides,
  };
}

describe('resolveStyleJs', () => {
  it('resolves layout and color utilities to a flat camelCase style object', () => {
    const style = resolveStyleJs('flex items-center bg-blue-6', theme(), 'light', false, W);
    expect(style.display).toBe('flex');
    expect(style.alignItems).toBe('center');
    expect(style.backgroundColor).toBe('#2563eb');
  });

  it('combines dark and active modifiers, requiring both to hold', () => {
    const resolves = (scheme: string, pressed: boolean) => resolveStyleJs('dark:active:flex', theme(), scheme, pressed, W);
    expect(resolves('light', false)).toEqual({});
    expect(resolves('dark', false)).toEqual({});
    expect(resolves('light', true)).toEqual({});
    expect(resolves('dark', true).display).toBe('flex');
  });

  it('applies the dark modifier only when scheme is dark', () => {
    const t = theme();
    expect(resolveStyleJs('dark:bg-blue-8', t, 'light', false, W)).toEqual({});
    expect(resolveStyleJs('dark:bg-blue-8', t, 'dark', false, W).backgroundColor).toBe('#1e40af');
  });

  it('a plain class naming a mode-aware color resolves to the current scheme\'s side', () => {
    // A mode-aware color from kbach.config.js's `dark` block.
    const t = theme({ colors: { surface: { light: '#f9fafb', dark: '#111827' } } });
    expect(resolveStyleJs('bg-surface', t, 'light', false, W).backgroundColor).toBe('#f9fafb');
    expect(resolveStyleJs('bg-surface', t, 'dark', false, W).backgroundColor).toBe('#111827');
  });

  it('an inline opacity suffix works on a mode-aware color too', () => {
    // The opacity must be split off before looking up the color.
    const t = theme({ colors: { surface: { light: '#f9fafb', dark: '#111827' } } });
    expect(resolveStyleJs('bg-surface/50', t, 'light', false, W).backgroundColor).toBe('rgba(249,250,251,0.5)');
    expect(resolveStyleJs('bg-surface/50', t, 'dark', false, W).backgroundColor).toBe('rgba(17,24,39,0.5)');
  });

  it('falls back to the spacing formula (n * 4) for quarter-steps missing from the theme table', () => {
    // No spacing table: steps come from the formula, n × 4px.
    const t = theme();
    expect(resolveStyleJs('p-0.25', t, 'light', false, W).padding).toBe(1);
    expect(resolveStyleJs('p-1.75', t, 'light', false, W).padding).toBe(7);
    expect(resolveStyleJs('m-2.25', t, 'light', false, W).margin).toBe(9);
  });

  it('applies a responsive modifier only once the width reaches its breakpoint', () => {
    const t = theme({ screens: { sm: 640 } });
    expect(resolveStyleJs('bg-blue-6 sm:bg-blue-8', t, 'light', false, 400).backgroundColor).toBe('#2563eb');
    // Real Tailwind's min-width semantics: AT the breakpoint counts as reached.
    expect(resolveStyleJs('bg-blue-6 sm:bg-blue-8', t, 'light', false, 640).backgroundColor).toBe('#1e40af');
    expect(resolveStyleJs('bg-blue-6 sm:bg-blue-8', t, 'light', false, 800).backgroundColor).toBe('#1e40af');
  });

  it('never resolves a screen name with no matching theme entry', () => {
    expect(resolveStyleJs('sm:flex', theme(), 'light', false, 10_000)).toEqual({});
  });

  it('never resolves an arbitrary breakpoint with an unreducible unit', () => {
    // Percentages/viewport units have no live layout to resolve against at
    // the point a modifier's state is decided on native.
    expect(resolveStyleJs('bg-blue-6 min-[50vw]:bg-blue-8', theme(), 'light', false, 900).backgroundColor).toBe(
      '#2563eb',
    );
  });

  it('a dark variant overrides a plain class for the same property regardless of source order', () => {
    const t = theme();
    // Both orders give blue-8 in dark mode: the more specific class wins, not the last one.
    for (const order of ['bg-blue-6 dark:bg-blue-8', 'dark:bg-blue-8 bg-blue-6']) {
      expect(resolveStyleJs(order, t, 'dark', false, W).backgroundColor).toBe('#1e40af');
      expect(resolveStyleJs(order, t, 'light', false, W).backgroundColor).toBe('#2563eb');
    }
  });

  it('two equal-specificity classes still resolve by source order', () => {
    const t = theme();
    expect(resolveStyleJs('bg-blue-6 bg-blue-8', t, 'light', false, W).backgroundColor).toBe('#1e40af');
    expect(resolveStyleJs('bg-blue-8 bg-blue-6', t, 'light', false, W).backgroundColor).toBe('#2563eb');
    expect(resolveStyleJs('dark:bg-blue-6 dark:bg-blue-8', t, 'dark', false, W).backgroundColor).toBe('#1e40af');
  });

  it('the _kbon state-hold marker counts toward specificity like dark: does', () => {
    const t = theme();
    // stateVariants.ts substitutes _kbon: for a satisfied hover:/focus:/aria-*.
    for (const order of ['_kbon:bg-blue-8 bg-blue-6', 'bg-blue-6 _kbon:bg-blue-8']) {
      expect(resolveStyleJs(order, t, 'light', false, W).backgroundColor).toBe('#1e40af');
    }
  });

  it('resolves shadow into discrete RN properties with a nested shadowOffset', () => {
    const style = resolveStyleJs('shadow-lg', theme(), 'light', false, W);
    expect(style.shadowColor).toBe('#000000');
    expect(style.shadowOpacity).toBe(0.1);
    expect(style.shadowRadius).toBe(15);
    expect(style.elevation).toBe(8);
    expect(style.shadowOffset).toEqual({ width: 0, height: 10 });
    expect(style.shadowOffsetX).toBeUndefined();
    expect(style.shadowOffsetY).toBeUndefined();
  });

  it('resolves a theme-configured font-family to a single stripped name', () => {
    const t = theme({ fontFamily: { sans: 'Inter, sans-serif', display: '"Cal Sans", sans-serif' } });
    expect(resolveStyleJs('font-sans', t, 'light', false, W).fontFamily).toBe('Inter');
    expect(resolveStyleJs('font-display', t, 'light', false, W).fontFamily).toBe('Cal Sans');
    expect(resolveStyleJs('font-[Georgia]', t, 'light', false, W).fontFamily).toBe('Georgia');
    // font-weight still takes priority over any theme-configured family name.
    expect(resolveStyleJs('font-bold', t, 'light', false, W).fontWeight).toBe('700');
  });

  it('resolves aspect ratios to a number, not a CSS ratio string (Fabric prop parser)', () => {
    expect(resolveStyleJs('aspect-[3/4]', theme(), 'light', false, W).aspectRatio).toBe(0.75);
    expect(resolveStyleJs('aspect-square', theme(), 'light', false, W).aspectRatio).toBe(1);
    expect(resolveStyleJs('aspect-video', theme(), 'light', false, W).aspectRatio).toBeCloseTo(16 / 9);
    expect(resolveStyleJs('aspect-[16/10]', theme(), 'light', false, W).aspectRatio).toBe(1.6);
    // aspect-auto has no numeric form — dropped, aspectRatio left unset.
    expect(resolveStyleJs('aspect-auto', theme(), 'light', false, W).aspectRatio).toBeUndefined();
  });

  it('passes `auto` through for margin/width instead of dropping it', () => {
    // `mx-auto` -> real RN auto margins.
    const mx = resolveStyleJsWithWarnings('mx-auto', theme(), 'light', false, W);
    expect(mx.style.marginLeft).toBe('auto');
    expect(mx.style.marginRight).toBe('auto');
    expect(mx.warnings).toEqual([]);
    expect(resolveStyleJs('w-auto', theme(), 'light', false, W).width).toBe('auto');
    expect(resolveStyleJs('mt-auto', theme(), 'light', false, W).marginTop).toBe('auto');
  });

  it('assembles stacked transform utilities into one canonically-ordered RN array', () => {
    // Written out of order on purpose: the result follows TRANSFORM_OP_ORDER.
    const style = resolveStyleJs('scale-x-75 rotate-45 translate-x-4', theme(), 'light', false, W);
    expect(style.transform).toEqual([{ translateX: 16 }, { rotate: '45deg' }, { scaleX: 0.75 }]);
  });

  it('a later utility overwrites an earlier one on the same transform op', () => {
    const style = resolveStyleJs('scale-x-75 scale-x-50', theme(), 'light', false, W);
    expect(style.transform).toEqual([{ scaleX: 0.5 }]);
  });

  it('transform-none clears any transform ops written before it but not after', () => {
    expect(resolveStyleJs('scale-150 transform-none', theme(), 'light', false, W).transform).toBeUndefined();
    expect(resolveStyleJs('transform-none scale-150', theme(), 'light', false, W).transform).toEqual([
      { scaleX: 1.5 },
      { scaleY: 1.5 },
    ]);
  });

  it('resolves translate-x/y fractions to a percentage (the left-1/2 -translate-x-1/2 centering trick)', () => {
    // Fractions work on translate (`left-1/2 -translate-x-1/2` centering).
    expect(resolveStyleJs('translate-x-1/2', theme(), 'light', false, W).transform).toEqual([{ translateX: '50%' }]);
    expect(resolveStyleJs('-translate-x-1/2', theme(), 'light', false, W).transform).toEqual([{ translateX: '-50%' }]);
    expect(resolveStyleJs('translate-y-1/2', theme(), 'light', false, W).transform).toEqual([{ translateY: '50%' }]);
  });

  it('resolves an arbitrary hex border/outline value to color, not width', () => {
    // An arbitrary border value can be a color, not only a width.
    const t = theme();
    expect(resolveStyleJs('border-[#050505]', t, 'light', false, W).borderColor).toBe('#050505');
    expect(resolveStyleJs('border-[#050505]', t, 'light', false, W).borderWidth).toBeUndefined();
    expect(resolveStyleJs('border-t-[#050505]', t, 'light', false, W).borderTopColor).toBe('#050505');
    expect(resolveStyleJs('outline-[#050505]', t, 'light', false, W).outlineColor).toBe('#050505');

    // An arbitrary length still resolves to width, unaffected (RN wants a
    // bare number for a px-suffixed value, same as every other length prop).
    expect(resolveStyleJs('border-[3px]', t, 'light', false, W).borderWidth).toBe(3);
    expect(resolveStyleJs('outline-[3px]', t, 'light', false, W).outlineWidth).toBe(3);
  });

  it('resolves a constant-only arbitrary calc() to a plain number', () => {
    expect(resolveStyleJs('p-[calc(16px+8px)]', theme(), 'light', false, W).padding).toBe(24);
  });

  it('drops an unreducible percentage-relative calc() and returns a warning', () => {
    const { style, warnings } = resolveStyleJsWithWarnings('w-[calc(50%-0.5rem)]', theme(), 'light', false, W);
    expect(style.width).toBeUndefined();
    expect(warnings).toHaveLength(1);
    // normalizeMathWhitespace (parser.ts) inserts the CSS-mandated spacing
    // around the binary "-" before this ever reaches here.
    expect(warnings[0]).toContain('calc(50% - 0.5rem)');
    expect(warnings[0]).toContain('width');
  });

  it('an embedded quote in an arbitrary value does not break the warning message', () => {
    // A `"` in an arbitrary value must not reach the warning as is.
    const { style, warnings } = resolveStyleJsWithWarnings('p-[10px"oops]', theme(), 'light', false, W);
    expect(style.padding).toBeUndefined();
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain(`10px'oops`);
    expect(warnings[0]).not.toContain(`10px"oops`);
  });
});
