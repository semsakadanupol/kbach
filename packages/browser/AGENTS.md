# `kbach-browser`: reference for contributors and AI assistants

Kbach for a plain HTML page: one `<script>` from a CDN, with no build, npm or
React. The config file, colors, variants and the engine are in the
[main reference](https://github.com/semsakadanupol/kbach/blob/main/AGENTS.md).

```html
<script>window.kbachConfig = { darkMode: 'class', extend: { colors: { brand: '#ff6b35' } } };</script>
<script src="https://cdn.jsdelivr.net/npm/kbach-browser@beta"></script>
```

The config must come **before** the script. `https://unpkg.com/kbach-browser@beta`
works too.

## What it does

`src/index.ts` starts `startKbachCdn` in `src/runtime.ts`:

1. Reads `window.kbachConfig` and sets up dark mode and the color variables.
2. Downloads the engine (`.wasm`).
3. Turns transitions off for a moment, so the page doesn't animate into its styles.
4. Styles every `class` on the page. Classes that aren't Kbach's get no rules.
5. Watches the page, and styles new elements and changed classes.

`window.Kbach` then has:

| | |
| :-- | :-- |
| `ready` | A promise: the page is styled |
| `config(cfg)` | Apply another config and style the page again |
| `refresh()` | Scan the page again |
| `setMode('dark')`, `toggle()` | Dark mode. Needs `darkMode: 'class'` or `'attribute'` |

**The page's `class` is never changed, with one exception:** a variant group such as
`hover:(bg-blue-7 shadow-lg)` is written out as flat classes, because a browser
splits `class` on spaces. Compose names stay as they are.

### Where the `.wasm` comes from

`src/wasmUrl.ts` decides, in this order:

1. The script tag's `data-wasm` attribute.
2. For a short CDN address, `kbach-browser@<this exact version>/dist/`. The version
   is built in, so the engine always fits the script.
3. The file beside the script, when you host it yourself.

## How it's built

There's no second copy of Kbach's code here: `src/` imports files straight from
`packages/react/src/` and everything is bundled into `dist/kbach.js`.
`kbach-react` is only a dev dependency, for the build order.

`npm run build` runs:

| Step | Does |
| :-- | :-- |
| `tsup` | Makes `dist/kbach.js`. Readable on purpose, so people and scanners can check it; jsDelivr minifies it |
| `copy-wasm.mjs` | Copies the `.wasm` that `kbach-react` uses. The script and the engine must be the same version |
| `verify-bundle.mjs` | Opens the built file in a test page, from a CDN address and self-hosted, and fails the build if anything isn't styled |

**Don't change `verify-bundle.mjs` to run the bundle with `eval`.** It has to load
through a real `<script src>`, or the search for the `.wasm` is never tested.

Colors that change with the mode use CSS variables (`src/cdnTheme.ts`), since the
script can't rewrite the page's classes.

**Try it:** `npm run dev -w web-cdn` (port 5174). `/` uses the published script and
`/local` the one you just built.

## Problems

| You see | Why, and what to do |
| :-- | :-- |
| Nothing is styled, and the `.wasm` is a 404 | Hosting it yourself? Copy both files from `dist/`, or set `data-wasm` |
| Nothing is styled on a `file://` page that uses local files | Browsers don't load local files that way. Run `npx serve` |
| A custom color doesn't work | `window.kbachConfig` is set after the script. Move it before |
| `Kbach.toggle()` does nothing | The default `darkMode: 'media'` follows the system. Use `'class'` |
| A short unstyled flash on load | Normal: styles are made in the browser. For production use `kbach-react`'s build |
| A new version doesn't show up | jsDelivr caches. Put the exact version in the address |
