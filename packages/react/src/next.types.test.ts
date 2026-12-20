import { describe, it, expect } from 'vitest';
import type { NextConfig } from 'next';
import { withKbach } from './next';

// A typed next.config.ts must pass `next build`'s type check. This file is type-checked against
// Next's real types by the package's lint (tsc --noEmit): the assignments below are the test.
const nextConfig: NextConfig = {
  experimental: { optimizePackageImports: ['lodash'] },
  cacheComponents: true,
  turbopack: { rules: { '*.svg': { loaders: ['@svgr/webpack'], as: '*.js' } } },
  webpack: (config) => config,
};
const wrapped: NextConfig = withKbach(nextConfig);
const empty: NextConfig = withKbach();

describe('withKbach with a typed NextConfig', () => {
  it('keeps the config, its own Turbopack rule and webpack function, and adds the loader', () => {
    expect(wrapped.cacheComponents).toBe(true);
    expect(Object.keys(wrapped.turbopack?.rules ?? {})).toEqual(['*.svg', '*.{js,jsx,ts,tsx,mjs,mts}']);
    const out = wrapped.webpack!({ module: { rules: [] } }, {} as never) as { module: { rules: { use?: string }[] } };
    expect(out.module.rules.map((r) => r.use)).toEqual(['@kbach/react/loader']);
    expect(Object.keys(empty.turbopack?.rules ?? {})).toEqual(['*.{js,jsx,ts,tsx,mjs,mts}']);
  });
});
