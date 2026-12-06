import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

/**
 * The project's own CSS (2026-12-06, the user: "is it check .css before underline? sometimes
 * users customize the css on their own"): a class a stylesheet of the project defines (`.card`
 * in styles.css) isn't an unknown Kbach class, so it's never underlined. Before, `class="card
 * p-4"` flagged `card`.
 */

/**
 * The class names a stylesheet's selectors define (`.card`, `.btn-primary:hover`, `.md\:p-4`
 * read as `md:p-4`). Only selectors count: the text before each `{`, never a declaration's
 * value (`width: 1.5rem`), a string or a `url(…)`. CSS, SCSS and Less alike (their nesting is
 * braces too); a SCSS `&-suffix` can't be resolved and is skipped.
 */
export function classesInCss(css: string): Set<string> {
  const out = new Set<string>();
  const code = css
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1') // SCSS/Less line comments (not the // of a url)
    .replace(/url\((?:[^()"']|"[^"]*"|'[^']*')*\)/gi, 'url()')
    .replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g, '""');
  // a selector (or an at-rule's prelude) is what runs from the last `{`, `}` or `;` up to a `{`
  const preludes = /([^{};]*)\{/g;
  let m: RegExpExecArray | null;
  while ((m = preludes.exec(code)) !== null) {
    const prelude = m[1]!;
    if (/^\s*@(?:media|supports|container|layer|keyframes|font-face|import|charset|page)\b/i.test(prelude)) continue;
    // `.item.active` is two classes; `\.` inside a name is an escaped dot (`.w-1\.5`), and a name
    // never starts with a digit (`12.5%` in @keyframes)
    const names = /(?<!\\)\.((?:-?[_a-zA-Z]|\\.)(?:[\w-]|\\.)*)/g;
    let c: RegExpExecArray | null;
    while ((c = names.exec(prelude)) !== null) out.add(c[1]!.replace(/\\(.)/g, '$1'));
  }
  return out;
}

/** A stylesheet whose classes reach the page as strings: not a CSS Module (`styles.card`), and CSS/SCSS/Less (indented .sass has no braces to read). */
export function isUserStylesheet(path: string): boolean {
  return /\.(?:css|scss|less)$/i.test(path) && !/\.module\.(?:css|scss|less)$/i.test(path);
}

/** The text of a page's own `<style>` blocks, comments aside. */
export function inlineStyles(html: string): string {
  const page = html.replace(/<!--[\s\S]*?-->/g, '');
  let css = '';
  const re = /<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(page)) !== null) css += m[1] + '\n';
  return css;
}

/** The local files a page's `<link rel="stylesheet" href>` tags load, resolved next to the page (another site's address left out). */
export function linkedStylesheets(html: string, documentPath: string): string[] {
  const page = html.replace(/<!--[\s\S]*?-->/g, '');
  const out: string[] = [];
  for (const tag of page.match(/<link\b[^>]*>/gi) ?? []) {
    if (!/\brel\s*=\s*["']?[^"'>]*\bstylesheet\b/i.test(tag)) continue;
    const href = /\bhref\s*=\s*(["'])([^"']+)\1/i.exec(tag)?.[2]?.trim();
    if (!href || /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(href)) continue;
    out.push(resolve(dirname(documentPath), href.split(/[?#]/)[0]!.replace(/^\/+/, '')));
  }
  return out;
}

/** The classes a page defines itself: its `<style>` blocks and the local stylesheets it links (a file that can't be read is skipped). */
export function pageCssClasses(html: string, documentPath: string): Set<string> {
  const out = classesInCss(inlineStyles(html));
  for (const file of linkedStylesheets(html, documentPath)) {
    try {
      for (const c of classesInCss(readFileSync(file, 'utf-8'))) out.add(c);
    } catch {
      // not there (yet): nothing from it
    }
  }
  return out;
}
