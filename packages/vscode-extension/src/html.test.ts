// Plain HTML pages (2026-12-06, the user: "one big problem with kbach IntelliSense: it doesn't work
// with plain html"). Before, an .html file got no completion, hover or checks: the extension only
// registered JS/TS, and its scanner only knew className= and clsx(.
import { mkdtempSync, rmSync, writeFileSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { scanClassStrings, scanClassTokens, documentKind } from './scanTokens';
import { isInsideHtmlClassContext } from './completionContext';
import { configScriptSources, evalWindowConfig, inlineConfigScript, pageLoadsKbach, projectHasKbach, setsWindowConfig } from './htmlConfig';
import { isKnownToken, resolveHtmlThemeJson, resolveThemeJsonForDir, invalidateThemeJsonForRoot } from './engine';
import { loadConfigFile } from './kbachConfigLoader';

const texts = (html: string) => scanClassStrings(html, 'html').map((s) => s.text);

describe('documentKind', () => {
  it('reads html as a page, everything else as JS', () => {
    expect(documentKind('html')).toBe('html');
    expect(documentKind('typescriptreact')).toBe('js');
  });
});

describe('scanning an HTML page', () => {
  it('finds every class attribute, with where its text is', () => {
    const html = '<!doctype html>\n<body class="bg-white">\n  <div id="x" class="p-4 hover:(bg-blue-6 text-white)">Hi</div>\n</body>';
    const strings = scanClassStrings(html, 'html');
    expect(strings.map((s) => s.text)).toEqual(['bg-white', 'p-4 hover:(bg-blue-6 text-white)']);
    for (const s of strings) expect(html.slice(s.start, s.start + s.text.length)).toBe(s.text);
    expect(scanClassTokens(html, 'html').map((t) => t.token)).toEqual(['bg-white', 'p-4', 'hover:bg-blue-6', 'hover:text-white']);
  });

  it('reads single quotes, no quotes, upper case, spaces around =, a value over several lines and a > inside it', () => {
    expect(texts("<p class='mt-2'>")).toEqual(['mt-2']);
    expect(texts('<p class=mt-2>')).toEqual(['mt-2']);
    expect(texts('<P CLASS = "mt-2">')).toEqual(['mt-2']);
    expect(texts('<div class="flex\n  gap-4">')).toEqual(['flex\n  gap-4']);
    expect(texts('<ul class="[&>li]:mt-2 *:p-1">')).toEqual(['[&>li]:mt-2 *:p-1']);
  });

  it('leaves prose, comments, other attributes and template syntax alone', () => {
    // an apostrophe in text used to be the JS scanner's problem: here it's just text
    expect(texts("<p>Don't use class=\"nope\" in text</p><p class=\"mt-2\">it's fine</p>")).toEqual(['mt-2']);
    expect(texts('<!-- <div class="old-1"> --><div class="p-2">')).toEqual(['p-2']);
    expect(texts('<div data-class="x" :class="{ a: b }" [class.on]="c" classname="y">')).toEqual([]);
    expect(texts('<li class="{% if on %}active{% endif %} p-2"><li class="{{ cls }}"><li class={x}>')).toEqual([]);
    expect(texts('<style>.a{}</style><textarea><b class="x"></b></textarea><title>a < b</title>')).toEqual([]);
  });

  it('reads an inline script as JS, with classList calls', () => {
    const html = [
      '<script>',
      "  const on = 1 < 2; el.classList.add('hidden', 'md:block');",
      "  el.classList.toggle('opacity-50', on);",
      "  el.classList.replace('p-2', 'p-4');",
      "  // el.classList.add('commented-out')",
      "  const v = clsx('rounded', on && 'shadow');",
      '</script>',
      '<script type="application/json">{"class": "nope"}</script>',
      '<script type="importmap">{"imports": {"clsx(": "x"}}</script>',
    ].join('\n');
    expect(texts(html)).toEqual(['hidden', 'md:block', 'opacity-50', 'p-2', 'p-4', 'rounded', 'shadow']);
  });

  it('still reads JS files as before (no class= there, no classList)', () => {
    const js = 'const a = <div className="p-4" class="nope" />; el.classList.add("hook");';
    expect(scanClassStrings(js).map((s) => s.text)).toEqual(['p-4']);
  });
});

describe('completion in an HTML page', () => {
  const at = (before: string) => isInsideHtmlClassContext(before);
  it('offers classes inside a class attribute', () => {
    expect(at('<div class="')).toBe(true);
    expect(at('<div id="a" class="p-4 hover:')).toBe(true);
    expect(at("<div\n  class='flex\n  gap-")).toBe(true);
    expect(at('<ul class="[&>li]:mt-2 ')).toBe(true);
    expect(at("<p>Don't stop</p>\n<p class=\"")).toBe(true);
  });
  it('not anywhere else', () => {
    expect(at('<div class="p-4">text ')).toBe(false);
    expect(at('<div id="')).toBe(false);
    expect(at('<div class="p-4" ')).toBe(false);
    expect(at('<!-- <div class="')).toBe(false);
    expect(at('a < b and "')).toBe(false);
  });
  it('in a script: clsx and classList calls', () => {
    expect(at("<script>\n el.classList.add('")).toBe(true);
    expect(at("<script>\n el.classList.add('hidden', '")).toBe(true);
    expect(at("<script>\n el.classList.toggle('a', on) && '")).toBe(false);
    expect(at("<script>\n clsx('p-4', '")).toBe(true);
    expect(at("<script>\n const s = '")).toBe(false);
    expect(at("<script>x</script>\n<div class=\"")).toBe(true);
  });
});

describe("an HTML page's window.kbachConfig", () => {
  let dir: string;
  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  it('reads an inline config script and a script src, comments and other sites aside', () => {
    const page = [
      '<!-- <script>window.kbachConfig = { old: 1 };</script> -->',
      '<script src="https://cdn.jsdelivr.net/npm/@kbach/browser"></script>',
      '<script src="./js/kbach.config.js?v=2"></script>',
      '<script src="https://example.com/kbach.config.js"></script>',
      "<script>window.kbachConfig = { darkMode: 'class' };</script>",
    ].join('\n');
    expect(inlineConfigScript(page)).toBe("window.kbachConfig = { darkMode: 'class' };");
    expect(configScriptSources(page)).toEqual(['./js/kbach.config.js']);
  });

  it('runs one with a window, and keeps what it set even when the script goes on to use the page', () => {
    expect(evalWindowConfig("window.kbachConfig = { extend: { colors: { brand: '#ff6b35' } } };", 'x.js')).toEqual({ extend: { colors: { brand: '#ff6b35' } } });
    expect(evalWindowConfig("window.kbachConfig = { darkMode: 'class' }; document.documentElement.classList.add('x');", 'x.js')).toEqual({ darkMode: 'class' });
    expect(() => evalWindowConfig('const nothing = 1;', 'x.js')).toThrow(/window\.kbachConfig/);
    expect(setsWindowConfig('window.kbachConfig = {}')).toBe(true);
    expect(setsWindowConfig('module.exports = {}; // window.kbachConfig = {}')).toBe(false);
  });

  it('gives a page its own colors: inline, from its script src (re-read when the file changes), else the default web theme', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kbach-html-'));
    const page = join(dir, 'index.html');
    const inline = "<script>window.kbachConfig = { extend: { colors: { brand: '#ff6b35' } } };</script><div class=\"bg-brand\">";
    expect(isKnownToken('bg-brand', await resolveHtmlThemeJson(inline, page))).toBe(true);

    writeFileSync(join(dir, 'kbach.config.js'), "window.kbachConfig = { extend: { colors: { ink: '#111111' } } };");
    const linked = '<script src="kbach.config.js"></script><script src="https://cdn.jsdelivr.net/npm/@kbach/browser"></script>';
    const first = await resolveHtmlThemeJson(linked, page);
    expect(isKnownToken('text-ink', first)).toBe(true);
    expect(isKnownToken('text-paper', first)).toBe(false);
    writeFileSync(join(dir, 'kbach.config.js'), "window.kbachConfig = { extend: { colors: { paper: '#fafafa' } } };");
    utimesSync(join(dir, 'kbach.config.js'), new Date(), new Date(Date.now() + 5000));
    expect(isKnownToken('text-paper', await resolveHtmlThemeJson(linked, page))).toBe(true);

    // no config of its own: @kbach/react's default theme (what the CDN script uses), surface included
    expect(isKnownToken('bg-surface', await resolveHtmlThemeJson('<div class="bg-surface">', join(dir, 'other.html')))).toBe(true);
  });

  it('a root kbach.config.js written for the browser loads instead of failing on window', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kbach-html-root-'));
    writeFileSync(join(dir, 'package.json'), '{"name":"site"}');
    writeFileSync(join(dir, 'kbach.config.js'), "window.kbachConfig = { extend: { colors: { brand: '#123456' } } };");
    expect(await loadConfigFile(dir)).toEqual({ extend: { colors: { brand: '#123456' } } });
    invalidateThemeJsonForRoot(dir);
    expect(isKnownToken('bg-brand', await resolveThemeJsonForDir(dir, { web: true }))).toBe(true);
  });
});

describe('which HTML pages the extension works in', () => {
  // it starts for every .html file: a page on other CSS mustn't get every class flagged
  it('a page that loads Kbach, or sets or loads its config', () => {
    expect(pageLoadsKbach('<script src="https://cdn.jsdelivr.net/npm/@kbach/browser@beta"></script>')).toBe(true);
    expect(pageLoadsKbach('<script src="./vendor/kbach.min.js"></script>')).toBe(true);
    expect(pageLoadsKbach('<script>window.kbachConfig = {};</script>')).toBe(true);
    expect(pageLoadsKbach('<script src="kbach.config.js"></script>')).toBe(true);
  });
  it('not a page on other CSS, nor one whose Kbach script is commented out', () => {
    expect(pageLoadsKbach('<link rel="stylesheet" href="bootstrap.css"><div class="container row">')).toBe(false);
    expect(pageLoadsKbach('<!-- <script src="https://cdn.jsdelivr.net/npm/@kbach/browser"></script> -->')).toBe(false);
    expect(pageLoadsKbach('<script src="/js/notkbach.js"></script>')).toBe(false);
  });
  it('a project with a kbach.config.* or an @kbach/* package', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kbach-html-project-'));
    try {
      expect(projectHasKbach(dir)).toBe(false);
      writeFileSync(join(dir, 'package.json'), '{"devDependencies":{"vite":"6"}}');
      expect(projectHasKbach(dir)).toBe(false);
      writeFileSync(join(dir, 'package.json'), '{"dependencies":{"@kbach/react":"1.1.1"}}');
      expect(projectHasKbach(dir)).toBe(true);
      writeFileSync(join(dir, 'package.json'), '{}');
      writeFileSync(join(dir, 'kbach.config.js'), 'module.exports = {};');
      expect(projectHasKbach(dir)).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
