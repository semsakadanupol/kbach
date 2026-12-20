// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { createElement } from 'react';
import { themeScript } from './themeScript';
import { KbachThemeScript } from './KbachThemeScript';

// The no-flash theme script, run the way a browser runs an inline <script> in <head>: on a fresh
// <html>, with a saved choice (or none) and the system setting stubbed.
const html = document.documentElement;
function run(script: string, { saved, systemDark = false }: { saved?: string | null; systemDark?: boolean } = {}) {
  html.className = '';
  html.removeAttribute('data-theme');
  if (saved == null) window.localStorage.removeItem('kbach-theme');
  else window.localStorage.setItem('kbach-theme', saved);
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('dark') && systemDark }));
  new Function(script)();
  return { cls: html.className, attr: html.getAttribute('data-theme') };
}

beforeEach(() => {
  vi.unstubAllGlobals();
});

describe('themeScript', () => {
  it('applies the saved choice, for the class strategy', () => {
    expect(run(themeScript({ darkMode: 'class' }), { saved: 'dark' })).toEqual({ cls: 'dark', attr: null });
    expect(run(themeScript({ darkMode: 'class' }), { saved: 'light', systemDark: true })).toEqual({ cls: 'light', attr: null });
  });

  it('applies the saved choice, for the attribute strategy', () => {
    expect(run(themeScript({ darkMode: 'attribute' }), { saved: 'dark' })).toEqual({ cls: '', attr: 'dark' });
    expect(run(themeScript({ darkMode: 'attribute' }), { saved: 'light' })).toEqual({ cls: '', attr: 'light' });
  });

  it('follows the system with no saved choice, or "system", unless defaultMode says otherwise', () => {
    expect(run(themeScript({ darkMode: 'class' }), { systemDark: true }).cls).toBe('dark');
    expect(run(themeScript({ darkMode: 'class' }), { saved: 'system', systemDark: false }).cls).toBe('light');
    expect(run(themeScript({ darkMode: 'class', defaultMode: 'dark' }), { systemDark: false }).cls).toBe('dark');
    // a saved choice still wins over defaultMode, as in darkModeStore
    expect(run(themeScript({ darkMode: 'class', defaultMode: 'dark' }), { saved: 'light' }).cls).toBe('light');
    // a value that isn't a mode is ignored
    expect(run(themeScript({ darkMode: 'class' }), { saved: 'purple', systemDark: true }).cls).toBe('dark');
  });

  it('sets both markers without a strategy (KbachThemeScript), which suits either', () => {
    expect(run(themeScript(), { saved: 'dark' })).toEqual({ cls: 'dark', attr: 'dark' });
  });

  it('never throws: storage that throws, no matchMedia', () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked'); } });
    const script = themeScript({ darkMode: 'class' });
    html.className = '';
    expect(() => new Function(script)()).not.toThrow();
  });
});

describe('KbachThemeScript', () => {
  it('server-renders an inline script that applies the theme', () => {
    const out = renderToString(createElement(KbachThemeScript, { defaultMode: 'dark' }));
    const body = /<script>([\s\S]*)<\/script>/.exec(out)?.[1];
    expect(body).toBe(themeScript({ defaultMode: 'dark' }));
    expect(run(body!, { systemDark: false })).toEqual({ cls: 'dark', attr: 'dark' });
  });
});
