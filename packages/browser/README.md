# @kbach/browser

Kbach from a CDN: one `<script>` tag styles a plain HTML page with Kbach's
utility classes, the same vocabulary as [`@kbach/react`](https://www.npmjs.com/package/@kbach/react).
No build step, no bundler, no React.

## Quick start

```html
<!doctype html>
<html>
  <head>
    <script src="https://cdn.jsdelivr.net/npm/@kbach/browser"></script>
  </head>
  <body>
    <div class="flex items-center gap-4 bg-blue-6 text-white p-4 rounded-lg">
      Hello Kbach
    </div>
  </body>
</html>
```

The script loads the Rust/WASM engine (about 7 KB of JS plus 164 KB of
WASM, compressed), styles every `class` already on the page, and keeps
watching: elements added later and `class` changes are styled
automatically. Pin a version in production
(`https://cdn.jsdelivr.net/npm/@kbach/browser@1.0.0`).
`https://unpkg.com/@kbach/browser` works too.

### Variant groups

`class="hover:(bg-blue-7 shadow-lg)"` is `hover:bg-blue-7 hover:shadow-lg`:
the script rewrites a grouped `class` attribute to the plain classes, then
styles them. Groups nest (`dark:(bg-gray-10 hover:bg-gray-9)`). This is
Kbach's own syntax, not Tailwind CSS's.

### Compose

Name a set of classes in the config and use the name as a class:

```html
<script>
  window.kbachConfig = {
    compose: { btn: 'px-4 py-2 rounded-lg bg-blue-6 text-white hover:(bg-blue-7)' },
  };
</script>
<button class="btn md:px-8">Save</button>
```

The name stays in the page and gets the CSS of its classes; the element's own
classes win over a name's.

## Config

Same shape as `kbach.config.js`. Set it before the
script tag:

```html
<script>
  window.kbachConfig = {
    darkMode: 'class',
    extend: { colors: { brand: '#ff6b35', surface: { light: '#f9fafb', dark: '#111827' } } },
  };
</script>
<script src="https://cdn.jsdelivr.net/npm/@kbach/browser"></script>
```

## Runtime API

`window.Kbach` has:
- `Kbach.ready`: a promise that resolves once the page is styled
- `Kbach.toggle()` / `Kbach.setMode('light' | 'dark' | 'system')`: dark
  mode, persisted (needs `darkMode: 'class'` or `'attribute'`; under the
  default `'media'` the OS decides)
- `Kbach.config({...})`: replace the config and re-style the page
- `Kbach.refresh()`: re-scan the page (rarely needed)

## Self-hosting

Serve `dist/kbach.js` (readable source: minify it as you do your own
scripts) and
`dist/kbach_core_engine_bg.wasm` from the same folder, or point at the
`.wasm` explicitly with `<script src="/kbach.js" data-wasm="/assets/kbach_core_engine_bg.wasm">`.

## Prototypes vs production

`@kbach/browser` resolves classes in the browser, like Tailwind's Play CDN.
That makes it great for prototypes, but the page is unstyled for a moment
while the engine loads. For production apps, use [`@kbach/react`](https://www.npmjs.com/package/@kbach/react)'s
build plugin instead: zero runtime cost and no flash.

<!-- kbach:ai-rules:start -->
## For AI assistants

AI models learned Tailwind CSS, not Kbach. Give your assistant these rules (they're also in `llms.txt` in this package, and `npx @kbach/cli ai` writes them into your project's `AGENTS.md`):

```text
Kbach rules. Follow them in every class you write.

1. Color shades go from 1 (lightest) to 12 (darkest). Never use 50 to 950.
   Convert: 50→1 100→2 200→3 300→4 400→5 500→6 600→7 700→8 800→9 900→10 950→11.
   Write bg-blue-6, text-gray-11, border-slate-3. Never bg-blue-500.
2. Color families: amber blue cyan emerald fuchsia gray green indigo lime
   mauve mist neutral olive orange pink purple red rose sky slate stone taupe
   teal violet yellow zinc. Single colors: white black transparent current
   gold silver bronze copper coal.
3. Every other class follows Tailwind CSS v4.3 names and values: spacing in
   steps of 4px (p-4 is 16px), variants such as hover:, md: and dark:,
   values in square brackets, a slash for opacity (bg-black/50).
   Gradients: bg-linear-to-r from-* via-* to-*.
   Write a variant once for several classes: hover:(bg-blue-7 shadow-lg)
   is hover:bg-blue-7 hover:shadow-lg. Groups nest: md:(p-8 hover:(p-10)).
4. There is no tailwind.config.js, no @tailwind, no @import "tailwindcss",
   no @theme and no @apply. Settings go in kbach.config.js
   (export default { darkMode, theme, extend, compose }). Custom animations
   go in extend.keyframes and extend.animation and are used as
   animate-<name>. To reuse a set of classes, name it in compose:
   { btn: 'px-4 py-2 rounded-lg hover:(bg-blue-7)' } and write className="btn"
   (md:btn works too; the element's own classes win over btn's).
5. Plain HTML page: put <script>window.kbachConfig = { ... }</script> BEFORE
   <script src="https://cdn.jsdelivr.net/npm/@kbach/browser"></script>.
   A theme button calls Kbach.toggle() and needs darkMode: 'class' or
   'attribute' in that config.
6. React with Vite: import { kbach } from '@kbach/react/vite' and add kbach()
   to plugins; import './kbach.css' once in the entry file. Write every class
   in full: never build one from pieces like 'bg-' + color.
7. React Native: '@kbach/react-native/babel-plugin' must be in
   babel.config.js. On a phone there is no grid, no gradients, no filters, no
   transitions or animations, no group-*, peer-*, before: or after:. Use
   flex-row for rows (a View is a column). Values in brackets: px or rem only.
8. Dark mode switches use useTheme() from '@kbach/react' or
   '@kbach/react-native': { mode, isDark, setMode, toggle }.

Full documentation: https://kbach.vercel.app
```
<!-- kbach:ai-rules:end -->

## License

MIT

Tailwind CSS is a trademark of Tailwind Labs Inc. Kbach is an independent
project and is not affiliated with, sponsored by, or endorsed by Tailwind Labs.
See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for the Tailwind CSS
license notice.
