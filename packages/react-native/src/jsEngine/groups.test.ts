import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expandVariantGroups } from './groups';
import { resolveStyleJs } from './resolveStyle';
import { defaultTheme } from '../theme';

/**
 * The Expo Go / iOS engine's variant groups match the Rust engine's: both read the same cases
 * (core-engine/tests/variant-groups.json; groups.rs's own test reads it too).
 */
const shared = JSON.parse(readFileSync(join(__dirname, '../../../core-engine/tests/variant-groups.json'), 'utf-8')) as { cases: [string, string][] };

describe('expandVariantGroups', () => {
  it('has the shared cases to check', () => {
    expect(shared.cases.length).toBeGreaterThan(20);
  });
  it.each(shared.cases)('%j → %j', (input, expected) => {
    expect(expandVariantGroups(input)).toBe(expected);
  });
});

describe('resolveStyleJs with variant groups', () => {
  it('resolves a group exactly as its classes written out, pressed or not', () => {
    for (const pressed of [false, true]) {
      expect(resolveStyleJs('flex active:(bg-blue-6 opacity-50) dark:(p-4 active:p-2)', defaultTheme, 'dark', pressed, 400)).toEqual(
        resolveStyleJs('flex active:bg-blue-6 active:opacity-50 dark:p-4 dark:active:p-2', defaultTheme, 'dark', pressed, 400),
      );
    }
  });
});
