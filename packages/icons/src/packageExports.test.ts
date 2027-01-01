import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// package.json's entry points, checked against the built dist/ (turbo.json builds this package
// before its tests).
const root = join(__dirname, '..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const files = (value: unknown): string[] =>
  typeof value === 'string' ? [value] : Object.values(value as Record<string, unknown>).flatMap(files);

describe('package.json', () => {
  it('points every export, and the CDN fields, at a file the build writes', () => {
    for (const file of [...files(pkg.exports), pkg.main, pkg.module, pkg.types, pkg.unpkg, pkg.jsdelivr]) {
      expect(existsSync(join(root, file)), file).toBe(true);
    }
  });

  it('gives React Native one CommonJS build, and Expo Web and its server rendering the web one', () => {
    const rn = pkg.exports['./react-native'];
    expect(rn['react-native']).toBe(rn.require);
    expect(rn.browser).toBe('./dist/native.web.js');
    expect(rn.node).toBe(rn.browser);
    expect(files(pkg.exports).filter((f) => f.endsWith('.mjs') && f.includes('native'))).toEqual([]);
  });

  it('has a typesVersions entry for each subpath, for TypeScript that ignores "exports"', () => {
    for (const key of Object.keys(pkg.exports).filter((k) => k !== '.' && !k.includes('.js') && k !== './package.json')) {
      expect(pkg.typesVersions['*'][key.slice(2)], key).toBeDefined();
    }
  });

  it('keeps every peer optional: the HTML script needs none of them', () => {
    for (const name of Object.keys(pkg.peerDependencies)) expect(pkg.peerDependenciesMeta[name]?.optional, name).toBe(true);
  });

  it('names the phone libraries as optional peers of any version (peerDependenciesMeta only)', () => {
    // in peerDependencies, scanners list all they install as this package's; without the entries
    // here, a pnpm workspace gives it another app's copy
    for (const name of ['react-native', 'react-native-svg']) {
      expect(pkg.peerDependencies).not.toHaveProperty(name);
      expect(pkg.peerDependenciesMeta[name]).toEqual({ optional: true });
    }
  });

  it('ships a CDN script that registers <kb-icon> and needs nothing else', () => {
    const script = readFileSync(join(root, pkg.jsdelivr), 'utf8');
    expect(script).toContain("customElements.define(\"kb-icon\"");
    expect(script).toContain("customElements.define(\"kb-brand\""); // it loads the logos when it needs them
    expect(script).not.toMatch(/\brequire\(|^import /m);
  });

  it('keeps the brand logos in their own files: the icons never load them', () => {
    for (const file of ['dist/index.js', 'dist/index.mjs', 'dist/react.mjs', 'dist/native.js', 'dist/native.web.js', 'dist/element.mjs', 'dist/kb-icons.js']) {
      expect(readFileSync(join(root, file), 'utf8'), file).not.toContain('BRAND_ICONS');
    }
    const rn = pkg.exports['./brands/react-native'];
    expect(rn['react-native']).toBe(rn.require);
    expect(rn.browser).toBe('./dist/brands-native.web.js');
    expect(rn.node).toBe(rn.browser);
    const script = readFileSync(join(root, 'dist/kb-brands.js'), 'utf8');
    expect(script).toContain("customElements.define(\"kb-brand\"");
    expect(script).not.toMatch(/\brequire\(|^import /m);
    expect(pkg.files).toContain('BRANDS.md'); // the licenses and trademark notice go with the logos
  });
});
