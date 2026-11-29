import { describe, it, expect, afterEach, vi } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync } from 'fs';
import { execFileSync } from 'child_process';
import { pathToFileURL } from 'url';
import { tmpdir } from 'os';
import { join } from 'path';
import postcss from 'postcss';
import kbachPostcss from './index';

describe('kbachPostcss() plugin', () => {
  let dir: string;

  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  it('replaces the kbach:start/kbach:end marker region with generated CSS, preserving surrounding content', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kbach-postcss-test-'));
    mkdirSync(join(dir, 'src'));
    writeFileSync(join(dir, 'src', 'App.tsx'), '<div className="flex bg-blue-6" />', 'utf-8');

    const cssFile = join(dir, 'globals.css');
    const input = ['.before-marker { color: red; }', '/* kbach:start */', '/* kbach:end */', '.after-marker { color: blue; }'].join(
      '\n',
    );

    const result = await postcss([kbachPostcss({ root: dir })]).process(input, { from: cssFile });

    expect(result.css).toContain('.before-marker { color: red; }');
    expect(result.css).toContain('.after-marker { color: blue; }');
    expect(result.css).toContain('display: flex');
    expect(result.css).toContain('background-color');
  });

  it('registers a dir-dependency message for every scanned include directory', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kbach-postcss-test-'));
    mkdirSync(join(dir, 'src'));
    writeFileSync(join(dir, 'src', 'App.tsx'), '<div className="flex" />', 'utf-8');

    const input = '/* kbach:start */\n/* kbach:end */';
    const result = await postcss([kbachPostcss({ root: dir, include: ['src'] })]).process(input, {
      from: join(dir, 'globals.css'),
    });

    const dirDeps = result.messages.filter((m) => m.type === 'dir-dependency');
    expect(dirDeps).toHaveLength(1);
    expect((dirDeps[0] as unknown as { dir: string }).dir).toBe(join(dir, 'src'));
  });

  it('registers kbach.config.js as a dependency, and reads its latest contents each run', async () => {
    // So saving the config rebuilds the CSS in Next.js (webpack/Turbopack
    // honor a postcss "dependency" message) with the NEW theme: the config
    // used to be served from Node's require cache after the first load.
    dir = mkdtempSync(join(tmpdir(), 'kbach-postcss-test-'));
    mkdirSync(join(dir, 'src'));
    writeFileSync(join(dir, 'src', 'App.tsx'), '<div className="bg-brand" />', 'utf-8');
    const config = join(dir, 'kbach.config.js');
    writeFileSync(config, "module.exports = { extend: { colors: { brand: '#ff6b35' } } };", 'utf-8');
    const run = () =>
      postcss([kbachPostcss({ root: dir, include: ['src'] })]).process('/* kbach:start */\n/* kbach:end */', { from: join(dir, 'globals.css') });

    const first = await run();
    const deps = first.messages.filter((m) => m.type === 'dependency') as unknown as { file: string }[];
    expect(deps.map((d) => d.file)).toEqual([config]);
    expect(first.css).toContain('255,107,53');

    writeFileSync(config, "module.exports = { extend: { colors: { brand: '#2563eb' } } };", 'utf-8');
    const second = await run();
    expect(second.css).toContain('37,99,235');
    expect(second.css).not.toContain('255,107,53');
  });

  // Regression: in a Next.js app every stylesheet (other global CSS files, CSS
  // modules) runs through the plugin. Each one without markers used to scan
  // the whole project, register watcher dependencies on every source folder,
  // and print a "no marker pair" warning.
  it('leaves a file with no markers untouched, without scanning, watching or warning', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kbach-postcss-test-'));
    mkdirSync(join(dir, 'src'));
    writeFileSync(join(dir, 'src', 'App.tsx'), '<div className="flex" />', 'utf-8');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const input = '.no-markers { color: green; }';
    const result = await postcss([kbachPostcss({ root: dir })]).process(input, { from: join(dir, 'motion.css') });

    expect(result.css.trim()).toBe(input);
    expect(result.messages.filter((m) => m.plugin === 'kbach')).toEqual([]);
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('warns, and generates nothing, when a file has only half of the marker pair', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kbach-postcss-test-'));
    mkdirSync(join(dir, 'src'));
    writeFileSync(join(dir, 'src', 'App.tsx'), '<div className="flex" />', 'utf-8');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    for (const input of ['/* kbach:start */\n.a { color: red; }', '.a { color: red; }\n/* kbach:end */', '/* kbach:end */\n/* kbach:start */']) {
      const result = await postcss([kbachPostcss({ root: dir })]).process(input, { from: join(dir, 'globals.css') });
      expect(result.css).not.toContain('display: flex');
    }
    expect(warn).toHaveBeenCalledTimes(3);
    expect(String(warn.mock.calls[0][0])).toContain('globals.css');
    warn.mockRestore();
  });

  it('resolves a safelisted class even when no scanned source file references it', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kbach-postcss-test-'));
    mkdirSync(join(dir, 'src'));
    writeFileSync(join(dir, 'src', 'App.tsx'), '<div className="flex" />', 'utf-8');

    const input = '/* kbach:start */\n/* kbach:end */';
    const result = await postcss([kbachPostcss({ root: dir, safelist: ['sr-only'] })]).process(input, {
      from: join(dir, 'globals.css'),
    });

    expect(result.css).toContain('.sr-only');
  });

  it('auto-discovers kbach.config.js at the project root, same as the Vite plugin', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kbach-postcss-test-'));
    mkdirSync(join(dir, 'src'));
    writeFileSync(join(dir, 'src', 'App.tsx'), '<div className="bg-brand" />', 'utf-8');
    writeFileSync(join(dir, 'kbach.config.js'), "module.exports = { extend: { colors: { brand: '#ff6b35' } } };", 'utf-8');

    const input = '/* kbach:start */\n/* kbach:end */';
    const result = await postcss([kbachPostcss({ root: dir })]).process(input, { from: join(dir, 'globals.css') });

    expect(result.css).toContain('--color-brand-rgb: 255,107,53');
    expect(result.css).toContain('.bg-brand');
  });
});

// Regression (2026-11-29, a Next.js app): a kbach.config.js written with `export default` in a
// project whose package.json has no "type": Node 22+ require()s it as an ES module, into the ESM
// cache, which clearing require.cache never reaches, so every later PostCSS run (a dev server's
// rebuild after the config was saved) read the FIRST version. Real Node, the built plugin, two
// runs in one process the way `next dev` does it.
describe('kbachPostcss() reads an edited kbach.config.js fresh', () => {
  it('an `export default` config in a project without "type": "module" (real Node, built plugin)', () => {
    const built = join(__dirname, '..', '..', 'dist', 'postcss-plugin.mjs');
    if (!existsSync(built)) throw new Error(built + ' not found. Build first: npm run build -w @kbach/react');
    const dir = mkdtempSync(join(tmpdir(), 'kbach-postcss-reload-'));
    try {
      const project = join(dir, 'project');
      mkdirSync(join(project, 'src'), { recursive: true });
      writeFileSync(join(project, 'package.json'), JSON.stringify({ name: 'app' }));
      writeFileSync(join(project, 'src', 'page.tsx'), '<button className="btn bg-brand" />');
      const script = join(dir, 'run.mjs');
      writeFileSync(
        script,
        [
          "import { writeFileSync } from 'fs';",
          "import { join } from 'path';",
          'const [pluginUrl, root, postcssUrl] = process.argv.slice(2);',
          'const { default: kbach } = await import(pluginUrl);',
          'const { default: postcss } = await import(postcssUrl);',
          "const config = (bg) => `export default { extend: { colors: { brand: '${bg}' } }, compose: { btn: 'p-${bg === '#ff6b35' ? 4 : 8}' } };`;",
          "const run = async () => (await postcss([kbach({ root })]).process('/* kbach:start */ /* kbach:end */', { from: join(root, 'globals.css') })).css;",
          "writeFileSync(join(root, 'kbach.config.js'), config('#ff6b35'));",
          'const first = await run();',
          "writeFileSync(join(root, 'kbach.config.js'), config('#2563eb'));",
          'const second = await run();',
          'console.log(JSON.stringify({ first, second }));',
        ].join('\n'),
      );
      const postcssUrl = pathToFileURL(require.resolve('postcss')).href;
      const out = execFileSync(process.execPath, [script, pathToFileURL(built).href, project, postcssUrl], { encoding: 'utf-8' });
      const { first, second } = JSON.parse(out.trim().split('\n').pop()!) as { first: string; second: string };
      expect(first).toContain('--color-brand-rgb: 255,107,53');
      expect(second).toContain('--color-brand-rgb: 37,99,235');
      expect(second).not.toContain('255,107,53');
      expect(second).toMatch(/\.btn\s*\{[^}]*padding:\s*var\(--spacing-8\)/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
