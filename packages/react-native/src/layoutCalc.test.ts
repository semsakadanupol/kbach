import { describe, it, expect } from 'vitest';
import { parsePercentRelativeCalc, parsePercentRelativeExpr, resolvePercentRelativeCalc } from './layoutCalc';

describe('parsePercentRelativeCalc', () => {
  it('parses "percent% - constant" on width', () => {
    const parsed = parsePercentRelativeCalc('w-[calc(100%_-_3rem)]');
    expect(parsed).toEqual({ property: 'width', percentCoefficient: 100, constantPx: -48 });
  });

  it('parses "constant - percent%"', () => {
    const parsed = parsePercentRelativeCalc('w-[calc(3rem_-_100%)]');
    expect(parsed).toEqual({ property: 'width', percentCoefficient: -100, constantPx: 48 });
  });

  it('returns null for a property other than width/height', () => {
    expect(parsePercentRelativeCalc('p-[calc(100%_-_3rem)]')).toBeNull();
  });

  it('combines multiple percentage terms into one coefficient (capability upgrade — used to return null)', () => {
    // 100% - 50% is a perfectly linear combination (50%), unlike the old
    // two-term-only parser which only ever understood ONE percent term.
    expect(parsePercentRelativeCalc('w-[calc(100%_-_50%)]')).toEqual({
      property: 'width',
      percentCoefficient: 50,
      constantPx: 0,
    });
  });

  it('resolves a percentage divided by a plain number (real Tailwind has no such scale, but real CSS calc() does)', () => {
    expect(parsePercentRelativeCalc('w-[calc(100%/2)]')).toEqual({
      property: 'width',
      percentCoefficient: 50,
      constantPx: 0,
    });
  });

  it('resolves a nested-parens expression mixing division and subtraction', () => {
    expect(parsePercentRelativeCalc('w-[calc((100%/2)-10px)]')).toEqual({
      property: 'width',
      percentCoefficient: 50,
      constantPx: -10,
    });
  });

  it('returns null for multiplying two percentages together (not a real CSS type)', () => {
    expect(parsePercentRelativeCalc('w-[calc(50%*50%)]')).toBeNull();
  });

  it('returns null for an unreducible constant term (viewport unit)', () => {
    expect(parsePercentRelativeCalc('w-[calc(100%_-_10vw)]')).toBeNull();
  });
});

describe('resolvePercentRelativeCalc', () => {
  it('computes "100% - 3rem" against a measured basis', () => {
    expect(resolvePercentRelativeCalc(390, { property: 'width', percentCoefficient: 100, constantPx: -48 })).toBe(342);
  });

  it('computes a negative percent coefficient ("3rem - 100%")', () => {
    expect(resolvePercentRelativeCalc(390, { property: 'width', percentCoefficient: -100, constantPx: 48 })).toBe(-342);
  });
});

// min(), max() and clamp() with a percentage resolve like calc() (`min(50%,20rem)`).
describe('parsePercentRelativeExpr — min()/max()/clamp()', () => {
  it('resolves min(percent, constant) — the parent width or a fixed cap, whichever is smaller', () => {
    const expr = parsePercentRelativeExpr('w-[min(50%,20rem)]');
    expect(expr?.property).toBe('width');
    // 50% of 500 = 250, vs a fixed 320 (20rem) — min is 250.
    expect(expr?.resolve(500)).toBe(250);
    // 50% of 1000 = 500, vs a fixed 320 — min is 320.
    expect(expr?.resolve(1000)).toBe(320);
  });

  it('resolves clamp(min, preferred%, max) using real CSS clamp semantics', () => {
    const expr = parsePercentRelativeExpr('w-[clamp(16rem,50%,32rem)]');
    expect(expr?.property).toBe('width');
    // 50% of 400 = 200, below the 256px (16rem) floor — clamps up to 256.
    expect(expr?.resolve(400)).toBe(256);
    // 50% of 800 = 400, inside [256, 512] — passes through.
    expect(expr?.resolve(800)).toBe(400);
    // 50% of 2000 = 1000, above the 512px (32rem) ceiling — clamps down to 512.
    expect(expr?.resolve(2000)).toBe(512);
  });

  it('returns null when clamp() is given the wrong number of arguments', () => {
    expect(parsePercentRelativeExpr('w-[clamp(50%,20rem)]')).toBeNull();
  });

  it('resolves an argument that mixes a percentage with arithmetic (capability upgrade — used to return null)', () => {
    const expr = parsePercentRelativeExpr('w-[min(50%_-_1rem,20rem)]');
    // 50% of 500 - 16 = 234, vs a fixed 320 (20rem) — min is 234.
    expect(expr?.resolve(500)).toBe(234);
  });
});
