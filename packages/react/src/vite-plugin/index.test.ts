import { describe, it, expect, afterEach, vi } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { execFileSync } from 'child_process';
import { pathToFileURL } from 'url';
import { kbach, CSS_SYNC_DEBOUNCE_MS } from './index';

// Vite reports files with forward slashes, `path.join` with backslashes on Windows. Both must be
// one entry, or an edited file's old classes stay in kbach.css.
describe('kbach() plugin — file path normalization', () => {
  let dir: string;

  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  it('prunes a hot-updated file\'s old classes instead of accumulating them under a second path key', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kbach-test-'));
    mkdirSync(join(dir, 'src'));
    const appFile = join(dir, 'src', 'App.tsx'); // OS-native separators (backslashes on Windows)
    writeFileSync(appFile, '<div className="flex" />', 'utf-8');

    const plugin = kbach();
    await (plugin.configResolved as (r: { root: string }) => Promise<void>)({ root: dir });
    (plugin.buildStart as () => void)();

    let css = readFileSync(join(dir, 'src', 'kbach.css'), 'utf-8');
    expect(css).toContain('display: flex');

    // Updated through a forward-slash path, as Vite does, which isn't `appFile` on Windows.
    writeFileSync(appFile, '<div className="block" />', 'utf-8');
    const forwardSlashPath = appFile.replace(/\\/g, '/');
    const fakeServer = { watcher: { emit: () => undefined } };
    vi.useFakeTimers();
    (plugin.handleHotUpdate as unknown as (ctx: { file: string; server: typeof fakeServer }) => void)({
      file: forwardSlashPath,
      server: fakeServer,
    });
    vi.advanceTimersByTime(CSS_SYNC_DEBOUNCE_MS);
    vi.useRealTimers();

    css = readFileSync(join(dir, 'src', 'kbach.css'), 'utf-8');
    expect(css).toContain('display: block');
    expect(css).not.toContain('display: flex');
  });
});

describe('kbach() plugin — kbach.config.js auto-discovery', () => {
  let dir: string;

  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  it('auto-discovers kbach.config.js at the project root when neither theme nor config is passed', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kbach-test-'));
    mkdirSync(join(dir, 'src'));
    writeFileSync(join(dir, 'src', 'App.tsx'), '<div className="bg-brand" />', 'utf-8');
    writeFileSync(
      join(dir, 'kbach.config.js'),
      "module.exports = { extend: { colors: { brand: '#ff6b35' } } };",
      'utf-8',
    );

    const plugin = kbach();
    await (plugin.configResolved as (r: { root: string }) => Promise<void>)({ root: dir });
    (plugin.buildStart as () => void)();

    const css = readFileSync(join(dir, 'src', 'kbach.css'), 'utf-8');
    // Theme colors become :root variables, so the rule holds the RGB triplet.
    expect(css).toContain('--color-brand-rgb: 255,107,53');
    expect(css).toContain('.bg-brand');
    expect(css).toContain('rgba(var(--color-brand-rgb)');
  });

  it("writes a config animation's own @keyframes into kbach.css (animate-<name> and animate-[...])", async () => {
    dir = mkdtempSync(join(tmpdir(), 'kbach-test-'));
    mkdirSync(join(dir, 'src'));
    writeFileSync(join(dir, 'src', 'App.tsx'), '<div className="animate-wiggle hover:animate-[wiggle_2s_linear] animate-spin-slow hover:animate-spin" />', 'utf-8');
    writeFileSync(
      join(dir, 'kbach.config.js'),
      "module.exports = { extend: { keyframes: { wiggle: { '0%, 100%': { transform: 'rotate(-3deg)' }, '50%': { transform: 'rotate(3deg)' } } }, animation: { wiggle: 'wiggle 1s ease-in-out infinite', 'spin-slow': 'spin 3s linear infinite' } } };",
      'utf-8',
    );

    const plugin = kbach();
    await (plugin.configResolved as (r: { root: string }) => Promise<void>)({ root: dir });
    (plugin.buildStart as () => void)();

    const css = readFileSync(join(dir, 'src', 'kbach.css'), 'utf-8').replace(/\s+/g, ' ');
    expect(css).toContain('@keyframes wiggle {');
    expect(css).toContain('transform: rotate(-3deg)');
    expect(css.match(/@keyframes wiggle \{/g)).toHaveLength(1); // once, though two classes use it
    expect(css).toMatch(/\.animate-wiggle \{ animation: wiggle 1s ease-in-out infinite;? \}/);
    expect(css).toContain('animation: wiggle 2s linear');
    expect(css).toContain('animation: kb-spin 3s linear infinite');
    expect(css.match(/@keyframes kb-spin {/g)).toHaveLength(1); // animate-spin-slow and hover:animate-spin share it
  });

  it('writes the built-in animations, their options and a stagger: each @property and @keyframes once, options after the animation', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kbach-test-'));
    mkdirSync(join(dir, 'src'));
    writeFileSync(
      join(dir, 'src', 'App.tsx'),
      '<ul className="stagger-100 p-fluid-8 pt-safe-or-4"><li className="animate-delay-200 animate-fade-in-up hover:animate-delay-0 md:animate-fade-in-up" /></ul>',
      'utf-8',
    );
    const plugin = kbach();
    await (plugin.configResolved as (r: { root: string }) => Promise<void>)({ root: dir });
    (plugin.buildStart as () => void)();

    const css = readFileSync(join(dir, 'src', 'kbach.css'), 'utf-8').replace(/\s+/g, ' ');
    expect(css.match(/@property --kb-animate-delay \{/g)).toHaveLength(1);
    expect(css.match(/@keyframes kb-fade-in-up \{/g)).toHaveLength(1);
    expect(css.indexOf('.animate-fade-in-up {')).toBeLessThan(css.indexOf('.animate-delay-200 {'));
    expect(css.match(/animation-delay: calc\(var\(--kb-stagger\) \*/g)).toHaveLength(12);
    expect(css).toContain('padding: clamp(');
    // whole lengths may become spacing variables, never the tail of a decimal one
    expect(css).not.toMatch(/\d\.\d*var\(/);
    expect(css.indexOf('padding: clamp(')).toBeLessThan(css.indexOf('padding-top: max(env(safe-area-inset-top, 0px)'));
  });

  it('an explicit config option always wins over auto-discovery', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kbach-test-'));
    mkdirSync(join(dir, 'src'));
    writeFileSync(join(dir, 'src', 'App.tsx'), '<div className="bg-brand" />', 'utf-8');
    writeFileSync(
      join(dir, 'kbach.config.js'),
      "module.exports = { extend: { colors: { brand: '#ff6b35' } } };",
      'utf-8',
    );

    const plugin = kbach({ config: { extend: { colors: { brand: '#000000' } } } });
    await (plugin.configResolved as (r: { root: string }) => Promise<void>)({ root: dir });
    (plugin.buildStart as () => void)();

    const css = readFileSync(join(dir, 'src', 'kbach.css'), 'utf-8');
    expect(css).toContain('--color-brand-rgb: 0,0,0');
    expect(css).not.toContain('255,107,53'); // the config file's own brand never took effect
  });
});

// `kbach.config.js` in every module format: `.cjs`, `.mjs`, and `.js` with or without "type":
// "module".
describe('kbach() plugin — kbach.config auto-discovery across module formats', () => {
  let dir: string;

  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  it('loads kbach.config.js via require() in a CommonJS-type project (no "type" field)', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kbach-test-'));
    mkdirSync(join(dir, 'src'));
    writeFileSync(join(dir, 'src', 'App.tsx'), '<div className="bg-brand" />', 'utf-8');
    writeFileSync(join(dir, 'kbach.config.js'), "module.exports = { extend: { colors: { brand: '#ff6b35' } } };", 'utf-8');

    const plugin = kbach();
    await (plugin.configResolved as (r: { root: string }) => Promise<void>)({ root: dir });
    (plugin.buildStart as () => void)();

    const css = readFileSync(join(dir, 'src', 'kbach.css'), 'utf-8');
    expect(css).toContain('--color-brand-rgb: 255,107,53');
  });

  // import() needs real Node (vitest's sandbox can't import a file outside the project), so this
  // runs the built plugin in a subprocess.
  it('loads kbach.config.js with import() in an ESM-type project ("type": "module")', () => {
    const builtPlugin = join(__dirname, '..', '..', 'dist', 'vite-plugin.mjs');
    if (!existsSync(builtPlugin)) throw new Error(builtPlugin + ' not found. Build first: npm run build -w @kbach/react');
    dir = mkdtempSync(join(tmpdir(), 'kbach-test-'));
    mkdirSync(join(dir, 'src'));
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ type: 'module' }), 'utf-8');
    writeFileSync(join(dir, 'src', 'App.tsx'), '<div className="bg-brand" />', 'utf-8');
    writeFileSync(join(dir, 'kbach.config.js'), "export default { extend: { colors: { brand: '#ff6b35' } } };", 'utf-8');

    const run = [
      'const { kbach } = await import(' + JSON.stringify(pathToFileURL(builtPlugin).href) + ');',
      'const plugin = kbach();',
      'await plugin.configResolved({ root: ' + JSON.stringify(dir) + ' });',
      'plugin.buildStart();',
    ].join('\n');
    execFileSync(process.execPath, ['--input-type=module', '-e', run], { encoding: 'utf-8' });

    const css = readFileSync(join(dir, 'src', 'kbach.css'), 'utf-8');
    expect(css).toContain('--color-brand-rgb: 255,107,53');
  });

  // In real Node: vitest rewrites `import()` to its own resolver, which fails for an `.mjs` outside
  // the project. A test setup problem, not a product one.
  it('always loads kbach.config.mjs via a real import(), regardless of the project\'s own module type', () => {
    dir = mkdtempSync(join(tmpdir(), 'kbach-test-'));
    writeFileSync(
      join(dir, 'kbach.config.mjs'),
      "export default { extend: { colors: { brand: '#ff6b35' } } };",
      'utf-8',
    );

    const mjsUrl = pathToFileURL(join(dir, 'kbach.config.mjs')).href;
    const out = execFileSync(
      process.execPath,
      ['--input-type=module', '-e', `import(${JSON.stringify(mjsUrl)}).then(m => console.log(JSON.stringify(m.default)))`],
      { encoding: 'utf-8' },
    );
    expect(JSON.parse(out)).toEqual({ extend: { colors: { brand: '#ff6b35' } } });
  });
});

describe('kbach() plugin — tag-pruned base reset', () => {
  let dir: string;

  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  it('only includes reset rules for HTML tags actually present in the scanned source', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kbach-test-'));
    mkdirSync(join(dir, 'src'));
    const appFile = join(dir, 'src', 'App.tsx');
    writeFileSync(appFile, '<div className="flex"><a href="/">home</a></div>', 'utf-8');

    const plugin = kbach();
    await (plugin.configResolved as (r: { root: string }) => Promise<void>)({ root: dir });
    (plugin.buildStart as () => void)();

    const css = readFileSync(join(dir, 'src', 'kbach.css'), 'utf-8');
    // Universal rules always present.
    expect(css).toContain('box-sizing: border-box');
    // <a> is used — its reset rule is included.
    expect(css).toContain('a { color: inherit; text-decoration: none; }');
    // No <button>/<select>/<table> anywhere in source — their rules are pruned.
    expect(css).not.toContain('button { appearance: none');
    expect(css).not.toContain('select { margin: 0');
    expect(css).not.toContain('table { border-collapse');
  });

  it('grows the reset back when a hot-updated file introduces a new tag', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kbach-test-'));
    mkdirSync(join(dir, 'src'));
    const appFile = join(dir, 'src', 'App.tsx');
    writeFileSync(appFile, '<div className="flex" />', 'utf-8');

    const plugin = kbach();
    await (plugin.configResolved as (r: { root: string }) => Promise<void>)({ root: dir });
    (plugin.buildStart as () => void)();

    let css = readFileSync(join(dir, 'src', 'kbach.css'), 'utf-8');
    expect(css).not.toContain('button { appearance: none');

    writeFileSync(appFile, '<div className="flex"><button>go</button></div>', 'utf-8');
    const fakeServer = { watcher: { emit: () => undefined } };
    vi.useFakeTimers();
    (plugin.handleHotUpdate as unknown as (ctx: { file: string; server: typeof fakeServer }) => void)({
      file: appFile,
      server: fakeServer,
    });
    vi.advanceTimersByTime(CSS_SYNC_DEBOUNCE_MS);
    vi.useRealTimers();

    css = readFileSync(join(dir, 'src', 'kbach.css'), 'utf-8');
    expect(css).toContain('button { appearance: none');
  });
});

describe('kbach() plugin — safelist option', () => {
  let dir: string;

  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  it('includes a safelisted class even when no scanned source file references it', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kbach-test-'));
    mkdirSync(join(dir, 'src'));
    writeFileSync(join(dir, 'src', 'App.tsx'), '<div className="flex" />', 'utf-8');

    const plugin = kbach({ safelist: ['sr-only'] });
    await (plugin.configResolved as (r: { root: string }) => Promise<void>)({ root: dir });
    (plugin.buildStart as () => void)();

    const css = readFileSync(join(dir, 'src', 'kbach.css'), 'utf-8');
    expect(css).toContain('.sr-only');
  });
});

// A light/dark color written as `className="bg-page"` must get a rule for `.bg-page` itself.
describe('kbach() plugin — mode-aware colors', () => {
  let dir: string;

  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  it('styles a mode-aware color class as written, through a CSS variable defined for both modes', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kbach-test-'));
    mkdirSync(join(dir, 'src'));
    writeFileSync(join(dir, 'src', 'App.tsx'), '<div className="bg-page text-ink/50 border-surface" />', 'utf-8');

    const plugin = kbach({
      config: { darkMode: 'class', extend: { colors: { page: { light: '#faf7f0', dark: '#1a2125' }, ink: { light: '#1f272b', dark: '#ece6d8' } } } },
    });
    await (plugin.configResolved as (r: { root: string }) => Promise<void>)({ root: dir });
    (plugin.buildStart as () => void)();

    const css = readFileSync(join(dir, 'src', 'kbach.css'), 'utf-8');
    expect(css).toContain('.bg-page {\n  background-color: rgb(var(--kb-color-page));\n}');
    // (the formatter swaps "transparent" for its --color-transparent variable; the plain color comes
    // first, for browsers without color-mix(): core-engine css.rs `fallbacks`)
    expect(css).toMatch(
      /\.text-ink\\\/50 \{\n {2}color: rgb\(var\(--kb-color-ink\)\);\n {2}color: color-mix\(in srgb, rgb\(var\(--kb-color-ink\)\) 50%, (transparent|var\(--color-transparent\))\);/,
    );
    // a built-in mode-aware color works the same way
    expect(css).toContain('.border-surface {');
    expect(css).toContain('rgb(var(--kb-color-surface))');
    // the variables, light on :root and dark under the 'class' strategy's selector
    expect(css).toContain('--kb-color-page: 250,247,240;');
    expect(css).toMatch(/\.dark \{[^}]*--kb-color-page: 26,33,37;/);
    // and none of the expanded per-mode classes
    expect(css).not.toContain('#faf7f0');
  });
});

// Editing kbach.config.js must update kbach.css without a restart.
describe('kbach() plugin — kbach.config.js reload', () => {
  let dir: string;
  const fakeServer = { watcher: { emit: () => undefined } };

  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
    vi.restoreAllMocks();
  });

  async function startProject(packageJson: object | null, config: string) {
    dir = mkdtempSync(join(tmpdir(), 'kbach-test-'));
    mkdirSync(join(dir, 'src'));
    if (packageJson) writeFileSync(join(dir, 'package.json'), JSON.stringify(packageJson), 'utf-8');
    writeFileSync(join(dir, 'src', 'App.tsx'), '<div className="bg-brand 3xl:flex" />', 'utf-8');
    writeFileSync(join(dir, 'kbach.config.js'), config, 'utf-8');
    const plugin = kbach();
    await (plugin.configResolved as (r: { root: string }) => Promise<void>)({ root: dir });
    (plugin.buildStart as () => void)();
    const hotUpdate = (file: string) =>
      (plugin.handleHotUpdate as unknown as (ctx: { file: string; server: typeof fakeServer }) => Promise<void>)({ file, server: fakeServer });
    const css = () => readFileSync(join(dir, 'src', 'kbach.css'), 'utf-8');
    return { hotUpdate, css };
  }

  it('rebuilds kbach.css when kbach.config.js changes, with no restart', async () => {
    const { hotUpdate, css } = await startProject(null, "module.exports = { extend: { colors: { brand: '#ff6b35' } } };");
    expect(css()).toContain('--color-brand-rgb: 255,107,53');
    expect(css()).not.toContain('min-width: 1920px');

    writeFileSync(join(dir, 'kbach.config.js'), "module.exports = { extend: { colors: { brand: '#2563eb' }, screens: { '3xl': 1920 } } };", 'utf-8');
    // a forward-slash path, the way Vite reports it on every OS
    await hotUpdate(join(dir, 'kbach.config.js').replace(/\\/g, '/'));

    expect(css()).toContain('--color-brand-rgb: 37,99,235');
    expect(css()).not.toContain('255,107,53');
    expect(css()).toContain('@media (min-width: 1920px)'); // a breakpoint added in the edit
  });

  // An ES-module config reloads through a cache-busted import(), which needs real Node: the built
  // plugin runs in a subprocess.
  it('reloads an ES-module kbach.config.js too (real Node, built plugin)', () => {
    const builtPlugin = join(__dirname, '..', '..', 'dist', 'vite-plugin.mjs');
    if (!existsSync(builtPlugin)) throw new Error(builtPlugin + ' not found. Build first: npm run build -w @kbach/react');
    dir = mkdtempSync(join(tmpdir(), 'kbach-test-'));
    const script = join(dir, 'reload.mjs');
    writeFileSync(
      script,
      [
        "import { mkdirSync, writeFileSync, readFileSync } from 'fs';",
        "import { join } from 'path';",
        'const [pluginUrl, root] = process.argv.slice(2);',
        'const { kbach } = await import(pluginUrl);',
        "mkdirSync(join(root, 'src'));",
        "writeFileSync(join(root, 'package.json'), JSON.stringify({ type: 'module' }));",
        "writeFileSync(join(root, 'src', 'App.tsx'), '<div className=\"bg-brand\" />');",
        "writeFileSync(join(root, 'kbach.config.js'), \"export default { extend: { colors: { brand: '#ff6b35' } } };\");",
        'const plugin = kbach();',
        'await plugin.configResolved({ root });',
        'plugin.buildStart();',
        "writeFileSync(join(root, 'kbach.config.js'), \"export default { extend: { colors: { brand: '#2563eb' } } };\");",
        "await plugin.handleHotUpdate({ file: join(root, 'kbach.config.js'), server: { watcher: { emit() {} } } });",
        "console.log(readFileSync(join(root, 'src', 'kbach.css'), 'utf-8'));",
      ].join('\n'),
      'utf-8',
    );
    const project = join(dir, 'project');
    mkdirSync(project);
    const css = execFileSync(process.execPath, [script, pathToFileURL(builtPlugin).href, project], { encoding: 'utf-8' });
    expect(css).toContain('--color-brand-rgb: 37,99,235');
    expect(css).not.toContain('255,107,53');
  });

  it('keeps the last good CSS when the edited config has a syntax error', async () => {
    const { hotUpdate, css } = await startProject(null, "module.exports = { extend: { colors: { brand: '#ff6b35' } } };");
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    writeFileSync(join(dir, 'kbach.config.js'), 'module.exports = { extend: { colors: { brand: ', 'utf-8');
    await hotUpdate(join(dir, 'kbach.config.js'));
    expect(css()).toContain('--color-brand-rgb: 255,107,53');
    expect(String(warn.mock.calls[0]?.[0])).toContain("Couldn't reload kbach.config");
  });
});

// The warning names the fix: Tailwind shades map to Kbach's (bg-blue-500 -> bg-blue-6), and a
// one-letter typo gets its correction.
describe('kbach() plugin — unknown-class suggestions', () => {
  let dir: string;

  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
    vi.restoreAllMocks();
  });

  it('suggests the Kbach shade for a Tailwind shade, and a fix for a typo', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kbach-test-'));
    mkdirSync(join(dir, 'src'));
    writeFileSync(join(dir, 'src', 'App.tsx'), '<div className="hover:bg-blue-500 flexx zzqq-made-up" />', 'utf-8');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const plugin = kbach();
    await (plugin.configResolved as (r: { root: string }) => Promise<void>)({ root: dir });
    (plugin.buildStart as () => void)();

    // eslint-disable-next-line no-control-regex
    const messages = warn.mock.calls.map((c) => String(c[0]).replace(/\x1b\[[0-9;]*m/g, ''));
    const about = (token: string) => messages.find((m) => m.includes('Unknown class ' + token + ' '));
    expect(about('hover:bg-blue-500')).toContain('did you mean hover:bg-blue-6? Kbach color shades run 1–12, not 50–950.');
    expect(about('flexx')).toContain('did you mean flex?');
    expect(about('flexx')).not.toContain('50–950');
    expect(about('zzqq-made-up')).toContain('Typo?');
  });

  // The words of a sentence kept in a template literal ("Read", "about", "co-worker.", "0px", …)
  // are not unknown classes.
  it('warns only for classes written where a class is certain, not for words in other template literals', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kbach-test-'));
    mkdirSync(join(dir, 'src'));
    writeFileSync(
      join(dir, 'src', 'words.ts'),
      [
        'export const read = (title: string) => `Read about ${title.replace(/^This/, "this")}`;',
        'export const made = (tool: string) => `Made with ${tool} as my co-worker.`;',
        'export const margin = (h: number) => ({ rootMargin: `-${h}px 0px 0px 0px` });',
        'export const label = (name: string) => `${name}, home`;',
        'export const base = `grid gap-4`;',
      ].join('\n'),
      'utf-8',
    );
    writeFileSync(
      join(dir, 'src', 'App.tsx'),
      'export const A = ({ on }: { on: boolean }) => <div className={`flex itms-center ${on ? "ring-2" : ""}`}><p className={clsx("p-4", on && "txet-sm")} /></div>;',
      'utf-8',
    );
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const plugin = kbach();
    await (plugin.configResolved as (r: { root: string }) => Promise<void>)({ root: dir });
    (plugin.buildStart as () => void)();

    // eslint-disable-next-line no-control-regex
    const warned = warn.mock.calls.map((c) => String(c[0]).replace(/\x1b\[[0-9;]*m/g, '')).filter((m) => m.includes('Unknown class'));
    for (const word of ['Read', 'about', 'this', 'Made', 'with', 'as', 'my', 'co-worker.', '0px', 'home', 'home,']) {
      expect(warned.find((m) => m.includes('Unknown class ' + word + ' '))).toBeUndefined();
    }
    expect(warned.find((m) => m.includes('Unknown class itms-center '))).toContain('App.tsx:1:');
    expect(warned.find((m) => m.includes('Unknown class txet-sm '))).toBeDefined();
    expect(warned).toHaveLength(2);

    // a class kept in a plain template literal still gets its CSS
    const css = readFileSync(join(dir, 'src', 'kbach.css'), 'utf-8');
    expect(css).toContain('display: grid');
    expect(css).toContain('.gap-4 {');
  });
});

// A breakpoint from extend.screens, and max-<breakpoint>, get their @media.
describe('kbach() plugin — breakpoints from kbach.config.js', () => {
  let dir: string;

  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  it('wraps a custom breakpoint and max-<breakpoint> in the right @media query', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kbach-test-'));
    mkdirSync(join(dir, 'src'));
    writeFileSync(join(dir, 'src', 'App.tsx'), '<div className="3xl:flex-row max-md:hidden max-3xl:p-4 hovr:block" />', 'utf-8');

    const plugin = kbach({ config: { extend: { screens: { '3xl': 1920 } } } });
    await (plugin.configResolved as (r: { root: string }) => Promise<void>)({ root: dir });
    (plugin.buildStart as () => void)();

    const css = readFileSync(join(dir, 'src', 'kbach.css'), 'utf-8');
    expect(css).toMatch(/@media \(min-width: 1920px\) \{\s*\.\\33 xl\\:flex-row \{\s*flex-direction: row;/);
    expect(css).toMatch(/@media \(width < 768px\) \{\s*\.max-md\\:hidden \{\s*display: none;/);
    expect(css).toMatch(/@media \(width < 1920px\) \{\s*\.max-3xl\\:p-4 \{/);
    // a misspelled modifier styles nothing, rather than applying always
    expect(css).not.toContain('hovr');
  });
});

// Where kbach.css goes, found with no config: `src/`, `app/` (React Router), or the first include
// folder that exists.
describe('kbach() plugin — CSS file auto-detection', () => {
  let dir: string;

  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  it('finds an already-existing marked kbach.css under a non-"src" include dir with zero config', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kbach-test-'));
    // No `src/`, only `app/` with the marked file, as React Router's framework mode has it.
    mkdirSync(join(dir, 'app'));
    writeFileSync(join(dir, 'app', 'root.tsx'), '<div className="flex" />', 'utf-8');
    writeFileSync(join(dir, 'app', 'kbach.css'), '/* kbach:start */\n/* kbach:end */', 'utf-8');

    const plugin = kbach();
    await (plugin.configResolved as (r: { root: string }) => Promise<void>)({ root: dir });
    expect(() => (plugin.buildStart as () => void)()).not.toThrow();

    const css = readFileSync(join(dir, 'app', 'kbach.css'), 'utf-8');
    expect(css).toContain('display: flex');
  });

  it('falls back to the first include dir that already exists when no marked file is found yet', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kbach-test-'));
    // "app/" exists but has no kbach.css at all yet (a real first-time-setup
    // case) — still no "src/" anywhere.
    mkdirSync(join(dir, 'app'));
    writeFileSync(join(dir, 'app', 'root.tsx'), '<div className="flex" />', 'utf-8');

    const plugin = kbach();
    await (plugin.configResolved as (r: { root: string }) => Promise<void>)({ root: dir });
    expect(() => (plugin.buildStart as () => void)()).not.toThrow();

    const css = readFileSync(join(dir, 'app', 'kbach.css'), 'utf-8');
    expect(css).toContain('display: flex');
  });

  it('never crashes even in a genuinely empty project — creates the fallback directory itself', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kbach-test-'));
    // Nothing exists yet at all — not even "src/".
    const plugin = kbach();
    await (plugin.configResolved as (r: { root: string }) => Promise<void>)({ root: dir });
    expect(() => (plugin.buildStart as () => void)()).not.toThrow();

    const css = readFileSync(join(dir, 'src', 'kbach.css'), 'utf-8');
    expect(css).toContain('kbach:start');
  });

  it('an explicit cssFile always wins over auto-detection', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kbach-test-'));
    mkdirSync(join(dir, 'app'));
    writeFileSync(join(dir, 'app', 'root.tsx'), '<div className="flex" />', 'utf-8');
    // A marked file exists under "app/" — auto-detection would normally
    // pick it — but an explicit cssFile should override that entirely.
    writeFileSync(join(dir, 'app', 'kbach.css'), '/* kbach:start */\n/* kbach:end */', 'utf-8');

    const plugin = kbach({ cssFile: 'custom/styles.css' });
    await (plugin.configResolved as (r: { root: string }) => Promise<void>)({ root: dir });
    (plugin.buildStart as () => void)();

    const css = readFileSync(join(dir, 'custom', 'styles.css'), 'utf-8');
    expect(css).toContain('display: flex');
  });
});

// add and unlink come from the watcher; handleHotUpdate only fires for edits.
describe('kbach() plugin — configureServer add/unlink handling', () => {
  let dir: string;

  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  // Just the part of Vite's dev server the plugin uses: watcher listeners and 'change'.
  function fakeServer() {
    const listeners: Record<string, ((file: string) => void)[]> = {};
    return {
      watcher: {
        on(event: string, cb: (file: string) => void) {
          (listeners[event] ??= []).push(cb);
        },
        emit: () => undefined,
      },
      trigger(event: string, file: string) {
        for (const cb of listeners[event] ?? []) cb(file);
      },
    };
  }

  it('adds a newly created file\'s classes to kbach.css', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kbach-test-'));
    mkdirSync(join(dir, 'src'));
    writeFileSync(join(dir, 'src', 'App.tsx'), '<div className="flex" />', 'utf-8');

    const plugin = kbach();
    await (plugin.configResolved as (r: { root: string }) => Promise<void>)({ root: dir });
    (plugin.buildStart as () => void)();

    const server = fakeServer();
    (plugin.configureServer as unknown as (s: typeof server) => void)(server);

    const newFile = join(dir, 'src', 'New.tsx');
    writeFileSync(newFile, '<div className="italic" />', 'utf-8');
    vi.useFakeTimers();
    server.trigger('add', newFile);
    vi.advanceTimersByTime(CSS_SYNC_DEBOUNCE_MS);
    vi.useRealTimers();

    const css = readFileSync(join(dir, 'src', 'kbach.css'), 'utf-8');
    expect(css).toContain('font-style: italic');
  });

  it("removes a deleted file's classes from kbach.css", async () => {
    dir = mkdtempSync(join(tmpdir(), 'kbach-test-'));
    mkdirSync(join(dir, 'src'));
    writeFileSync(join(dir, 'src', 'App.tsx'), '<div className="flex" />', 'utf-8');
    const goingAwayFile = join(dir, 'src', 'GoingAway.tsx');
    writeFileSync(goingAwayFile, '<div className="italic" />', 'utf-8');

    const plugin = kbach();
    await (plugin.configResolved as (r: { root: string }) => Promise<void>)({ root: dir });
    (plugin.buildStart as () => void)();

    let css = readFileSync(join(dir, 'src', 'kbach.css'), 'utf-8');
    expect(css).toContain('font-style: italic');

    const server = fakeServer();
    (plugin.configureServer as unknown as (s: typeof server) => void)(server);
    rmSync(goingAwayFile);
    vi.useFakeTimers();
    server.trigger('unlink', goingAwayFile);
    vi.advanceTimersByTime(CSS_SYNC_DEBOUNCE_MS);
    vi.useRealTimers();

    css = readFileSync(join(dir, 'src', 'kbach.css'), 'utf-8');
    expect(css).not.toContain('font-style: italic');
    expect(css).toContain('display: flex');
  });

  it('ignores non-JS/TSX files and anything under node_modules', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kbach-test-'));
    mkdirSync(join(dir, 'src'));
    writeFileSync(join(dir, 'src', 'App.tsx'), '<div className="flex" />', 'utf-8');

    const plugin = kbach();
    await (plugin.configResolved as (r: { root: string }) => Promise<void>)({ root: dir });
    (plugin.buildStart as () => void)();

    const server = fakeServer();
    (plugin.configureServer as unknown as (s: typeof server) => void)(server);

    // Neither may throw or touch kbach.css: the file isn't there.
    expect(() => server.trigger('add', join(dir, 'src', 'notes.md'))).not.toThrow();
    expect(() => server.trigger('add', join(dir, 'node_modules', 'x', 'index.tsx'))).not.toThrow();

    const css = readFileSync(join(dir, 'src', 'kbach.css'), 'utf-8');
    expect(css).toContain('display: flex');
  });
});

// The watcher reports every file under the root, a build's output included (minified three.js once
// became broken rules). It must read only what the first scan reads.
describe('kbach() plugin — dev server reads only the scanned source folders', () => {
  let dir: string;
  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  it('ignores a build output and other folders the initial scan skips; still reads a new source file', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kbach-test-'));
    mkdirSync(join(dir, 'src'));
    mkdirSync(join(dir, 'build', 'client', 'assets'), { recursive: true });
    writeFileSync(join(dir, 'src', 'App.tsx'), '<div className="flex" />', 'utf-8');
    const bundle = join(dir, 'build', 'client', 'assets', 'three-abc.js');
    // as the minifier wrote it in the real bundle: template literals, which the scanner reads whole
    writeFileSync(bundle, 'Ya=`\\\\[\\\\]\\\\.:\\\\/`,Xa=RegExp(`[\\\\[\\\\]\\\\.:\\\\/]`,`g`),Za=`[^\\\\[\\\\]\\\\.:\\\\/]`,c=`p-8`;', 'utf-8');
    const stray = join(dir, 'scratch.ts');
    writeFileSync(stray, 'const x = "grid";', 'utf-8');

    const plugin = kbach();
    await (plugin.configResolved as (r: { root: string }) => Promise<void>)({ root: dir });
    (plugin.buildStart as () => void)();
    const handlers: Record<string, (file: string) => void> = {};
    const fakeServer = { watcher: { on: (event: string, fn: (file: string) => void) => (handlers[event] = fn), emit: () => undefined } };
    (plugin.configureServer as unknown as (s: typeof fakeServer) => void)(fakeServer);

    vi.useFakeTimers();
    handlers.add!(bundle.replace(/\\/g, '/'));
    handlers.add!(stray);
    await (plugin.handleHotUpdate as unknown as (ctx: { file: string; server: typeof fakeServer }) => Promise<void>)({ file: bundle, server: fakeServer });
    const fresh = join(dir, 'src', 'New.tsx');
    writeFileSync(fresh, '<p className="italic" />', 'utf-8');
    handlers.add!(fresh.replace(/\\/g, '/'));
    vi.advanceTimersByTime(CSS_SYNC_DEBOUNCE_MS);
    vi.useRealTimers();

    const css = readFileSync(join(dir, 'src', 'kbach.css'), 'utf-8');
    expect(css).toContain('display: flex');
    expect(css).toContain('font-style: italic'); // a new file in src/ is still read
    expect(css).not.toMatch(/\.\\\[\\\\/); // no rule from the bundle's regex strings
    expect(css).not.toContain('padding: 2rem'); // nor its p-8
    expect(css).not.toContain('display: grid'); // nor a file outside the scanned folders
  });
});
