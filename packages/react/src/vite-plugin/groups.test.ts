import { describe, it, expect } from 'vitest';
import { expandInText, rewriteVariantGroups } from './groups';
import { expandGroups } from './wasmNode';
import { extractClassStrings } from './scan';
import { withKbach } from '../next';
import kbachLoader from '../loader';

// Variant groups in source (2026-11-28): the Vite plugin's transform and the Next.js loader
// expand them in strings only, so the flat classes reach the page.
const rewrite = (code: string) => rewriteVariantGroups(code, expandGroups);

describe('rewriteVariantGroups', () => {
  it('expands a group in a JSX attribute, a JS string and a template literal', () => {
    expect(rewrite('<a className="p-4 hover:(bg-blue-7 shadow-lg)">x</a>')).toBe('<a className="p-4 hover:bg-blue-7 hover:shadow-lg">x</a>');
    expect(rewrite("const c = 'dark:(bg-gray-10 hover:bg-gray-9)';")).toBe("const c = 'dark:bg-gray-10 dark:hover:bg-gray-9';");
    expect(rewrite('cn(`md:(p-8 hover:(bg-sky-7 text-white))`, on && "active:(scale-95)")')).toBe('cn(`md:p-8 md:hover:bg-sky-7 md:hover:text-white`, on && "active:scale-95")');
  });

  it('expands the static pieces of a template around its ${…}, keeping the spaces by them', () => {
    expect(rewrite('`p-4 ${size} hover:(a-1 b-2) ${x ? `focus:(c-3 d-4)` : "e-5"} z-1`')).toBe('`p-4 ${size} hover:a-1 hover:b-2 ${x ? `focus:c-3 focus:d-4` : "e-5"} z-1`');
  });

  it('keeps line numbers: a group over several lines leaves its line breaks after it', () => {
    const code = '<a className="p-4\n  hover:(\n    bg-blue-7\n    shadow-lg\n  )">x</a>\nconst after = 1;';
    const out = rewrite(code)!;
    expect(out.split('\n').length).toBe(code.split('\n').length);
    expect(out).toContain('p-4 hover:bg-blue-7 hover:shadow-lg');
    expect(out.endsWith('const after = 1;')).toBe(true);
  });

  it('never touches code, comments, or a string that doesn’t expand to classes', () => {
    expect(rewrite('const o = { key:(a ? 1 : 2) };')).toBeNull();
    expect(rewrite('// hover:(bg-blue-7 shadow-lg)\n/* dark:(p-4) */')).toBeNull();
    expect(rewrite("const s = 'pick:(a ? 1 : 2)';")).toBeNull();
    expect(rewrite("<p>It's broken :( but hover:(x) isn't a class here</p>")).toBeNull();
    expect(rewrite('const p = "hover:p-(--x) [&:hover]:underline";')).toBeNull();
    expect(rewrite('no groups at all')).toBeNull();
  });

  it('a quote or slashes in a regex before a group don’t hide it', () => {
    expect(rewrite('const re = /["\'`]/;\nconst el = <b className="hover:(p-1 p-2)" />;')).toContain('className="hover:p-1 hover:p-2"');
    expect(rewrite('const re = /https?:\\/\\//; const el = <b className="hover:(p-1 p-2)" />;')).toContain('className="hover:p-1 hover:p-2"');
  });

  it('expandInText leaves outer whitespace and non-class text alone', () => {
    expect(expandInText('  hover:(a-1 b-2)  ', expandGroups)).toBe('  hover:a-1 hover:b-2  ');
    expect(expandInText('a\\nb hover:(c-1)', expandGroups)).toBe('a\\nb hover:(c-1)');
  });
});

describe('the scanner reads groups as their classes', () => {
  it('gives each class in a group its own candidate', () => {
    const found = extractClassStrings('<a className="p-4 hover:(bg-blue-7 shadow-lg) dark:(p-2 hover:p-3)" />');
    expect(found).toEqual(expect.arrayContaining(['p-4', 'hover:bg-blue-7', 'hover:shadow-lg', 'dark:p-2', 'dark:hover:p-3']));
    expect(found.some((t) => t.includes('('))).toBe(false);
  });
});

describe('the Next.js side', () => {
  it('the loader expands groups (and leaves a file without any as it was)', () => {
    expect(kbachLoader('<a className="hover:(a-1 b-2)" />')).toBe('<a className="hover:a-1 hover:b-2" />');
    const plain = 'export const x = 1;';
    expect(kbachLoader(plain)).toBe(plain);
  });

  it('withKbach adds the loader for Turbopack and webpack, keeping the config’s own', () => {
    const userRule = { loaders: ['svgr'], as: '*.js' };
    const config = withKbach({ reactStrictMode: true, turbopack: { rules: { '*.svg': userRule } }, webpack: (c: Record<string, unknown>) => ({ ...c, marker: true }) });
    expect(config.reactStrictMode).toBe(true);
    const rules = config.turbopack!.rules!;
    expect(rules['*.svg']).toBe(userRule);
    expect(Object.values(rules).some((r) => JSON.stringify(r).includes('@kbach/react/loader'))).toBe(true);
    const webpack = config.webpack!({ module: { rules: [{ test: 'own' }] } }, {}) as { marker?: boolean; module: { rules: { use?: string; test?: unknown }[] } };
    expect(webpack.marker).toBe(true);
    expect(webpack.module.rules[0]!.test).toBe('own');
    expect(webpack.module.rules.at(-1)!.use).toBe('@kbach/react/loader');
  });
});
