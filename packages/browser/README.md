# kbach-browser

Kbach's utility classes for a plain HTML page. One script tag: no build, no npm, no
React.

## What's new in 0.0.1-beta.3

- **Fixed:** the order of classes never matters now: `pl-8` wins over `p-4`, and `w-8` over `size-4`, wherever you write them.
- **Fixed:** `outline-none` on a box no longer hides the focus ring of the buttons inside it.
- **Docs:** script links say `@beta`. Without it, the CDN gives an empty package until the first stable release.

**Documentation: [kbach.vercel.app/plain-html](https://kbach.vercel.app/plain-html)**

```html
<!doctype html>
<html>
  <head>
    <script src="https://cdn.jsdelivr.net/npm/kbach-browser@beta"></script>
  </head>
  <body>
    <button class="rounded-lg bg-blue-6 px-4 py-2 text-white hover:(bg-blue-7 shadow-lg)">
      Save
    </button>
  </body>
</html>
```

It styles every `class` on the page, and the ones you add later. Colors go from 1
(lightest) to 12 (darkest): `bg-blue-6`, not `bg-blue-500`.

On a real site, put an exact version in the address:
`https://cdn.jsdelivr.net/npm/kbach-browser@<version>`. For production apps,
[`kbach-react`](https://www.npmjs.com/package/kbach-react) is better: it makes the
CSS when you build, so the page is never unstyled while it loads.

## Settings

Put them **before** the script:

```html
<script>
  window.kbachConfig = {
    darkMode: 'class',
    extend: { colors: { brand: '#ff6b35' } },
    compose: { btn: 'px-4 py-2 rounded-lg bg-brand text-white' },
  };
</script>
<script src="https://cdn.jsdelivr.net/npm/kbach-browser@beta"></script>

<button class="btn" onclick="Kbach.toggle()">Light or dark</button>
```

## From your own scripts

| | |
| :-- | :-- |
| `Kbach.ready` | A promise: the page is styled |
| `Kbach.toggle()` | Switch light and dark. Needs `darkMode: 'class'` or `'attribute'` |
| `Kbach.setMode('dark')` | `'light'`, `'dark'` or `'system'` |
| `Kbach.config({ … })` | Use other settings |
| `Kbach.refresh()` | Look at the page again (rarely needed) |

For example, a menu that picks the mode:

```html
<select onchange="Kbach.setMode(this.value)">
  <option value="system">System</option>
  <option value="light">Light</option>
  <option value="dark">Dark</option>
</select>
```

Styles arrive a moment after the page opens. To run something once they're there, wait
for `ready`:

```html
<script>
  Kbach.ready.then(() => document.body.classList.add('loaded'));
</script>
```

A mode chosen with `setMode` or `toggle` is remembered for the next visit.

## Problems

| You see | What to do |
| :-- | :-- |
| No styles, and the `.wasm` file is "not found" | Copy both files from `dist/`, or set `data-wasm` (see below) |
| No styles when you open the file directly (`file://`) with your own copy | Browsers don't load local files that way. Run `npx serve` in the folder |
| Your own color doesn't work | `window.kbachConfig` must come before the script |
| `Kbach.toggle()` does nothing | Set `darkMode: 'class'`. The default follows the system |
| A short flash without styles | Normal, since styles are made in the browser. For production, use `kbach-react` |
| A new version doesn't show up | The CDN keeps old files for a while. Put the exact version in the address |

## Host it yourself

Copy `dist/kbach.js` and `dist/kbach_core_engine_bg.wasm` into the same folder. If the
`.wasm` is somewhere else, say where:
`<script src="/kbach.js" data-wasm="/assets/kbach_core_engine_bg.wasm"></script>`.

## For AI assistants

AI models know Tailwind CSS, not Kbach. Run `npx kbach-cli@beta ai` to add Kbach's
rules to your project, or give your assistant the `llms.txt` in this package.

## License

MIT

Tailwind CSS is a trademark of Tailwind Labs Inc. Kbach is an independent
project and is not affiliated with, sponsored by, or endorsed by Tailwind Labs.
See `dist/THIRD_PARTY_LICENSES.txt` for the Tailwind CSS
license notice.
