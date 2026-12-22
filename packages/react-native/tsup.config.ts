import { defineConfig } from 'tsup';

// Each entry with a `.web` version builds to its own dist file (jsx-runtime -> dist/jsx-runtime.js,
// 'jsx-runtime.web' -> dist/jsx-runtime.web.js). One file with a Platform.OS check doesn't work:
// esbuild resolves `./nativeBridge` at build time (see jsx-runtime.tsx).
//
// Every entry is CJS only, and package.json has no "import" condition. Metro resolved different
// subpaths of this package through different conditions in one bundle (ESM for the index, CJS for
// jsx-dev-runtime), which gave two copies of darkModeStore.ts and `dark:` stopped following the
// toggle. One format leaves nothing to mix.
//
// The web entries need the web engine's ~800 KB of base64 WASM. An ESM build would carry a second
// copy of it: an ESM chunk can't import the CJS file below safely (webpack allows only a default
// import from CJS inside .mjs, and esbuild's `__esModule` flag makes that default undefined under
// Babel). Bundlers and Node's `import` both load these CJS files.
export default defineConfig({
  // theme, darkModeStore and dynamicTokens are entries of their own. esbuild can't split CommonJS,
  // so each entry would get its own copy of their state. Marked `external`, every entry does
  // `require("./theme")` and friends instead, and require()'s cache makes it one instance. These
  // are internal files, not public subpaths. On the web, nativeBridge.web (the engine and its class
  // cache) and cssInjector.web (the page's stylesheet, and the rules a server collects for
  // <KbachStyles />) are shared the same way: with a copy per entry, the runtime would collect rules
  // that index.web's KbachStyles never sees, and each entry would start its own WASM engine.
  // wasmBinary.generated is there for size, not state: the three web entries share one copy.
  entry: {
    index: 'src/index.ts',
    'jsx-runtime': 'src/jsx-runtime.tsx',
    'jsx-dev-runtime': 'src/jsx-dev-runtime.tsx',
    'index.web': 'src/index.web.ts',
    'jsx-runtime.web': 'src/jsx-runtime.web.tsx',
    'jsx-dev-runtime.web': 'src/jsx-dev-runtime.web.tsx',
    theme: 'src/theme.ts',
    darkModeStore: 'src/darkModeStore.ts',
    dynamicTokens: 'src/dynamicTokens.ts',
    'nativeBridge.web': 'src/nativeBridge.web.ts',
    'cssInjector.web': 'src/cssInjector.web.ts',
    'wasmBinary.generated': 'src/wasmBinary.generated.ts',
  },
  format: ['cjs'],
  dts: true,
  // The "build" and "dev" scripts clean dist first.
  clean: false,
  external: [
    'react-native',
    './theme',
    './darkModeStore',
    './dynamicTokens',
    './nativeBridge.web',
    './cssInjector.web',
    './wasmBinary.generated',
  ],
});
