import { describe, it, expect } from 'vitest';
import { parseClass, ARBITRARY_PROPERTY_SENTINEL } from './parser';

/** Mirrors parser.rs's own test suite — see that file for the Rust originals. */
describe('parseClass', () => {
  it('parses a chained modifier', () => {
    const p = parseClass('dark:hover:bg-blue-6');
    expect(p.modifiers).toEqual(['dark', 'hover']);
    expect(p.utility).toBe('bg');
  });

  it('parses a standalone utility with no value', () => {
    const p = parseClass('flex');
    expect(p.utility).toBe('flex');
    expect(p.value).toBeNull();
  });

  it('disambiguates gap-x from gap', () => {
    expect(parseClass('gap-x-4').utility).toBe('gap-x');
    expect(parseClass('gap-x-4').value).toBe('4');
    expect(parseClass('gap-4').utility).toBe('gap');
  });

  it('parses a safe arbitrary value', () => {
    const p = parseClass('bg-[#6366f1]');
    expect(p.utility).toBe('bg');
    expect(p.value).toBe('#6366f1');
    expect(p.isArbitrary).toBe(true);
  });

  it('converts underscores to spaces in multi-part arbitrary values', () => {
    const p = parseClass('shadow-[0_4px_6px_red]');
    expect(p.utility).toBe('shadow');
    expect(p.value).toBe('0 4px 6px red');
    expect(p.isArbitrary).toBe(true);
    expect(p.original).toBe('shadow-[0_4px_6px_red]');
  });

  it('rejects an unsafe arbitrary value containing a brace', () => {
    const p = parseClass('bg-[{evil:1}]');
    expect(p.value).toBeNull();
    expect(p.isArbitrary).toBe(false);
  });

  it('parses an important prefix after modifiers', () => {
    const p = parseClass('hover:!bg-blue-6');
    expect(p.modifiers).toEqual(['hover']);
    expect(p.utility).toBe('bg');
    expect(p.value).toBe('blue-6');
    expect(p.important).toBe(true);
    expect(p.original).toBe('hover:!bg-blue-6');
  });

  it('does not split a colon nested inside a modifier bracket', () => {
    const p = parseClass('has-[a:hover]:bg-red-6');
    expect(p.modifiers).toEqual(['has-[a:hover]']);
    expect(p.utility).toBe('bg');
    expect(p.value).toBe('red-6');
  });

  it('still splits normally when multiple real modifiers are chained with a bracket modifier', () => {
    const p = parseClass('dark:has-[a:hover]:hover:bg-red-6');
    expect(p.modifiers).toEqual(['dark', 'has-[a:hover]', 'hover']);
    expect(p.utility).toBe('bg');
    expect(p.value).toBe('red-6');
  });

  it('parses an arbitrary property', () => {
    const p = parseClass('[mask-type:luminance]');
    expect(p.utility).toBe(ARBITRARY_PROPERTY_SENTINEL);
    expect(p.value).toBe('mask-type:luminance');
    expect(p.isArbitrary).toBe(true);
    expect(p.modifiers).toEqual([]);
  });

  it('rejects an arbitrary property with no colon or an empty side', () => {
    expect(parseClass('[luminance]').utility).not.toBe(ARBITRARY_PROPERTY_SENTINEL);
    expect(parseClass('[:luminance]').utility).not.toBe(ARBITRARY_PROPERTY_SENTINEL);
    expect(parseClass('[mask-type:]').utility).not.toBe(ARBITRARY_PROPERTY_SENTINEL);
  });

  it('parses a leading negative sign', () => {
    const p = parseClass('-mt-4');
    expect(p.utility).toBe('mt');
    expect(p.value).toBe('4');
    expect(p.negative).toBe(true);
    expect(p.isArbitrary).toBe(false);
    expect(p.original).toBe('-mt-4');
  });

  describe('normalizeMathWhitespace (via parseClass)', () => {
    it('normalizes a binary minus/plus with no surrounding whitespace', () => {
      expect(parseClass('w-[calc(100%-10px)]').value).toBe('calc(100% - 10px)');
      expect(parseClass('w-[calc(100%+10px)]').value).toBe('calc(100% + 10px)');
    });

    it('preserves a leading unary minus instead of spacing it out', () => {
      expect(parseClass('w-[calc(-10px+5%)]').value).toBe('calc(-10px + 5%)');
    });

    it('treats a sign right after a closing paren as binary, but after ( or , as unary', () => {
      expect(parseClass('w-[calc((100%/2)-10px)]').value).toBe('calc((100%/2) - 10px)');
      expect(parseClass('w-[min(-10px,5px)]').value).toBe('min(-10px, 5px)');
    });

    it('handles nested parens and multiple operators together', () => {
      expect(parseClass('w-[calc((100%/2)-10px+1rem)]').value).toBe('calc((100%/2) - 10px + 1rem)');
    });

    it('keeps a hyphen inside a word, such as an env() name, as Rust does', () => {
      expect(parseClass('pb-[max(1rem,env(safe-area-inset-bottom))]').value).toBe('max(1rem, env(safe-area-inset-bottom))');
      expect(parseClass('h-[calc(100vh-env(safe-area-inset-top)-2px)]').value).toBe('calc(100vh - env(safe-area-inset-top) - 2px)');
      expect(parseClass('w-[calc(1rem-2px)]').value).toBe('calc(1rem - 2px)');
    });

    it('copies var() calls through untouched, including an internal hyphen', () => {
      // The "-" in "--sidebar-width" is not an operator.
      expect(parseClass('w-[calc(var(--sidebar-width)-1rem)]').value).toBe('calc(var(--sidebar-width) - 1rem)');
    });
  });
});
