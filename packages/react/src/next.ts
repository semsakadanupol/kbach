/**
 * `kbach-react/next`: `withKbach(nextConfig)` adds Kbach's loader (`kbach-react/loader`, which
 * expands variant groups like `hover:(a b)`) for your source files, with Turbopack and webpack. The
 * CSS still comes from the PostCSS plugin; without groups you don't need this.
 *
 *   // next.config.ts
 *   import type { NextConfig } from 'next';
 *   import { withKbach } from 'kbach-react/next';
 *   const nextConfig: NextConfig = { … your config … };
 *   export default withKbach(nextConfig);
 */

const LOADER = 'kbach-react/loader';
const SOURCE = '*.{js,jsx,ts,tsx,mjs,mts}';

// Loose on purpose: Next's own types would make next a dependency of every user. The parameter
// takes any object: `NextConfig` is an interface with no index signature, so `Record<string,
// unknown>` would fail `next build`'s type check.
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
      const rule = { test: /\.(?:[cm]?[jt]sx?)$/, exclude: /node_modules/, enforce: 'pre', use: LOADER };
      next.module.rules = [...(next.module.rules ?? []), rule];
      return next;
    },
  } as WithKbach<T>;
}
