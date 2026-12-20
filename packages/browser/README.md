# @kbach/browser

Kbach's utility classes for a plain HTML page. One script tag: no build, no npm, no
React.

**Documentation: [kbach.vercel.app/plain-html](https://kbach.vercel.app/plain-html)**

```html
<!doctype html>
<html>
  <head>
    <script src="https://cdn.jsdelivr.net/npm/@kbach/browser"></script>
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
`https://cdn.jsdelivr.net/npm/@kbach/browser@<version>`. For production apps,
[`@kbach/react`](https://www.npmjs.com/package/@kbach/react) is better: it makes the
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
<script src="https://cdn.jsdelivr.net/npm/@kbach/browser"></script>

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

## Host it yourself

Copy `dist/kbach.js` and `dist/kbach_core_engine_bg.wasm` into the same folder. If the
`.wasm` is somewhere else, say where:
`<script src="/kbach.js" data-wasm="/assets/kbach_core_engine_bg.wasm"></script>`.

## For AI assistants

AI models know Tailwind CSS, not Kbach. Run `npx @kbach/cli ai` to add Kbach's
rules to your project, or give your assistant the `llms.txt` in this package.

## License

MIT

Tailwind CSS is a trademark of Tailwind Labs Inc. Kbach is an independent
project and is not affiliated with, sponsored by, or endorsed by Tailwind Labs.
See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for the Tailwind CSS
license notice.
