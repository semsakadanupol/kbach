# @kbach/core-engine

The Rust/WASM utility-resolution engine that powers
[`@kbach/react`](https://www.npmjs.com/package/@kbach/react).

> This package is an internal dependency of `@kbach/react` (the
> web package — this build is the browser/Node WASM target). If you're
> building a React web app, install `@kbach/react` instead — it re-exports
> everything you need and pulls this package in automatically.
> `@kbach/react-native` does NOT depend on this package directly, on
> either of the two platforms it supports: on Android the same Rust source
> (`src/jni_bridge.rs`) is instead cross-compiled ahead of time to a native
> `.so` (JNI, not WASM) and shipped prebuilt inside `@kbach/react-native`'s
> own `android/` folder — see `scripts/build-android.mjs` in this package
> for how that binary gets (re)generated. On Expo Web / react-native-web,
> `@kbach/react-native` vendors a trimmed copy of this package's own
> web-target WASM glue directly into its own source (generated via
> `scripts/generate-web-glue.mjs` and `scripts/generate-wasm-base64.mjs`)
> rather than importing this package at runtime — see that script's own
> doc comment for why (short version: this package's unused async `init()`
> export references `import.meta.url`, which breaks under some bundler
> targets even when never called).

## What this is

Given a class string (e.g. `"flex items-center bg-blue-6"`) and a theme
definition, this package resolves it to real CSS rules — the same logic runs
both at build time (Node target, used by the Vite plugin to generate a
static `kbach.css`) and at runtime in the browser (web target, used for
dynamic/runtime class resolution), so the two can never disagree about what
a class name means.

Two builds are published:

- `@kbach/core-engine` — the browser (`--target web`) build, async `init()`.
- `@kbach/core-engine/node` — the Node.js (`--target nodejs`) build, used by
  build tooling; synchronous, no `init()` required.

## Usage

Most projects never import this package: `@kbach/react` does. For a tool of
your own, in Node.js:

```js
import { default_colors_json, expand_groups, generate_css, suggest_class } from '@kbach/core-engine/node';

// the engine knows the colors you give it: Kbach's palette, and your own
const theme = JSON.stringify({ colors: { ...JSON.parse(default_colors_json()), brand: '#ff6b35' } });

const { rules } = JSON.parse(generate_css('p-4 bg-brand', theme));
const css = rules.map((r) => r.rule).join('\n');
// .p-4 { padding: 16px }
// .bg-brand { background-color: rgba(255,107,53,var(--bg-opacity, 1)) }

expand_groups('hover:(bg-blue-7 shadow-lg)'); // 'hover:bg-blue-7 hover:shadow-lg'
suggest_class('bg-blue-500', theme); // 'bg-blue-6'
```

In the browser, load the engine once first:

```js
import init, { default_colors_json, generate_css } from '@kbach/core-engine';

await init(); // fetches the .wasm file next to the script
const theme = JSON.stringify({ colors: JSON.parse(default_colors_json()) });
const { rules } = JSON.parse(generate_css('p-4 bg-blue-6', theme));
```

| Function | Gives |
|---|---|
| `generate_css(classes, themeJson)` | the CSS rules for a class string, as JSON: `{ className, rules: [{ rule, order }] }` |
| `generate_css_attr(classes, themeJson)` | the same rules, selecting `[data-kb~="…"]` |
| `resolve_style_json(classes, themeJson, colorScheme, pressed, width)` | a React Native style object, as JSON |
| `expand_groups(classes)` | the classes with variant groups written out |
| `suggest_class(token, themeJson)` | the class you probably meant, or `''` |
| `default_colors_json()` | Kbach's color palette, as JSON |

The engine only turns text into text. The two ways it touches anything else:
the Node.js build reads its own `.wasm` file from disk, and `init()` fetches
it in the browser.

## License

MIT

Tailwind CSS is a trademark of Tailwind Labs Inc. Kbach is an independent
project and is not affiliated with, sponsored by, or endorsed by Tailwind Labs.
See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for the Tailwind CSS
license notice.
