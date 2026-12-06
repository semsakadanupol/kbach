// The project's own CSS (2026-12-06): a class it defines is never flagged as an unknown Kbach class.
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { classesInCss, isUserStylesheet, linkedStylesheets, pageCssClasses } from './userCss';

const names = (css: string) => [...classesInCss(css)].sort();

describe('classesInCss', () => {
  it('reads the classes of every selector', () => {
    expect(names('.card { padding: 1rem } .btn-primary:hover, .nav > .item.active { color: red }')).toEqual(['active', 'btn-primary', 'card', 'item', 'nav']);
    expect(names('@media (min-width: 40.5em) { .hero { margin: 0 } }')).toEqual(['hero']);
    expect(names('.md\\:p-4 { padding: 1rem } .w-1\\/2 { width: 50% }')).toEqual(['md:p-4', 'w-1/2']);
    expect(names('div.box, #id .x_y, ._private, .-neg { }')).toEqual(['-neg', '_private', 'box', 'x_y']);
  });

  it('never reads a value, a string, a url or a comment as a class', () => {
    expect(names('.a { width: 1.5rem; font: 12px/1.5 Arial; background: url(img/bg.png); content: ".nope"; }')).toEqual(['a']);
    expect(names('/* .old { } */ .new { }')).toEqual(['new']);
    expect(names('// .gone { }\n.kept { }')).toEqual(['kept']);
    expect(names('.a { background: url("x.y.png") } @import "theme.css"; @keyframes spin { from { } to { } }')).toEqual(['a']);
  });

  it('SCSS / Less nesting', () => {
    expect(names('.card { &.is-open { } .title { } &-footer { } }')).toEqual(['card', 'is-open', 'title']);
  });
});

describe('which stylesheets count', () => {
  it('CSS, SCSS and Less, not CSS Modules (used as styles.card, never as a string)', () => {
    expect(isUserStylesheet('src/styles.css')).toBe(true);
    expect(isUserStylesheet('src/theme.scss')).toBe(true);
    expect(isUserStylesheet('src/a.less')).toBe(true);
    expect(isUserStylesheet('src/Card.module.css')).toBe(false);
    expect(isUserStylesheet('src/app.ts')).toBe(false);
  });
});

describe("an HTML page's own CSS", () => {
  it("its <style> blocks and the local stylesheets it links, not another site's", () => {
    const dir = mkdtempSync(join(tmpdir(), 'kbach-own-css-'));
    try {
      mkdirSync(join(dir, 'css'));
      writeFileSync(join(dir, 'css', 'site.css'), '.card { } .hero-title { }');
      const page = join(dir, 'index.html');
      const html = [
        '<link rel="stylesheet" href="css/site.css?v=3">',
        '<link rel="stylesheet" href="https://cdn.example.com/bootstrap.css">',
        '<link rel="icon" href="favicon.css">',
        '<link rel="stylesheet" href="missing.css">',
        '<style>.banner { color: red }</style>',
        '<!-- <style>.old { }</style> -->',
      ].join('\n');
      expect(linkedStylesheets(html, page)).toEqual([join(dir, 'css', 'site.css'), join(dir, 'missing.css')]);
      expect([...pageCssClasses(html, page)].sort()).toEqual(['banner', 'card', 'hero-title']);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
