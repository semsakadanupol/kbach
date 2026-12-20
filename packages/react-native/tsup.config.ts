import { defineConfig } from 'tsup';

// Each entry with a `.web` version builds to its own dist file (jsx-runtime -> dist/jsx-runtime.js,
// 'jsx-runtime.web' -> dist/jsx-runtime.web.js). One file with a Platform.OS check doesn't work:
// esbuild resolves `./nativeBridge` at build time (see jsx-runtime.tsx).
//
// Native entries (index, jsx-runtime, jsx-dev-runtime) are CJS only, and package.json has no
// top-level "import" for them. Metro resolved different subpaths of this package through different
// conditions in one bundle (ESM for the index, CJS for jsx-dev-runtime), which gave two copies of
// darkModeStore.ts and `dark:` stopped following the toggle. One format leaves nothing to mix.
//
// Web entries are ESM and CJS: their `dark:` is CSS plus one attribute on the page, so two copies
// of darkModeStore.ts do no harm. theme.ts keeps its state on `globalThis` for the same two-copy
// case.
const nativeEntries = {
  index: 'src/index.ts',
  'jsx-runtime': 'src/jsx-runtime.tsx',
  'jsx-dev-runtime': 'src/jsx-dev-runtime.tsx',
};
const webEntries = {
  'index.web': 'src/index.web.ts',
  'jsx-runtime.web': 'src/jsx-runtime.web.tsx',
  'jsx-dev-runtime.web': 'src/jsx-dev-runtime.web.tsx',
};

export default defineConfig([
  {
    // ESM for web entries only. esbuild splits a multi-entry ESM build into shared chunks, so the
    // web ESM entries share one copy of each module.
    entry: webEntries,
    format: ['esm'],
    dts: false, // Same type surface the CJS pass below generates for every entry (native + web) — generating it twice would be redundant.
    // Not `clean: true`: tsup runs these builds at the same time, so one clean could delete the
    // other's files. The "build" and "dev" scripts clean first.
    clean: false,
    external: ['react-native'],
  },
  {
    // CJS for every entry, plus theme, darkModeStore and dynamicTokens as their own entries.
    // esbuild can't split CommonJS, so each entry would get its own copy of their state. Marked
    // `external`, every entry does `require("./theme")` and friends instead, and require()'s cache
    // makes it one instance. These are internal files, not public subpaths.
    entry: {
      ...nativeEntries,
      ...webEntries,
      theme: 'src/theme.ts',
      darkModeStore: 'src/darkModeStore.ts',
      dynamicTokens: 'src/dynamicTokens.ts',
      // Not state, size: the web engine's 750 KB of base64, which each of
      // the three web entries used to carry its own copy of.
      'wasmBinary.generated': 'src/wasmBinary.generated.ts',
    },
    format: ['cjs'],
    dts: true, // The only dts pass now — covers every public entry (native + web), since the ESM pass above only builds a subset.
    clean: false, // See the ESM pass's own `clean: false` comment — cleaning happens once, up front, in the npm scripts instead of either tsup pass.
    external: ['react-native', './theme', './darkModeStore', './dynamicTokens', './wasmBinary.generated'],
  },
]);
