import { defineConfig } from 'tsup';

// Four builds, each also making the brand logos' files (brands*, kb-brands.js), which have their
// own entries so an app without logos never loads them. The "build" script empties dist/ first, so none of them cleans.
export default defineConfig([
  // The set and the element for bundlers: ESM and CommonJS, as @kbach/react ships. No shared
  // chunk: each file stands alone (the docs' playground loads one as a single module).
  {
    entry: {
      index: 'src/index.ts',
      element: 'src/element.ts',
      brands: 'src/brands.ts',
      'brands-element': 'src/brandsElement.ts',
      // no hooks, so no "use client": it renders in server components as it is
      'brands-react': 'src/brandsReact.tsx',
    },
    format: ['esm', 'cjs'],
    splitting: false,
    dts: true,
    clean: false,
  },
  // React's <Icon>, the same way. It uses hooks (useId for its masks), so it says "use client":
  // a server component can still render it.
  {
    entry: { react: 'src/react.tsx' },
    format: ['esm', 'cjs'],
    splitting: false,
    dts: true,
    clean: false,
    external: ['react'],
    banner: { js: '"use client";' },
  },
  // React Native's <Icon>: CommonJS only, like @kbach/react-native (Metro then has one format to
  // pick). native.web is Expo Web's, chosen by the "browser" and "node" conditions.
  {
    entry: {
      native: 'src/native.tsx',
      'native.web': 'src/native.web.tsx',
      'brands-native': 'src/brandsNative.tsx',
      'brands-native.web': 'src/brandsNative.web.tsx',
    },
    format: ['cjs'],
    dts: true,
    clean: false,
    external: ['react', 'react-native', 'react-native-svg'],
  },
  // The CDN script: one classic script that registers <kb-icon>. Not minified, so what npm ships
  // can be read (jsDelivr minifies it for pages).
  {
    entry: { 'kb-icons': 'src/cdn.ts', 'kb-brands': 'src/brandsCdn.ts' },
    format: ['iife'],
    platform: 'browser',
    target: 'es2020',
    minify: false,
    dts: false,
    clean: false,
    outExtension: () => ({ js: '.js' }),
  },
]);
