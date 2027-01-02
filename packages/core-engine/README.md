# kbach-core-engine

The Rust engine behind [Kbach](https://kbach.vercel.app). It turns class names into
CSS.

## What's new in 0.0.1-beta.3

- **Fixed:** the order of classes never matters now: `pl-8` wins over `p-4`, and `w-8` over `size-4`, wherever you write them.
- **Fixed:** `outline-none` on a box no longer hides the focus ring of the buttons inside it.

> **Building an app? You don't need this package.** Install
> [`kbach-react`](https://www.npmjs.com/package/kbach-react) or
> [`kbach-react-native`](https://www.npmjs.com/package/kbach-react-native).

| Import | For |
| :-- | :-- |
| `kbach-core-engine` | The browser. Call `await init()` once first |
| `kbach-core-engine/node` | Node.js tools. Ready at once |

Both are the same Rust code, so a class means the same thing in a build and in the
browser.

## Usage

For a tool of your own, in Node.js:

```js
import { default_colors_json, expand_groups, generate_css, suggest_class } from 'kbach-core-engine/node';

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
import init, { default_colors_json, generate_css } from 'kbach-core-engine';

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

## The theme

The engine has no settings of its own: each call takes them as JSON. Everything is
optional, but a class that needs a missing part gets no rule.

| Key | What it's for |
|---|---|
| `colors` | Color names and their values: `{ "brand": "#ff6b35" }` |
| `screens` | Breakpoints in px: `{ "md": 768 }`. Without it, `md:p-8` gives nothing |
| `darkMode` | `"media"` (the default) follows the system, `"class"` looks for a `.dark` parent |
| `compose` | Names for a set of classes: `{ "btn": "px-4 py-2" }` |

```js
const theme = JSON.stringify({ screens: { md: 768 }, darkMode: 'class' });

const { rules } = JSON.parse(generate_css('md:p-8 p-4 dark:p-2', theme));
const css = rules
  .sort((a, b) => a.order - b.order)
  .map((r) => r.rule)
  .join('\n');
```

**Sort the rules by `order`** before you write them out, across every class on the page.
It puts plain classes first, then `hover:`, dark mode and breakpoints, so the right one
wins when two set the same thing.

## React Native styles

`resolve_style_json` gives a style object instead of CSS. The last three arguments are
the color scheme, whether the element is pressed, and the screen's width:

```js
resolve_style_json('p-4 active:p-6', '{}', 'light', false, 390); // '{"padding":16.0}'
resolve_style_json('p-4 active:p-6', '{}', 'light', true, 390); // '{"padding":24.0}'
```

## Good to know

- A class the engine doesn't know gives no rule and no error. Use `suggest_class` to
  find out what was meant.
- If the theme isn't valid JSON, you get an empty list of rules.
- Color shades go from 1 (lightest) to 12 (darkest): `bg-blue-6`, not `bg-blue-500`.

The engine only turns text into text. The two ways it touches anything else:
the Node.js build reads its own `.wasm` file from disk, and `init()` fetches
it in the browser.

## License

MIT

Tailwind CSS is a trademark of Tailwind Labs Inc. Kbach is an independent
project and is not affiliated with, sponsored by, or endorsed by Tailwind Labs.
See `dist/THIRD_PARTY_LICENSES.txt` for the Tailwind CSS
license notice.
