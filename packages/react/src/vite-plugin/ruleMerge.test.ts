// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { mergeAdjacentRules, parseRule } from './ruleMerge';
import { formatKbachCSS } from './format';
import { generateCssForToken } from './wasmNode';
import { resolveKbachConfig } from '../config';

describe('mergeAdjacentRules', () => {
  it('merges neighbouring rules for the same selector, declarations in order', () => {
    expect(mergeAdjacentRules(['.btn { display: flex }', '.btn { gap: 8px }', '.btn { padding: 4px; margin: 0 }'])).toEqual([
      '.btn { display: flex; gap: 8px; padding: 4px; margin: 0 }',
    ]);
  });

  it('never merges across another rule, so the cascade stays the same', () => {
    const rules = ['.a { color: red }', '.b { color: blue }', '.a { color: green }'];
    expect(mergeAdjacentRules(rules)).toEqual(rules);
  });

  it('merges inside the same wrapper, and puts neighbouring rules under one wrapper', () => {
    expect(
      mergeAdjacentRules([
        '@media (hover: hover) { .btn:hover { color: red } }',
        '@media (hover: hover) { .btn:hover { scale: 1.05 } }',
        '@media (hover: hover) { .link:hover { text-decoration-line: underline } }',
        '.x { top: 0 }',
        '@media (hover: hover) { .y:hover { top: 1px } }',
      ]),
    ).toEqual([
      '@media (hover: hover) { .btn:hover { color: red; scale: 1.05 } .link:hover { text-decoration-line: underline } }',
      '.x { top: 0 }',
      '@media (hover: hover) { .y:hover { top: 1px } }',
    ]);
  });

  it('keeps different wrappers, nested wrappers and repeated properties apart as they are', () => {
    expect(
      mergeAdjacentRules([
        '@media (hover: hover) { .a:hover { top: 0 } }',
        '@supports (display: grid) { @media (hover: hover) { .a:hover { top: 1px } } }',
        '@supports (display: grid) { @media (hover: hover) { .a:hover { left: 1px } } }',
        '.f { display: -webkit-box }',
        '.f { display: flex }',
      ]),
    ).toEqual([
      '@media (hover: hover) { .a:hover { top: 0 } }',
      '@supports (display: grid) { @media (hover: hover) { .a:hover { top: 1px; left: 1px } } }',
      '.f { display: -webkit-box; display: flex }',
    ]);
  });

  it('passes through what it can’t read as one rule (keyframes) and ends a run there', () => {
    const rules = ['.a { top: 0 }', '@keyframes spin { from { rotate: 0deg } to { rotate: 360deg } }', '.a { left: 0 }'];
    expect(mergeAdjacentRules(rules)).toEqual(rules);
    expect(parseRule('@keyframes spin { from { a: 1 } }')).toBeNull();
  });
});

describe('formatKbachCSS with compose (real engine)', () => {
  it('writes a compose name as one block per selector, like it was written by hand', () => {
    const theme = resolveKbachConfig({
      darkMode: 'class',
      compose: { btn: 'inline-flex items-center gap-2 rounded-lg px-4 py-2 hover:(bg-blue-5 scale-105) dark:(bg-blue-5 text-white)' },
    });
    const css = formatKbachCSS(new Map([['btn', generateCssForToken('btn', JSON.stringify(theme)).rules]]), theme);
    const count = (re: RegExp) => (css.match(re) ?? []).length;
    expect(count(/^\.btn \{/gm)).toBe(1);
    expect(count(/\.btn:hover \{/g)).toBe(1);
    expect(count(/@media \(hover: hover\)/g)).toBe(1);
    expect(count(/\.dark \.btn \{/g)).toBe(1);
    const block = css.slice(css.indexOf('.btn {'), css.indexOf('}', css.indexOf('.btn {')));
    for (const decl of ['display: inline-flex', 'align-items: center', 'gap:', 'border-radius: 0.5rem', 'padding-left:', 'padding-top:']) expect(block).toContain(decl);
  });
});
