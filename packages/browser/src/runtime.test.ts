import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createRequire } from 'node:module';

// The real Rust engine (Node-target WASM build), in place of the browser
// loader. Everything else (kb() injection, theme, color variables, dark
// mode) is the real module.
vi.mock('../../react/src/wasmLoader', async () => {
  // Resolved from @kbach/react's wasmLoader.ts, the same copy the real bundle uses (see scripts/copy-wasm.mjs).
  // A plain path, not `new URL(...)`: under jsdom the global URL is jsdom's, which createRequire rejects.
  const { dirname, join } = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const reactLoader = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'react', 'src', 'wasmLoader.ts');
  const { generate_css, expand_groups } = createRequire(reactLoader)('@kbach/core-engine/node') as {
    generate_css(classString: string, themeJson: string): string;
    expand_groups(classString: string): string;
  };
  return {
    initKbach: () => Promise.resolve(),
    initKbachFrom: vi.fn(() => Promise.resolve()),
    isKbachReady: () => true,
    generateCss: generate_css,
    expandGroups: expand_groups,
  };
});

import { startKbachCdn, HOLD_TRANSITIONS_CSS } from './runtime';
import { initKbachFrom } from '../../react/src/wasmLoader';
import { _resetForTests as resetKb } from '../../react/src/kb';
import { _resetForTests as resetColorVariables } from '../../react/src/colorVariables';
import { setTheme, defaultTheme } from '../../react/src/theme';

const css = () =>
  Array.from(document.querySelectorAll('style'))
    .map((el) => Array.from(el.sheet?.cssRules ?? []).map((r) => r.cssText).join('\n') || el.textContent)
    .join('\n');
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  resetKb();
  resetColorVariables();
  setTheme(defaultTheme);
  document.documentElement.className = '';
  document.documentElement.removeAttribute('data-theme');
  document.body.innerHTML = '';
  document.querySelectorAll('style[data-kbach-hold]').forEach((s) => s.remove());
});

describe('startKbachCdn', () => {
  it('styles classes already on the page once the engine is ready, and loads the wasm from the given URL', async () => {
    document.body.innerHTML = '<div class="p-4 bg-blue-6 page-own-class"><svg class="w-4"></svg></div>';
    const api = startKbachCdn({ document, wasmUrl: 'https://cdn.example/kbach_core_engine_bg.wasm' });
    await api.ready;
    expect(initKbachFrom).toHaveBeenCalledWith('https://cdn.example/kbach_core_engine_bg.wasm');
    expect(css()).toMatch(/\.p-4\s*\{[^}]*padding:\s*16px/);
    expect(css()).toContain('.bg-blue-6');
    // SVG elements: className is an SVGAnimatedString, read via getAttribute
    expect(css()).toMatch(/\.w-4\s*\{/);
  });

  it('styles elements added later and class attributes changed later', async () => {
    const api = startKbachCdn({ document, wasmUrl: 'x.wasm' });
    await api.ready;

    const el = document.createElement('section');
    el.innerHTML = '<p class="mt-2">nested</p>';
    el.className = 'flex';
    document.body.appendChild(el);
    await settle();
    expect(css()).toMatch(/\.flex\s*\{[^}]*display:\s*flex/);
    expect(css()).toMatch(/\.mt-2\s*\{/);

    el.setAttribute('class', 'gap-3');
    await settle();
    expect(css()).toMatch(/\.gap-3\s*\{/);
  });

  it('turns a variant group into its flat classes on the page, and styles them (2026-11-28)', async () => {
    // a browser splits a class attribute on spaces: a group can't match a selector as written
    document.body.innerHTML = '<a id="a" class="p-4 hover:(bg-blue-7 shadow-lg) dark:(text-white hover:underline)">x</a>';
    const api = startKbachCdn({ document, wasmUrl: 'x.wasm' });
    await api.ready;
    expect(document.getElementById('a')!.getAttribute('class')).toBe('p-4 hover:bg-blue-7 hover:shadow-lg dark:text-white dark:hover:underline');
    expect(css()).toContain('.hover\\:bg-blue-7:hover');
    expect(css()).toContain('.hover\\:shadow-lg:hover');
    expect(css()).toContain('.dark\\:hover\\:underline:hover');

    // one added later, and a class attribute changed later, too
    const b = document.createElement('p');
    b.className = 'md:(px-8 py-3)';
    document.body.appendChild(b);
    await settle();
    expect(b.getAttribute('class')).toBe('md:px-8 md:py-3');
    b.setAttribute('class', 'focus:(ring-2 ring-sky-6)');
    await settle();
    expect(b.getAttribute('class')).toBe('focus:ring-2 focus:ring-sky-6');
    expect(css()).toContain('.focus\\:ring-sky-6:focus');
    // a class attribute without a group is never rewritten
    const c = document.createElement('div');
    c.className = 'page-own  p-2';
    document.body.appendChild(c);
    await settle();
    expect(c.getAttribute('class')).toBe('page-own  p-2');
  });

  it('styles a compose name from the config under its own name, and leaves it on the page (2026-11-29)', async () => {
    document.body.innerHTML = '<button id="b" class="btn-primary md:btn">x</button>';
    const api = startKbachCdn({
      document,
      wasmUrl: 'x.wasm',
      config: { compose: { btn: 'px-4 py-2 rounded-lg', 'btn-primary': 'btn bg-blue-6 hover:(bg-blue-7)' } },
    });
    await api.ready;
    expect(document.getElementById('b')!.getAttribute('class')).toBe('btn-primary md:btn');
    expect(css()).toMatch(/\.btn-primary\s*\{[^}]*padding-left:\s*16px/);
    expect(css()).toContain('.btn-primary:hover');
    expect(css()).toMatch(/\.md\\:btn\s*\{[^}]*padding/);
  });

  it('applies the config: custom colors resolve, mode-aware colors use a CSS variable, and the page class is never rewritten', async () => {
    document.body.innerHTML = '<div id="t" class="bg-brand bg-panel"></div>';
    const api = startKbachCdn({
      document,
      wasmUrl: 'x.wasm',
      config: { darkMode: 'class', extend: { colors: { brand: '#ff6b35', panel: { light: '#ffffff', dark: '#000000' } } } },
    });
    await api.ready;
    expect(css()).toContain('.bg-brand');
    expect(css()).toMatch(/\.bg-panel\s*\{[^}]*var\(--kb-color-panel\)/);
    expect(css()).toMatch(/\.dark\s*\{[^}]*--kb-color-panel:\s*0,\s*0,\s*0/);
    expect(document.getElementById('t')!.getAttribute('class')).toBe('bg-brand bg-panel');
  });

  it('applies an opacity suffix to a mode-aware color (regression: bg-card/80 rendered opaque)', async () => {
    document.body.innerHTML = '<div class="bg-card/80 text-card/50"></div>';
    const api = startKbachCdn({
      document,
      wasmUrl: 'x.wasm',
      config: { extend: { colors: { card: { light: '#ffffff', dark: '#151b2b' } } } },
    });
    await api.ready;
    // jsdom's CSSOM drops color-mix() values, so check the rule source text the engine produced
    const { generate_css } = await import('../../react/src/wasmLoader').then((m) => ({ generate_css: m.generateCss }));
    const { getThemeJson } = await import('../../react/src/theme');
    const rule = JSON.parse(generate_css('bg-card/80', getThemeJson())).rules[0].rule as string;
    expect(rule).toContain('color-mix(in srgb, rgb(var(--kb-color-card)) 80%, transparent)');
  });

  it('runs config keyframes: animate-<name> writes the animation and its @keyframes', async () => {
    document.body.innerHTML = '<div class="animate-wiggle"></div><p class="hover:animate-[wiggle_2s]"></p>';
    const api = startKbachCdn({
      document,
      wasmUrl: 'x.wasm',
      config: { extend: { keyframes: { wiggle: { '0%, 100%': { transform: 'rotate(-3deg)' }, '50%': { transform: 'rotate(3deg)' } } }, animation: { wiggle: 'wiggle 1s ease-in-out infinite' } } },
    });
    await api.ready;
    expect(css()).toMatch(/@keyframes wiggle\s*\{/);
    expect(css()).toMatch(/\.animate-wiggle\s*\{[^}]*animation:\s*wiggle 1s ease-in-out infinite/);
  });

  it('config() re-styles the page against the new theme', async () => {
    document.body.innerHTML = '<div class="bg-brand"></div>';
    const api = startKbachCdn({ document, wasmUrl: 'x.wasm' });
    await api.ready;
    expect(css()).not.toContain('.bg-brand');

    api.config({ extend: { colors: { brand: '#ff6b35' } } });
    expect(css()).toContain('.bg-brand');
  });

  it('setMode/toggle drive the configured dark-mode strategy on <html>', async () => {
    const api = startKbachCdn({ document, wasmUrl: 'x.wasm', config: { darkMode: 'attribute' } });
    await api.ready;
    api.setMode('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    api.toggle();
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
  });

  it('does not touch the engine for classes it has already resolved', async () => {
    document.body.innerHTML = '<div class="p-4"></div>';
    const api = startKbachCdn({ document, wasmUrl: 'x.wasm' });
    await api.ready;
    const before = css();
    const again = document.createElement('div');
    again.className = 'p-4';
    document.body.appendChild(again);
    await settle();
    expect(css()).toBe(before);
  });

  // Regression: with the CDN, every transition played on every reload. The CSS arrives after the page has
  // drawn unstyled, so an element with transition-colors animated from the browser's default colors to its
  // own. Transitions are held off until the first styles are in, then come back for later changes.
  it('holds transitions off until the first styles are in, then gives them back', async () => {
    document.body.innerHTML = '<button class="bg-blue-6 transition-colors duration-300"></button>';
    const hold = () => document.querySelectorAll('style[data-kbach-hold]');
    let finish!: () => void;
    vi.mocked(initKbachFrom).mockImplementationOnce(() => new Promise<void>((resolve) => (finish = resolve)));
    const api = startKbachCdn({ document, wasmUrl: 'x.wasm' });
    expect(hold()).toHaveLength(1);
    expect(hold()[0].textContent).toBe(HOLD_TRANSITIONS_CSS);
    finish();
    await api.ready;
    // the page's styles are written while the hold is still there
    expect(css()).toContain('.transition-colors');
    expect(hold()).toHaveLength(1);
    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(hold()).toHaveLength(0);
  });

  it("gives transitions back even when the engine can't load", async () => {
    vi.mocked(initKbachFrom).mockImplementationOnce(() => Promise.reject(new Error('404')));
    const api = startKbachCdn({ document, wasmUrl: 'missing.wasm' });
    await expect(api.ready).rejects.toThrow('404');
    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(document.querySelectorAll('style[data-kbach-hold]')).toHaveLength(0);
  });
});
