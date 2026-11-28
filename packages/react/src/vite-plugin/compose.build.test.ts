// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'vite';
import { kbach } from './index';

/**
 * `compose` through a real Vite build (2026-11-29): a project whose kbach.config.mjs names some
 * class bundles, using them as classes. The names reach the bundle as written (they're never
 * rewritten in source), and kbach.css gives each name the CSS of its classes, under its own
 * selector, variants included.
 */
describe('compose in a real Vite build', () => {
  it('keeps the names in the bundle and writes their CSS under them', async () => {
    const root = mkdtempSync(join(tmpdir(), 'kbach-compose-'));
    try {
      mkdirSync(join(root, 'src'));
      writeFileSync(
        join(root, 'kbach.config.mjs'),
        [
          'export default {',
          '  darkMode: "class",',
          '  compose: {',
          '    btn: "px-4 py-2 rounded-lg font-semibold",',
          '    "btn-primary": ["btn bg-blue-6 text-white", "hover:(bg-blue-7 shadow-lg) dark:bg-blue-5"],',
          '  },',
          '};',
        ].join('\n'),
      );
      writeFileSync(join(root, 'index.html'), '<!doctype html><html><body><div id="root"></div><script type="module" src="/src/main.jsx"></script></body></html>');
      writeFileSync(join(root, 'src', 'kbach.css'), '/* kbach:start */\n/* kbach:end */\n');
      writeFileSync(
        join(root, 'src', 'main.jsx'),
        [
          "import './kbach.css';",
          'export const Button = () => <button className="btn-primary md:btn px-8">Go</button>;',
          'window.kept = [Button()];',
        ].join('\n'),
      );
      await build({
        root,
        logLevel: 'silent',
        configFile: false,
        esbuild: { jsx: 'automatic', jsxImportSource: 'react' },
        build: { outDir: join(root, 'dist'), minify: false, rollupOptions: { external: (id) => id === 'react' || id.startsWith('react/') } },
        plugins: [kbach()],
      });
      const assets = join(root, 'dist', 'assets');
      const js = readdirSync(assets)
        .filter((f) => f.endsWith('.js'))
        .map((f) => readFileSync(join(assets, f), 'utf-8'))
        .join('\n');
      const css = readFileSync(join(root, 'src', 'kbach.css'), 'utf-8');
      expect(js).toContain('btn-primary md:btn px-8');
      expect(css).toMatch(/\.btn-primary\s*\{[^}]*padding-left:\s*var\(--spacing-4\)/);
      expect(css).toMatch(/\.btn-primary:hover\s*\{[^}]*background-color/);
      expect(css).toMatch(/\.dark \.btn-primary\s*\{[^}]*background-color/);
      expect(css).toMatch(/@media[^{]*min-width[^{]*\{[^@]*\.md\\:btn\s*\{[^}]*padding/);
      // the element's own px-8 comes after btn-primary's padding, so it wins
      expect(css.indexOf('.px-8')).toBeGreaterThan(css.search(/\.btn-primary\s*\{[^}]*padding-left/));
      // no rule under a composed class's own name: only what the page uses is written
      expect(css).not.toContain('.bg-blue-6');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }, 60_000);
});
