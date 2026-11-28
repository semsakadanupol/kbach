/**
 * `@kbach/react/next` (2026-11-28): `withKbach(nextConfig)` puts Kbach's loader
 * (`@kbach/react/loader`, which expands variant groups like `hover:(a b)` in your files' class
 * strings) in front of your own source files, for Turbopack and for webpack alike. The CSS still
 * comes from the PostCSS plugin (`@kbach/react/postcss`); without groups you don't need this.
 *
 *   // next.config.ts
 *   import { withKbach } from '@kbach/react/next';
 *   export default withKbach({ … your config … });
 */

const LOADER = '@kbach/react/loader';
const SOURCE = '*.{js,jsx,ts,tsx,mjs,mts}';

// Loose on purpose: Next's own types would make next a dependency of every @kbach/react user.
type Config = Record<string, unknown> & {
  turbopack?: { rules?: Record<string, unknown> } & Record<string, unknown>;
  webpack?: (config: WebpackConfig, context: unknown) => WebpackConfig;
};
type WebpackConfig = { module?: { rules?: unknown[] } } & Record<string, unknown>;

/** The config with Kbach's loader added: your own Turbopack rules and webpack function kept. */
export type WithKbach<T> = Omit<T, 'turbopack' | 'webpack'> & {
  turbopack: NonNullable<Config['turbopack']> & { rules: Record<string, unknown> };
  webpack: NonNullable<Config['webpack']>;
};

export function withKbach<T extends Config>(nextConfig: T = {} as T): WithKbach<T> {
  const userWebpack = nextConfig.webpack;
  return {
    ...nextConfig,
    turbopack: {
      ...nextConfig.turbopack,
      rules: {
        ...nextConfig.turbopack?.rules,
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
  };
}
