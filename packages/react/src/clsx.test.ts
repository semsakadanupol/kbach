import { describe, it, expect } from 'vitest';
import { clsx } from './clsx';

describe('clsx', () => {
  it('mixes strings, objects, and arrays in one call', () => {
    expect(clsx('base', ['px-4', { 'bg-blue-6': true }], { 'opacity-50': false })).toBe('base px-4 bg-blue-6');
  });

  it('stringifies numbers and bigints, but drops the number 0', () => {
    expect(clsx(0, 1, 2n)).toBe('1 2');
  });

  it('only counts a dictionary key with its OWN property, not an inherited one', () => {
    const proto = { inherited: true };
    const dict = Object.create(proto) as Record<string, boolean>;
    dict.own = true;
    expect(clsx(dict)).toBe('own');
  });
});
