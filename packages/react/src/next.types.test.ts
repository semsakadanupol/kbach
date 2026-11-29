// @vitest-environment node
import { describe, it, expect } from 'vitest';
import type { NextConfig } from 'next';
import { withKbach } from './next';

// Regression (2026-11-29, a create-next-app project): withKbach's parameter was typed
// Record<string, unknown>, which Next's NextConfig interface isn't (no index signature), so a typed
// next.config.ts failed `next build`'s type check with TS2345. This file is type-checked by the
// package's lint (tsc --noEmit) against Next's real types: the assignments below ARE the test.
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
