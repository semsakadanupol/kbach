// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'vite';
import { kbach } from './index';

/**
 * Variant groups through a real Vite build (2026-11-28), not just the plugin's functions: a
 * small project with a group in a JSX attribute and in a template literal, built with the
 * plugin. What reaches the bundle is the flat classes, and kbach.css has a rule for each.
 */
describe('variant groups in a real Vite build', () => {
  it('ships the flat classes and writes their CSS', async () => {
    const root = mkdtempSync(join(tmpdir(), 'kbach-groups-'));
    try {
      mkdirSync(join(root, 'src'));
      writeFileSync(join(root, 'index.html'), '<!doctype html><html><body><div id="root"></div><script type="module" src="/src/main.jsx"></script></body></html>');
      writeFileSync(join(root, 'src', 'kbach.css'), '/* kbach:start */\n/* kbach:end */\n');
      writeFileSync(
        join(root, 'src', 'main.jsx'),
        [
          "import './kbach.css';",
          'const size = "lg";',
          'export const Button = () => <button className="p-4 hover:(bg-blue-7 shadow-lg) dark:(text-white hover:text-blue-2)">Go</button>;',
          'export const tag = `rounded-${size} md:(px-8 py-3)`;',
          // (used, so the bundle keeps both: an unused export is shaken out of an app build)
          'window.kept = [Button(), tag];',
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
      const files = readdirSync(assets);
      const js = files.filter((f) => f.endsWith('.js')).map((f) => readFileSync(join(assets, f), 'utf-8')).join('\n');
      const css = readFileSync(join(root, 'src', 'kbach.css'), 'utf-8');
      expect(js).toContain('p-4 hover:bg-blue-7 hover:shadow-lg dark:text-white dark:hover:text-blue-2');
      expect(js).toContain('md:px-8 md:py-3');
      expect(js).not.toContain('hover:(');
      for (const cls of ['hover\\:bg-blue-7', 'hover\\:shadow-lg', 'dark\\:hover\\:text-blue-2', 'md\\:px-8']) expect(css).toContain('.' + cls);
      expect(css).not.toContain('\\(');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }, 60_000);
});
