import { describe, it, expect } from 'vitest';
import { describeToken } from './engine';
import { parseColorFromText } from './colorValue';

/** The color provider's real path: the engine's actual CSS, not a hand-written string. */
describe('describeToken + parseColorFromText (color provider\'s real path)', () => {
  it('resolves a plain named color to a usable RGBA', () => {
    expect(parseColorFromText(describeToken('bg-blue-6')!)).toEqual({ r: 59, g: 130, b: 246, a: 1 });
  });

  it('resolves an explicit-opacity color to a usable RGBA with the real alpha', () => {
    expect(parseColorFromText(describeToken('bg-blue-6/50')!)).toEqual({ r: 59, g: 130, b: 246, a: 0.5 });
  });

  it('resolves an arbitrary hex color', () => {
    expect(parseColorFromText(describeToken('text-[#dddfff]')!)).toEqual({ r: 221, g: 223, b: 255, a: 1 });
  });
});
