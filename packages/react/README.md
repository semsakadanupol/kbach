# @kbach/react

A utility-first styling engine for React, powered by a Rust/WASM core.
Uses Tailwind CSS-compatible utility class names, plus Kbach's own color
palette.

## Install

```sh
npm install @kbach/react
```

Or skip straight to a working setup: `npx @kbach/cli init` detects Vite
or Next.js, installs this package, and patches `vite.config.ts` /
`postcss.config.js` for you — see [`@kbach/cli`](https://www.npmjs.com/package/@kbach/cli).
The steps below are what it automates, and still the fallback it prints
if your config file's shape is too unusual for it to edit safely.

## Quick start

```ts
// vite.config.ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { kbach } from '@kbach/react/vite';

export default defineConfig({
  plugins: [kbach(), react()],
});
```

That's it — the plugin finds or creates your `kbach.css` on its own,
wherever your source actually lives (`src/`, `app/`, ...; see "Where does
`kbach.css` go?" below if you want to know exactly where or control it).
Import it once from your entry point and render normally:

```tsx
// main.tsx
import { createRoot } from 'react-dom/client';
import App from './App';
import './kbach.css';

createRoot(document.getElementById('root')!).render(<App />);
```

```tsx
<div className="flex items-center gap-4 bg-blue-6 text-white p-4 rounded-lg">
  Hello Kbach
</div>
```

No `initKbach()`/async step before your first render: `className` here is
a plain string prop, resolved entirely by the CSS `@kbach/react/vite`
already generated at build time, same as any other static stylesheet —
nothing here calls into the WASM engine at render time, so there's nothing
to await.

### Where does `kbach.css` go?

You don't need to think about this for the common case — skip to
[React Router](#react-router)/[Next.js](#nextjs) if that's what brought you
here. For everyone else: the plugin looks for a file already containing
`/* kbach:start */`/`/* kbach:end */` markers under each of your `include`
directories (`src`, `app`, `pages`, `components` by default) and the
project root, in that order, and keeps using whichever one it finds. If
none exists yet, it creates `<first-existing-include-dir>/kbach.css` for
you, markers included — you never have to hand-author that file. Pass
`cssFile` to `kbach()` only if you want to pin the location explicitly
(a path outside every `include` dir, or more than one candidate present at
once).

`initKbach()` (still exported from `@kbach/react`) is only needed for two
opt-in features that genuinely do call into the Rust/WASM engine at
runtime: the dynamic [`kb()`](#dynamic-classes) function, and the optional
`@kbach/react/jsx-runtime` (a `jsxImportSource` override that intercepts
*every* element's `className` automatically instead of relying on the
static build). If you use either, `await initKbach()` once before your
first render, same as before.

## Use from a CDN (no build step)

For a plain HTML page with no npm, bundler or React, use
[`@kbach/browser`](https://www.npmjs.com/package/@kbach/browser) instead:
one `<script src="https://cdn.jsdelivr.net/npm/@kbach/browser"></script>`
tag and the same class names just work.

## React Router

React Router is a client-side routing library with no build-tool coupling
of its own, so it layers on top of the exact same Vite + `kbach.css` setup
either way — but which "either way" depends on which of React Router's two
genuinely different modes you're using.

**Library mode** (you call `createRoot` yourself — `createBrowserRouter` +
`<RouterProvider>`, or the classic `<BrowserRouter>` component): needs
nothing beyond the Quick Start above.

```tsx
// main.tsx
import { createRoot } from 'react-dom/client';
import { RouterProvider, createBrowserRouter } from 'react-router';
import './kbach.css';
import Home from './routes/home';
import About from './routes/about';

const router = createBrowserRouter([
  { path: '/', Component: Home },
  { path: '/about', Component: About },
]);

createRoot(document.getElementById('root')!).render(<RouterProvider router={router} />);
```

**Framework mode** (`npx create-react-router@latest` — file-based routing
under `app/`, its own Vite plugin, SSR by default):

```ts
// vite.config.ts
import { reactRouter } from '@react-router/dev/vite';
import { kbach } from '@kbach/react/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [kbach(), reactRouter()],
});
```

Same `kbach()` call as everywhere else — its `app/`-vs-`src/` convention
is exactly what auto-detection (above) exists for, so there's nothing
React-Router-specific to configure. The one real gotcha is unrelated to
Kbach at all: **don't call `createRoot` yourself in `app/root.tsx`** — the
framework's own generated client/server entry points already do this;
`root.tsx` only ever *exports* a `Layout`/default component. Adding your
own `createRoot(...).render(...)` at that file's top level runs during SSR
too, where `document` doesn't exist, and crashes the build immediately.
`app/root.tsx` needs only:

```tsx
import './kbach.css';
export default function App() {
  return <Outlet />;
}
```

Either mode: every route's own components use `className` exactly like any
other component — routing has no effect on how Kbach resolves classes,
since resolution already happened at build time, before routing even
enters the picture.

## Next.js

Next.js uses webpack/Turbopack, not Vite, so `@kbach/react/vite` doesn't
apply — use `@kbach/react/postcss` instead, which does the exact same
build-time class-string scanning and CSS generation (they share the same
underlying engine), just wired into PostCSS, which both of Next.js's
bundlers already run for you with zero extra config.

```js
// postcss.config.js
module.exports = {
  plugins: {
    '@kbach/react/postcss': {},
  },
};
```

```css
/* app/globals.css (App Router) or styles/globals.css (Pages Router) */
/* kbach:start */
/* kbach:end */
```

```tsx
// app/layout.tsx
import './globals.css';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
```

Plain `className="..."` strings on Server Components work with zero extra
setup — the CSS already exists at build time, same as any other static
stylesheet. Hook-based exports (`useTheme`, `useColors`, `<ThemeProvider>`)
already carry their own `'use client'` directive, so importing them into a
Client Component just works; importing one into a Server Component is a
compile-time error the same way importing `useState` into one would be —
that's React's own rule, not a Kbach limitation.

`root`/`theme`/`config`/`include`/`safelist` options all match
`@kbach/react/vite`'s exactly (see `KbachPluginOptions`, above) — `root`
additionally defaults to `process.cwd()` rather than a bundler-resolved
project root, since PostCSS has no equivalent to Vite's own resolved
`root` to read; pass it explicitly if your `postcss.config.js` doesn't
live at your project root (e.g. a monorepo app).

## Variant groups

Write a variant once for several classes:

```tsx
<button className="rounded-lg bg-blue-6 px-4 py-2 hover:(bg-blue-7 shadow-lg) dark:(bg-blue-5 hover:bg-blue-4)">
```

is `hover:bg-blue-7 hover:shadow-lg dark:bg-blue-5 dark:hover:bg-blue-4`.
Groups nest, and take any variant or chain (`md:hover:(…)`, `group-hover:(…)`);
a `!` after one makes each class important. A browser splits a class attribute
on spaces, so groups are expanded into plain classes as your app builds: with
Vite, the plugin does it; with Next.js, wrap your config:

```js
// next.config.js
const { withKbach } = require('@kbach/react/next');
module.exports = withKbach({ /* your config */ });
```

Write a group out in full, like any class: one built at runtime
(`'hover:(' + x + ')'`) isn't expanded. This is Kbach's own syntax, not
Tailwind CSS's.

## Compose: name a set of classes

Repeating the same long class list on every button? Name it once in
`kbach.config.js`:

```js
export default {
  compose: {
    btn: 'px-4 py-2 rounded-lg font-semibold',
    'btn-primary': 'btn bg-blue-6 text-white hover:(bg-blue-7 shadow-lg)',
  },
};
```

```tsx
<button className="btn-primary">Save</button>
<button className="btn-primary md:btn px-8">Wide</button>
```

`compose` can also go under `extend`, next to your colors. A name works like
any class: with variants (`md:btn`, `hover:(btn)`), with `!`, inside another
name. The name itself stays on the element and gets the
CSS of its classes, and the element's own classes win over a name's
(`btn-primary px-8` gets `px-8`). This is Kbach's replacement for `@apply`.

## Dark mode

**Following the OS setting — zero setup.** `dark:` classes already work,
via plain CSS, with nothing to configure:

```tsx
<div className="bg-white dark:bg-neutral-12">...</div>
```

**A manual light/dark toggle — one file, no other setup.** `@media
(prefers-color-scheme)` (the default above) can't be flipped by a button —
it only ever reflects the OS. For a real toggle, add one file:

```js
// kbach.config.js — at your project root
export default { darkMode: 'attribute' };
```

That's it. Don't pass anything to `kbach()`/`'@kbach/react/postcss'` and
don't call anything at app startup — both sides pick this up on their own
(the plugin auto-discovers the file; the runtime reads the strategy back
out of the CSS the plugin already generated). Then just use `useTheme()`:

```tsx
import { useTheme } from '@kbach/react';

function ThemeToggle() {
  const { mode, toggle } = useTheme();
  return <button onClick={toggle}>{mode}</button>;
}
```

Works anywhere in the tree, no provider required. `<ThemeProvider
defaultMode="dark">` is optional, only for seeding a startup default.
Outside React, use `getGlobalDarkMode()`/`toggleGlobalDarkMode()` directly.

**Next.js (or any server rendering):** add `suppressHydrationWarning` to
`<html>`. With `'attribute'` or `'class'`, Kbach sets `data-theme`/`dark` on
`<html>` in the browser before React hydrates, so that element differs from
the server's HTML on purpose, and without it React reports *"A tree hydrated
but some attributes of the server rendered HTML didn't match"*. It only
covers `<html>`'s own attributes:

```tsx
<html lang="en" suppressHydrationWarning>
```

**No flash on load.** A visitor who chose dark mode sees the dark page from
the first paint, not the light one for a moment while the app loads. With
Vite it's automatic: the plugin adds a small script to `index.html`'s
`<head>` that applies the saved choice before anything draws (give it your
`ThemeProvider`'s default with `kbach({ themeScript: { defaultMode: 'dark' } })`).
With server rendering, Next.js or React Router, add one line to `<head>`:

```tsx
import { KbachThemeScript } from '@kbach/react';

<html lang="en" suppressHydrationWarning>
  <head>
    <KbachThemeScript />
  </head>
```

<details>
<summary>Not using the static plugin, or need to set the strategy explicitly?</summary>

There's nothing for the runtime to auto-detect if no build step ever
generates `dark:` CSS (a pure runtime `kb()`-only setup) — call
`applyKbachConfig()` yourself once, before your first render, instead:

```tsx
import { applyKbachConfig } from '@kbach/react';

applyKbachConfig({ darkMode: 'attribute' });
```

An explicit call like this always wins over whatever the CSS auto-detect
found, if the two ever disagree. If you do reach for it alongside the
plugin, import the same `kbach.config.js` rather than retyping the value —
`import kbachConfig from '../kbach.config.js'; applyKbachConfig(kbachConfig);`.

`useTheme()`/`toggleGlobalDarkMode()` still track `isDark` correctly under
the default `'media'` strategy too, with none of the above — they just
won't visibly affect `dark:` classes until the runtime knows about
`'class'`/`'attribute'` one way or another.

</details>

## Theming

```ts
import { setTheme, defaultTheme } from '@kbach/react';

setTheme({
  ...defaultTheme,
  colors: { ...defaultTheme.colors, brand: '#ff6b35' },
});
```

## Dynamic classes

Classes that appear literally in your source are resolved at build time.
The plugin reads your files as text and never runs them, so a class built
from pieces (`'bg-' + color + '-6'`) is never found. Write each class whole:

```tsx
// a few choices: right in className (every quoted string there is read)
<div className={color === 'red' ? 'bg-red-6' : 'bg-blue-6'} />

// many choices: a lookup table in backticks (every backtick string in a file is read;
// a plain 'quoted' string outside className / clsx() is not)
const BG = { red: `bg-red-6`, blue: `bg-blue-6`, green: `bg-green-6` };
<div className={BG[color]} />
```

For classes assembled from truly dynamic data, use `kb()` — this is the
one thing in this package that genuinely calls into the WASM engine at
runtime, so `await initKbach()` once at startup before the first `kb()`
call (or before rendering, if you can't guarantee it runs first otherwise):

```ts
import { initKbach, kb } from '@kbach/react';

await initKbach();
const className = kb(`bg-${userColor}-6`);
```

Prefer a `safelist` entry in the plugin config when the possible values are
known ahead of time — keeps everything static, no `initKbach()` needed.

## Reading colors as values

For anywhere you need a real color, not a `className` (an SVG `fill`, a
chart library prop):

```tsx
import { useColors } from '@kbach/react';

const colors = useColors();
colors.blue[6];       // '#2563eb' — static, same value in both modes
colors.blue['6/50'];  // same, at 50% opacity
colors.surface;       // 'rgb(var(--kb-color-surface))' if defined as light/dark
```

Any color — a shade-family entry like `blue-6` or a standalone name like
`surface` — can be defined in the theme as a plain string (static) or a
`{ light, dark }` pair, fully manual:

```ts
setTheme({
  ...defaultTheme,
  colors: { ...defaultTheme.colors, surface: { light: '#f9fafb', dark: '#111827' } },
});
```

A plain color always resolves to its literal value. A `{ light, dark }`
color resolves to a live CSS variable instead of a fixed hex — it stays
correct across theme changes with zero re-render.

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
