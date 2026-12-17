import { describe, it, expect, afterEach, vi } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { execFileSync } from 'child_process';
import { pathToFileURL } from 'url';
import { kbach, CSS_SYNC_DEBOUNCE_MS } from './index';

// Regression coverage for a real bug: Vite's handleHotUpdate/watcher events
// always report forward-slash absolute paths (Vite's own convention, on
// every OS), while the initial scan's path.join produces OS-native
// separators — backslashes on Windows. Without normalizing both to the same
// key before touching `fileTokens`, an edited file gets a SECOND Map entry
// instead of replacing its original one, so its old classes are never
// pruned and silently keep reappearing in kbach.css forever, even after
// they're removed from source — exactly what happened with a shadow color
// left over from an earlier version of a demo page. See index.ts's
// `normPath` for the fix.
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

    // Edit the file, then hot-update it via a forward-slash path — Vite's
    // own convention, regardless of OS — deliberately NOT the same string
    // as `appFile` on Windows, to reproduce the real mismatch.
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
    // The static CSS build extracts every theme color into a `:root`
    // variable (cssVars.ts) — the RGB triplet, not the literal hex, is
    // what actually shows up in the `.bg-brand` rule itself.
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

  it('is a silent no-op when no kbach.config.js exists', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kbach-test-'));
    mkdirSync(join(dir, 'src'));
    writeFileSync(join(dir, 'src', 'App.tsx'), '<div className="flex" />', 'utf-8');

    const plugin = kbach();
    await (plugin.configResolved as (r: { root: string }) => Promise<void>)({ root: dir });
    (plugin.buildStart as () => void)();

    const css = readFileSync(join(dir, 'src', 'kbach.css'), 'utf-8');
    expect(css).toContain('display: flex');
  });
});

// Regression coverage for a real bug: `kbach.config.js` auto-discovery used
// plain CommonJS `require()` unconditionally, which throws outright for any
// project whose nearest package.json has "type": "module" — Node then
// treats every bare ".js" file as ESM by default, and require()-ing a file
// that uses CJS-only `module.exports` syntax in that context fails with
// "ReferenceError: module is not defined in ES module scope", not a
// friendlier "wrong format" error. loadConfigFile now also checks
// `kbach.config.cjs`/`.mjs` explicitly, and falls back from require() to a
// real dynamic import() specifically when it detects this exact mismatch.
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

  // An ESM-type project's kbach.config.js is loaded with import(). That
  // needs a real Node process (vitest's vm sandbox can't import a file
  // outside the project), so this runs the BUILT plugin in a subprocess.
  // (It used to run in-process and only passed because Node 22+ require()s
  // an ES module, so the import() path was never actually exercised.)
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

  it('always loads kbach.config.cjs via require(), regardless of the project\'s own module type', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kbach-test-'));
    mkdirSync(join(dir, 'src'));
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ type: 'module' }), 'utf-8');
    writeFileSync(join(dir, 'src', 'App.tsx'), '<div className="bg-brand" />', 'utf-8');
    writeFileSync(join(dir, 'kbach.config.cjs'), "module.exports = { extend: { colors: { brand: '#ff6b35' } } };", 'utf-8');

    const plugin = kbach();
    await (plugin.configResolved as (r: { root: string }) => Promise<void>)({ root: dir });
    (plugin.buildStart as () => void)();

    const css = readFileSync(join(dir, 'src', 'kbach.css'), 'utf-8');
    expect(css).toContain('--color-brand-rgb: 255,107,53');
  });

  // Not run in-process like the other cases in this block: vitest executes
  // this whole test file through Vite's own SSR module runner (vite-node),
  // which statically rewrites every `import(...)` call it can see in the
  // AST — including `importConfigModule`'s, in index.ts — to route through
  // its own module graph/resolver instead of Node's real dynamic import.
  // That resolver has no reason to know about an arbitrary temp-dir config
  // file outside the project it's serving, and it fails specifically for
  // `.mjs` (confirmed: identical `import(pathToFileURL(...).href)` code
  // succeeds for `.js` in the fallback test above, in this same process —
  // only the `.mjs` extension trips it). This is a vite-node test-harness
  // artifact, not a product bug — verified separately below via a real
  // `node` subprocess, bypassing vite-node's interception entirely, which
  // is the only way to observe Node's actual, unpatched import() behavior.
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

  it('omits a class that is neither scanned nor safelisted', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kbach-test-'));
    mkdirSync(join(dir, 'src'));
    writeFileSync(join(dir, 'src', 'App.tsx'), '<div className="flex" />', 'utf-8');

    const plugin = kbach();
    await (plugin.configResolved as (r: { root: string }) => Promise<void>)({ root: dir });
    (plugin.buildStart as () => void)();

    const css = readFileSync(join(dir, 'src', 'kbach.css'), 'utf-8');
    expect(css).not.toContain('.sr-only');
  });
});

// Regression coverage for a real bug: a mode-aware color
// (`page: { light, dark }`) written as a plain `className="bg-page"` got NO
// rule in kbach.css. The engine expanded it into `bg-[#…] dark:bg-[#…]` and
// wrote rules only for those expanded classes, which nothing on the page
// used (only kb() and the jsx-runtime hand the expanded string back as the
// className). The built-in `surface`/`card`/... colors hit it too.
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

// Editing kbach.config.js used to need a dev-server restart: the theme was
// read once, in configResolved, and Node's module cache would have served
// the old file anyway.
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

  // An ES-module config reloads through a cache-busted import(), which only
  // a real Node process has (vitest runs this file in a vm sandbox without
  // one), so this runs the BUILT plugin in a node subprocess. Regression:
  // Node 22+ require()s an ES module into the ESM cache, where clearing
  // require.cache didn't reach it, so the reload read the old file.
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

// The unknown-class warning names the fix: Tailwind CSS shades map to
// Kbach's (bg-blue-500 -> bg-blue-6, the most common wrong class), and a
// one-character typo gets its one-edit correction, both from the engine.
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

  // Reported from a React Router app (2026-12-17): every word of a sentence kept in a template
  // literal was warned about as an unknown class ("Read", "about", "co-worker.", "0px", …).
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

// Regression coverage: a breakpoint added in kbach.config.js
// (extend.screens) and max-<breakpoint> used to compile with NO @media
// wrapper, so `3xl:flex-row` / `max-md:hidden` applied at every width.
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

// Regression coverage for a real bug: mainCSSFile() was hardcoded to
// "src/kbach.css" regardless of the project's actual source root, so any
// framework using a different convention (React Router v7's framework
// mode uses "app/", not "src/") failed outright at buildStart with an
// ENOENT trying to write into a "src/" directory that simply didn't exist.
// findMainCSSFile now auto-detects the right location with zero config —
// see these tests for each tier of that detection, and its own doc
// comment (vite-plugin/index.ts) for the full tier order.
describe('kbach() plugin — CSS file auto-detection', () => {
  let dir: string;

  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  it('finds an already-existing marked kbach.css under a non-"src" include dir with zero config', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kbach-test-'));
    // No "src/" anywhere — only "app/", matching React Router v7's
    // framework mode, with the marker file already created there (the one
    // manual step this plugin still expects).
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

  it('still defaults to src/kbach.css for a normal project layout', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kbach-test-'));
    mkdirSync(join(dir, 'src'));
    writeFileSync(join(dir, 'src', 'App.tsx'), '<div className="flex" />', 'utf-8');

    const plugin = kbach();
    await (plugin.configResolved as (r: { root: string }) => Promise<void>)({ root: dir });
    (plugin.buildStart as () => void)();

    const css = readFileSync(join(dir, 'src', 'kbach.css'), 'utf-8');
    expect(css).toContain('display: flex');
  });
});

// configureServer wires up 'add'/'unlink' watcher events — separate from
// handleHotUpdate above, which Vite only fires for edits (type === "update")
// to an already-existing file, never for a file being created or deleted.
describe('kbach() plugin — configureServer add/unlink handling', () => {
  let dir: string;

  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  // Minimal fake mirroring the one piece of Vite's dev-server `watcher`
  // this plugin actually uses: registering 'add'/'unlink' listeners
  // (configureServer) and later emitting 'change' to itself
  // (syncMainCSSFile, on every sync — asserted separately from the emitted
  // event's effect, which is Vite's own concern, not this plugin's).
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

    // Neither call should throw or touch kbach.css, despite matching
    // filenames that don't exist on disk — the extension/path guards must
    // reject them before any read is attempted.
    expect(() => server.trigger('add', join(dir, 'src', 'notes.md'))).not.toThrow();
    expect(() => server.trigger('add', join(dir, 'node_modules', 'x', 'index.tsx'))).not.toThrow();

    const css = readFileSync(join(dir, 'src', 'kbach.css'), 'utf-8');
    expect(css).toContain('display: flex');
  });
});

// 2026-12-17: the dev server's watcher reports every file under the root. A production build
// written while it ran (build/client/assets/three-….js) was scanned, and three.js's minified
// "[\\[\\]\\.:\\/]" became two broken rules in a portfolio's kbach.css. The watcher and hot
// update now read only what the initial scan does.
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
