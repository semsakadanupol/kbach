// Checks a built app (Vite's dist/ or Next.js's .next/): what the groups and compose names in
// app/Card.jsx became in the markup/JS, and the CSS each one got.
//   node build-check.mjs <build dir> <label>
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const [dir, label] = process.argv.slice(2);
const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
const files = walk(dir).filter((f) => !/[\\/]cache[\\/]/.test(f));
const read = (re) => files.filter((f) => re.test(f)).map((f) => readFileSync(f, 'utf-8')).join('\n');
const js = read(/\.(js|html)$/);
const css = read(/\.css$/).replace(/\s+/g, ' ');
const fail = [];
const has = (text, s, what) => text.includes(s) || fail.push(`${what}: ${s}`);
const rule = (re, what) => re.test(css) || fail.push(`no CSS rule for ${what}`);

// variant groups: expanded in the shipped code, each class styled
for (const s of ['hover:bg-blue-7 hover:shadow-lg', 'dark:text-white dark:hover:underline', 'md:py-3', 'focus:ring-2 focus:ring-sky-6', 'sm:text-lg! sm:font-bold!']) {
  has(js, s, 'a group was not expanded into');
}
for (const g of ['hover:(', 'dark:(', 'md:(', 'focus:(', 'sm:(']) if (js.includes(g)) fail.push(`a group reached the shipped code: ${g}…`);
rule(/\.hover\\:bg-blue-7:hover/, 'hover:bg-blue-7');
rule(/\.dark\\:hover\\:underline/, 'dark:hover:underline');
rule(/\.focus\\:ring-sky-6/, 'focus:ring-sky-6');
rule(/\.sm\\:text-lg\\! ?\{[^}]*!important/, 'sm:text-lg! (important)');

// compose: the names ship as written, each with its classes' rules under its own selector
has(js, 'btn-primary md:btn px-8', 'compose names were not kept as written');
// padding-left, or the `padding` shorthand a minifier makes of the four sides once they're in one
// block (webpack's CSS minifier does, since kbach.css merges a selector's rules, 1.1.1-beta.4)
const btnPadding = /\.btn-primary ?\{[^}]*padding(?:-left)?:/;
rule(btnPadding, 'btn-primary (its padding)');
rule(/\.btn-primary:hover/, 'btn-primary:hover');
rule(/\.dark \.btn-primary ?\{/, '.dark .btn-primary');
rule(/\.md\\:btn ?\{[^}]*padding/, 'md:btn');
rule(/\.card ?\{[^}]*padding/, 'card');
rule(/\.dark \.card ?\{/, '.dark .card');
if (!(css.indexOf('.px-8') > css.search(btnPadding))) fail.push("px-8 doesn't come after btn-primary's padding, so it wouldn't win");

// the no-flash dark-mode script (1.1.1-beta.6): Vite puts it first in index.html's <head>, and
// Next.js's prerendered page has it from <KbachThemeScript /> in the layout
const head = /<head>([\s\S]*?)<\/head>/.exec(read(/\.html$/))?.[1] ?? '';
if (!head.includes("localStorage.getItem('kbach-theme')")) fail.push('no theme script in the <head> of the built HTML');
else if (/vite/i.test(label) && !head.trim().startsWith('<script>')) fail.push("Vite's theme script isn't first in <head>");

console.log(fail.length ? `FAIL ${label}\n  - ${fail.join('\n  - ')}` : `ok   ${label}`);
process.exitCode = fail.length ? 1 : 0;
