# @kbach/core-engine

The Rust engine behind [Kbach](https://kbach.vercel.app). It turns class names into
CSS.

> **Building an app? You don't need this package.** Install
> [`@kbach/react`](https://www.npmjs.com/package/@kbach/react) or
> [`@kbach/react-native`](https://www.npmjs.com/package/@kbach/react-native).

| Import | For |
| :-- | :-- |
| `@kbach/core-engine` | The browser. Call `await init()` once first |
| `@kbach/core-engine/node` | Node.js tools. Ready at once |

Both are the same Rust code, so a class means the same thing in a build and in the
browser.

## Usage

For a tool of your own, in Node.js:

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
