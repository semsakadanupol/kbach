import { describe, it, expect } from 'vitest';
import { BASE_RESET, buildResetCSS } from './reset';

describe('reset', () => {
  it('makes elements borderless and border-box by default', () => {
    expect(BASE_RESET).toContain('box-sizing: border-box');
    expect(BASE_RESET).toContain('border-width: 0');
  });

  it('strips native chrome from buttons and text-like inputs, but not checkbox/radio/select', () => {
    expect(BASE_RESET).toContain("input:where(:not([type='checkbox']):not([type='radio']):not([type='range'])), textarea");
    expect(BASE_RESET).toContain('button { appearance: none');
    expect(BASE_RESET).not.toContain("input[type='checkbox'] { appearance: none");
    expect(BASE_RESET).toContain("input[type='checkbox'], input[type='radio'], input[type='range']");
    expect(BASE_RESET).toContain('select { margin: 0; font: inherit');
  });

  it('wraps the checkbox/radio/range accent-color reset in :where() so an accent-* utility can override it', () => {
    // `input[type='range']` outweighs one class, so the reset wrapped in :where() lets `accent-*`
    // win.
    expect(BASE_RESET).toContain(":where(input[type='checkbox'], input[type='radio'], input[type='range'])");
  });
});

describe('buildResetCSS', () => {
  it('returns the full, unpruned reset when usedTags is undefined', () => {
    expect(buildResetCSS(undefined)).toBe(BASE_RESET);
  });

  it('always includes the universal box-sizing and body rules, even with no tags used', () => {
    const css = buildResetCSS(new Set());
    expect(css).toContain('box-sizing: border-box');
    expect(css).toContain('body { margin: 0; padding: 0; }');
  });

  it('includes only the anchor reset when only <a> is used', () => {
    const css = buildResetCSS(new Set(['a']));
    expect(css).toContain('a { color: inherit; text-decoration: none; }');
    expect(css).not.toContain('button { appearance: none');
    expect(css).not.toContain("select { margin: 0");
  });
});
