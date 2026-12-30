import { describe, it, expect } from 'vitest';
import packageJson from '../package.json';

/**
 * Every subpath with a `.web.js` build must have a `"node"` condition with the same files as
 * `"browser"`. Expo's server rendering resolves with `'node'` only, and would otherwise load the
 * native build and crash inside `renderToString`.
 */
describe('package.json exports — browser/node condition parity', () => {
  const webSubpaths = ['.', './jsx-runtime', './jsx-dev-runtime'] as const;

  it.each(webSubpaths)('%s has a "node" condition matching its "browser" condition exactly', (subpath) => {
    const entry = (packageJson.exports as Record<string, unknown>)[subpath] as
      | { browser?: string; node?: string }
      | undefined;
    expect(entry, `exports["${subpath}"] should exist`).toBeDefined();
    expect(entry?.browser, `exports["${subpath}"].browser should exist`).toBeDefined();
    expect(entry?.node, `exports["${subpath}"].node should exist`).toBeDefined();
    expect(entry?.node).toEqual(entry?.browser);
  });
});

/**
 * Every file the exports point to is CommonJS. The web entries need the web engine's ~800 KB of
 * base64 WASM, and an ESM build next to the CJS one carried a second copy of it (see
 * tsup.config.ts).
 */
describe('package.json exports — CommonJS only, so the web WASM ships once', () => {
  const targets = (value: unknown): string[] =>
    typeof value === 'string' ? [value] : Object.values(value as Record<string, unknown>).flatMap(targets);

  it('points no condition at an .mjs file', () => {
    const files = targets(packageJson.exports);
    expect(files.length).toBeGreaterThan(10);
    expect(files.filter((f) => f.endsWith('.mjs'))).toEqual([]);
  });
});

/**
 * No top-level `"import"` for native entries. With one, Metro resolved `kbach-react-native`
 * through "import" (index.mjs) and `kbach-react-native/jsx-dev-runtime` through "require" in the
 * same bundle, giving two copies of darkModeStore.ts, and `dark:` stopped following the toggle.
 */
describe('package.json exports — no top-level "import" condition for native entries', () => {
  const nativeSubpaths = ['.', './jsx-runtime', './jsx-dev-runtime'] as const;

  it.each(nativeSubpaths)('%s has no top-level "import" key (only "require")', (subpath) => {
    const entry = (packageJson.exports as Record<string, unknown>)[subpath] as Record<string, unknown> | undefined;
    expect(entry, `exports["${subpath}"] should exist`).toBeDefined();
    expect(entry, `exports["${subpath}"] should have a top-level "require"`).toHaveProperty('require');
    expect(entry, `exports["${subpath}"] should NOT have a top-level "import" — see this test's own doc comment`).not.toHaveProperty(
      'import',
    );
  });
});

/**
 * An explicit `"react-native"` condition. Without it Metro matches nothing on Android, prints
 * "Attempted to import... Falling back to file-based resolution" and uses `"main"`, which only
 * happens to point at the same file.
 */
describe('package.json exports — explicit "react-native" condition (avoids a Metro exports-fallback warning)', () => {
  const nativeSubpaths = ['.', './jsx-runtime', './jsx-dev-runtime'] as const;

  it.each(nativeSubpaths)('%s has a "react-native" condition matching its "require" condition exactly', (subpath) => {
    const entry = (packageJson.exports as Record<string, unknown>)[subpath] as
      | { 'react-native'?: string; require?: string }
      | undefined;
    expect(entry, `exports["${subpath}"] should exist`).toBeDefined();
    expect(entry?.['react-native'], `exports["${subpath}"]["react-native"] should exist`).toBeDefined();
    expect(entry?.['react-native']).toBe(entry?.require);
  });
});

/**
 * `react-native` is an optional peer on purpose: the app always brings its own. As a required peer,
 * security scanners judged this package by the oldest React Native the range allows (0.70–0.78,
 * whose own dependencies have known CVEs), not by the one the app has installed. npm still checks
 * the range when react-native is installed. `react` stays required.
 */
describe('package.json peers', () => {
  it('keeps the react-native range, as an optional peer, and requires react', () => {
    // 1000.0.0 was published by accident, with vulnerable dependencies; scanners pick the highest match.
    expect(packageJson.peerDependencies['react-native']).toMatch(/^>=\d+\.\d+\.\d+ <1000\.0\.0$/);
    expect(packageJson.peerDependencies).toHaveProperty('react');
    expect(packageJson.peerDependenciesMeta).toEqual({ 'react-native': { optional: true } });
    expect(packageJson).not.toHaveProperty('dependencies');
  });
});

/** Expo Go can't load native code, so the package ships none: no Android folder, no Codegen spec. */
describe('package.json — no native code', () => {
  it('lists only JavaScript and text files', () => {
    expect(packageJson.files).toEqual(['dist', 'llms.txt', 'src/babel-plugin.js', 'AGENTS.md', 'THIRD_PARTY_NOTICES.md']);
    expect(packageJson).not.toHaveProperty('codegenConfig');
  });
});
