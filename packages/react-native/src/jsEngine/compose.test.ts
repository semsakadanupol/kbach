import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expandComposeClasses } from './compose';
import { resolveStyleJs } from './resolveStyle';
import { defaultTheme } from '../theme';

// The Expo Go port of core-engine/src/compose.rs, held to the same cases (core-engine/tests/compose.json).
const fixture = JSON.parse(readFileSync(join(__dirname, '../../../core-engine/tests/compose.json'), 'utf-8')) as {
  compose: Record<string, string | string[]>;
  cases: [string, string][];
};
const compose = Object.fromEntries(Object.entries(fixture.compose).map(([k, v]) => [k, Array.isArray(v) ? v.join(' ') : v]));

describe('expandComposeClasses', () => {
  it.each(fixture.cases)('%j', (input, expected) => {
    expect(expandComposeClasses(input, compose)).toBe(expected);
  });

  it('leaves a class string alone without compose', () => {
    expect(expandComposeClasses('btn p-4', undefined)).toBe('btn p-4');
    expect(expandComposeClasses('btn p-4', {})).toBe('btn p-4');
  });
});

describe('the JS engine with compose', () => {
  const theme = { ...defaultTheme, compose: { btn: 'flex p-4 active:(bg-blue-6 opacity-50)' } };
  it('resolves a name as its classes, the element’s own winning a tie', () => {
    for (const pressed of [false, true]) {
      expect(resolveStyleJs('btn', theme, 'light', pressed, 400)).toEqual(
        resolveStyleJs('flex p-4 active:bg-blue-6 active:opacity-50', theme, 'light', pressed, 400),
      );
    }
    expect(resolveStyleJs('btn p-2', theme, 'light', false, 400).padding).toBe(8);
    expect(resolveStyleJs('p-2 btn', theme, 'light', false, 400).padding).toBe(8);
    expect(resolveStyleJs('active:btn', theme, 'light', true, 400).padding).toBe(16);
    // even over a narrower one in the name
    const narrow = { ...defaultTheme, compose: { btn: 'w-4 pl-4' } };
    for (const classes of ['btn size-8 px-8', 'px-8 size-8 btn']) {
      expect(resolveStyleJs(classes, narrow, 'light', false, 400)).toMatchObject({ width: 32, paddingLeft: 32 });
    }
  });
});
