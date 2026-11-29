// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'vite';
import { createRequire } from 'node:module';
import { kbach } from './index';

// (jsdom has no types in this package: just the part used here)
type Dom = { window: Window & typeof globalThis };
const { JSDOM } = createRequire(import.meta.url)('jsdom') as {
  JSDOM: new (html: string, options: { runScripts: string; url: string; beforeParse(window: Window & typeof globalThis): void }) => Dom;
};

/**
 * The no-flash theme script through a real Vite build (2026-11-29): the plugin puts it first in
 * index.html's <head>, and opening the built page with a saved "dark" choice has <html> dark
 * before any of the app's own JavaScript (a module script, which jsdom doesn't even run) could.
 */
async function buildApp(config: string, pluginOptions: Parameters<typeof kbach>[0] = {}) {
  const root = mkdtempSync(join(tmpdir(), 'kbach-theme-script-'));
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'kbach.config.mjs'), config);
  writeFileSync(join(root, 'index.html'), '<!doctype html><html><head><title>t</title></head><body><div id="root"></div><script type="module" src="/src/main.js"></script></body></html>');
  writeFileSync(join(root, 'src', 'kbach.css'), '/* kbach:start */\n/* kbach:end */\n');
  writeFileSync(join(root, 'src', 'main.js'), "import './kbach.css';\ndocument.getElementById('root').className = 'bg-white dark:bg-gray-12';\n");
  await build({ root, logLevel: 'silent', configFile: false, build: { outDir: join(root, 'dist') }, plugins: [kbach(pluginOptions)] });
  const html = readFileSync(join(root, 'dist', 'index.html'), 'utf-8');
  rmSync(root, { recursive: true, force: true });
  return html;
}

function openWith(html: string, saved: string | null) {
  const dom = new JSDOM(html, {
    runScripts: 'dangerously',
    url: 'http://localhost/',
    beforeParse(window) {
      if (saved) window.localStorage.setItem('kbach-theme', saved);
      window.matchMedia = ((q: string) => ({ matches: false, media: q })) as unknown as typeof window.matchMedia;
    },
  });
  const root = dom.window.document.documentElement;
  return { cls: root.className, attr: root.getAttribute('data-theme') };
}

describe('the no-flash theme script in a real Vite build', () => {
  it("with darkMode: 'class', is first in <head> and makes the page dark before the app runs", async () => {
    const html = await buildApp("export default { darkMode: 'class' };");
    const head = /<head>([\s\S]*?)<\/head>/.exec(html)![1]!.trim();
    expect(head.startsWith('<script>')).toBe(true);
    expect(head).toContain("localStorage.getItem('kbach-theme')");
    expect(openWith(html, 'dark')).toEqual({ cls: 'dark', attr: null });
    expect(openWith(html, 'light')).toEqual({ cls: 'light', attr: null });
  }, 60_000);

  it("with darkMode: 'attribute', sets data-theme, and takes the plugin's defaultMode", async () => {
    const html = await buildApp("export default { darkMode: 'attribute' };", { themeScript: { defaultMode: 'dark' } });
    expect(openWith(html, null)).toEqual({ cls: '', attr: 'dark' });
    expect(openWith(html, 'light')).toEqual({ cls: '', attr: 'light' });
  }, 60_000);

  it("leaves index.html alone with darkMode: 'media' (the CSS follows the system) or themeScript: false", async () => {
    expect(await buildApp("export default { darkMode: 'media' };")).not.toContain('kbach-theme');
    expect(await buildApp("export default { darkMode: 'class' };", { themeScript: false })).not.toContain('kbach-theme');
  }, 60_000);
});
