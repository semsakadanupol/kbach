/**
 * `@kbach/react/next` (2026-11-28): `withKbach(nextConfig)` puts Kbach's loader
 * (`@kbach/react/loader`, which expands variant groups like `hover:(a b)` in your files' class
 * strings) in front of your own source files, for Turbopack and for webpack alike. The CSS still
 * comes from the PostCSS plugin (`@kbach/react/postcss`); without groups you don't need this.
 *
 *   // next.config.ts
 *   import type { NextConfig } from 'next';
 *   import { withKbach } from '@kbach/react/next';
 *   const nextConfig: NextConfig = { … your config … };
 *   export default withKbach(nextConfig);
 */

const LOADER = '@kbach/react/loader';
const SOURCE = '*.{js,jsx,ts,tsx,mjs,mts}';

// Loose on purpose: Next's own types would make next a dependency of every @kbach/react user.
// The parameter takes ANY object (`T extends object`), not `Record<string, unknown>`: Next's
// `NextConfig` is an interface, which has no index signature, so through 1.1.1-beta.2 a typed
// `withKbach(nextConfig)` in next.config.ts failed `next build`'s type check (TS2345).
type WebpackConfig = { module?: { rules?: unknown[] } } & Record<string, unknown>;
type WebpackFn = (config: WebpackConfig, context: unknown) => WebpackConfig;
type Readable = { turbopack?: { rules?: Record<string, unknown> } & Record<string, unknown>; webpack?: WebpackFn | null };

/** The config with Kbach's loader added: your own Turbopack rules and webpack function kept. */
export type WithKbach<T> = T & {
  turbopack: { rules: Record<string, unknown> } & Record<string, unknown>;
  webpack: WebpackFn;
};

export function withKbach<T extends object = {}>(nextConfig: T = {} as T): WithKbach<T> {
  const own = nextConfig as T & Readable;
  const userWebpack = own.webpack;
  return {
    ...nextConfig,
    turbopack: {
      ...own.turbopack,
      rules: {
        ...own.turbopack?.rules,
        // your own files only ('foreign' is node_modules), kept as the kind of file they are
        [SOURCE]: { condition: { not: 'foreign' }, loaders: [LOADER] },
      },
    },
    webpack(config: WebpackConfig, context: unknown) {
      const next = userWebpack ? userWebpack(config, context) : config;
      next.module = next.module ?? {};
      next.module.rules = [...(next.module.rules ?? []), { test: /\.(?:[cm]?[jt]sx?)$/, exclude: /node_modules/, enforce: 'pre', use: LOADER }];
      return next;
    },
  } as WithKbach<T>;
}
