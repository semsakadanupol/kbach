import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// package.json's entry points, checked against the built dist/ (this
// package's tests run after its build, see turbo.json).
const root = join(__dirname, '..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const subpaths = Object.keys(pkg.exports).filter((k) => k !== '.' && k !== './package.json');

describe('package.json exports', () => {
  it('every export points at files the build writes, with ESM types for import and CJS types for require', () => {
    for (const [key, entry] of Object.entries<any>(pkg.exports)) {
      if (key === './package.json') continue;
      expect(entry.import.types, key).toMatch(/\.d\.mts$/);
      expect(entry.require.types, key).toMatch(/\.d\.ts$/);
      for (const file of [entry.import.types, entry.import.default, entry.require.types, entry.require.default]) {
        expect(existsSync(join(root, file)), key + ' → ' + file).toBe(true);
      }
    }
  });

  // TypeScript's older "node" resolution ignores "exports": without a
  // typesVersions entry, `@kbach/react/tools` has no types there (the VS Code
  // extension's own tsconfig hit this when /tools was added in 1.1.0).
  it('every subpath has a typesVersions entry pointing at its CJS types', () => {
    for (const key of subpaths) {
      const name = key.slice(2);
      expect(pkg.typesVersions['*'][name], key).toEqual([pkg.exports[key].require.types]);
    }
  });

  it('exports package.json, which tools read to find the version', () => {
    expect(pkg.exports['./package.json']).toBe('./package.json');
  });
});
