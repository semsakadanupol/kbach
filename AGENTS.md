# Kbach: reference for contributors and AI assistants

What every package shares: the config file, the colors, the class rules and how
the engine is built. Each package's own details are in its own file.

| File | Covers |
| :-- | :-- |
| [packages/react](packages/react/AGENTS.md) | `@kbach/react`: web, Vite, Next.js |
| [packages/react-native](packages/react-native/AGENTS.md) | `@kbach/react-native` |
| [packages/browser](packages/browser/AGENTS.md) | `@kbach/browser`: the CDN script |
| [packages/cli](packages/cli/AGENTS.md) | `@kbach/cli`: `init`, `doctor`, `ai` |
| [packages/vscode-extension](packages/vscode-extension/AGENTS.md) | `kbach-vscode` |
| [kbach-docs](https://github.com/semsakadanupol/kbach-docs) | The docs site. Its own repository, checked out at `apps/kbach-docs`; it installs Kbach from npm |

**On this page:** [Read this first](#read-this-first) ·
[How Kbach works](#how-kbach-works) · [kbach.config.js](#kbachconfigjs) ·
[Colors](#colors) · [Variants](#variants) · [Variant groups](#variant-groups) ·
[Compose](#compose) · [Differences from Tailwind](#differences-from-tailwind-css) ·
[How the engine is built](#how-the-engine-is-built) ·
[Engine internals](#engine-internals) · [Problems](#problems)

---

## Read this first

Kbach looks like Tailwind CSS, and guessing from Tailwind gives wrong classes in
three ways:

1. **Shades are 1 to 12, not 50 to 950.** 1 is the lightest. Write `bg-blue-6`,
   never `bg-blue-500` (it has no style, only an "Unknown class" warning).
2. **React Native has no `group-*`, `peer-*`, `has-[…]`, container queries, grid,
   `before:` or `after:`.** They're accepted and do nothing, **without a
   warning**. Only a real typo warns.
3. **React Native values in brackets are px or rem.** `text-[20px]` and
   `w-[2rem]` work; `text-[2em]` and `h-[10vh]` are dropped with a dev warning.
   A `%` works only in a few `width`/`height` forms. The web has no such limit.

Not sure about a class? Check the package's file, or run `npx @kbach/cli doctor`.

## How Kbach works

| Package | Runs on | Classes become styles |
| :-- | :-- | :-- |
| `@kbach/react` | Web | **At build time:** it scans your source and writes one CSS file |
| `@kbach/react-native` | Android, iOS, Expo Go, Expo Web | **At render time:** a style object per element |
| `@kbach/browser` | Any HTML page | **In the browser:** as the page loads, then on every change |
| `@kbach/core-engine` | Inside the others | Rust, compiled to WASM (web) and a JNI `.so` (Android) |
| `@kbach/cli`, `kbach-vscode` | Your computer | Tools only; never part of an app |

How web and native differ:

| | `@kbach/react` | `@kbach/react-native` |
| :-- | :-- | :-- |
| Variants | All | Android, iOS and Expo Go: some. Expo Web: all |
| `dark:` | Plain CSS | Checked on every render (Expo Web: CSS) |
| Classes built at run time | `kb()` after `initKbach()` | Always work |
| `calc()` | Real CSS | Worked out once; `%` in width/height is measured; `vw`/`vh` dropped |
| Finds the config with | The Vite or PostCSS plugin | The babel plugin |

## kbach.config.js

Optional, at the project root. The same file works for every package and the VS
Code extension.

```js
module.exports = {
  darkMode: 'media',  // 'media' (follows the system, the default), 'class' or 'attribute'
  theme: {},          // REPLACES a whole section of the defaults
  extend: {           // ADDS to the defaults: what you usually want
    colors: { brand: '#ff6b35' },
    spacing: { gutter: 24 },                           // p-gutter
    screens: { '3xl': 1920 },                          // 3xl:flex-row
    fontFamily: { display: '"Cal Sans", sans-serif' }, // font-display
    container: { center: true, padding: '2rem' },
    keyframes: { wiggle: { '0%, 100%': { rotate: '-3deg' }, '50%': { rotate: '3deg' } } },
    animation: { wiggle: 'wiggle 1s infinite' },       // animate-wiggle
  },
  compose: { btn: 'px-4 py-2 rounded-lg' },            // see Compose
};
```

- **Quote every key that has a hyphen:** `'surface-dim': '#121318'`. It's
  JavaScript, and without quotes the whole file fails to load.
- **`theme` replaces, `extend` adds.** `theme.colors` removes the built-in
  palette. `container`, `keyframes` and `animation` exist only under `extend`.
- **`keyframes` and `animation` are web only.**
- **Font stacks** work on native too: it uses the first name.
- **Changing the theme while the app runs:** call `applyKbachConfig(config)`.
  Normal setup needs no call. `resolveKbachConfig(config)` only returns the
  merged theme.

### Colors in the config

```js
colors: {
  brand: '#ff6b35',           // a plain color
  accent: 'orange-5',         // a built-in color
  accentSoft: 'orange-5/50',  // at 50% opacity
  brandSoft: 'brand/30',      // a color defined ABOVE it in this object

  surface: { light: 'gray-2', dark: 'gray-11' },  // changes with the mode
}
```

Or keep the dark values together. `dark` is a reserved key, and a name in it
needs a matching one outside:

```js
colors: { surface: 'gray-2', card: 'white', dark: { surface: 'gray-11', card: 'gray-9' } }
```

Either way `bg-surface` follows light and dark without a `dark:` class. On the
web it becomes `rgb(var(--kb-color-surface))`, and the variable has a value for
each mode.

> **Sharing the config with React Native? Use the `dark` block.**
> `@kbach/react-native` skips a color written as `{ light, dark }`.

## Colors

26 families, each with shades 1 (lightest) to 12 (darkest): `gray` `red`
`orange` `amber` `yellow` `lime` `green` `emerald` `teal` `cyan` `sky` `blue`
`indigo` `violet` `purple` `fuchsia` `pink` `rose` `slate` `zinc` `neutral`
`stone` `mauve` `olive` `mist` `taupe`. Plus `white`, `black`, `transparent` and
`current`.

Use them as classes (`bg-blue-6`) or as values (`useColors().blue[6]`). The list
comes from the Rust source through `generate-palette.mjs`; don't edit the copies.

## Variants

Names follow Tailwind CSS v4. What's worth knowing:

| Variant | Behavior |
| :-- | :-- |
| `hover:`, `group-hover:`, `peer-hover:` | Only on devices that can hover. For touch use `active:`, or `[&:hover]:` for plain `:hover` |
| `md:` | From that width up. `max-md:` is strictly below, so the two never overlap |
| `@md:` | Container sizes are their own scale (`@md` is 28rem), not the screen widths |
| `@md/main:` | Asks the ancestor marked `@container/main` |
| `*:hover:…` | Written **after** `*:`, a variant is about the children; **before** it, about the element |
| `not-…:` | Works on breakpoints, `dark:`, container queries and `supports-` too |
| `[@media(min-width:900px)]:` | Any at-rule in brackets |
| `marker:`, `selection:` | Reach the element's children too |
| `disabled:` | Always `!important`, on purpose |

- **An unknown variant gives no rule at all**, so `hovr:bg-blue-6` never paints.
- **Breakpoints come from the theme.** With `theme.screens: { tablet: 768 }`
  there is no `md:` any more.
- **When two classes fight on the web**, the later variant tier wins. The order
  is in `registry.rs` and on the docs' Variants page (`#which-class-wins`); keep
  them in step.

## Variant groups

```html
<a class="p-4 hover:(bg-blue-7 shadow-lg) dark:(bg-gray-10 hover:(bg-gray-9))">
```

One variant written once for several classes. Groups can nest, and `!` after one
makes every class in it important. This is Kbach's own syntax, not Tailwind's.

A group is a `(` right after a variant's `:`, outside any `[…]`. So `p-(--x)` and
`[&:hover]:` are not groups. Write groups in full; one built from pieces at run
time isn't expanded on the web.

A browser splits `class` on spaces, so groups must become flat classes first:

| Where | Who does it |
| :-- | :-- |
| Vite | The plugin rewrites strings in your files (`vite-plugin/groups.ts`) |
| Next.js | `withKbach()` from `@kbach/react/next` adds a loader |
| CDN script | Rewrites the page's `class` attribute |
| React Native | The engine, while resolving; no build step |
| Editor tools | `classesWithOffsets` in `@kbach/react/tools` |

All use one expander, `groups.rs`. The Expo Go copy (`jsEngine/groups.ts`) and the
editor one are tested against the same cases,
`core-engine/tests/variant-groups.json`.

## Compose

```js
compose: {
  btn: 'px-4 py-2 rounded-lg',
  'btn-primary': ['btn bg-blue-6 text-white', 'hover:(bg-blue-7 shadow-lg)'],
}
// <button className="btn-primary md:px-8">
```

A name for a set of classes; Kbach's answer to `@apply`. A value is a string or a
list of strings, and can use groups and other names (up to 8 deep).

- Use a name like any class: `md:btn`, `hover:(btn)`, `btn!`.
- **The element's own classes win** over the ones in the name, in any order.
- A name wins over a utility with the same name.
- The key can be at the top level or under `extend`; the top level wins.
- **The name stays on the element.** It's never rewritten, since a word like
  `btn` may mean something else in your source. The engine writes its rules under
  the name (`.btn-primary`).

In code: `compose.rs`, and `jsEngine/compose.ts` for Expo Go, both tested against
`core-engine/tests/compose.json`. Rules from a name sort just below normal ones
(`ORDER_OFFSET`).

## Differences from Tailwind CSS

Every class in Tailwind 4.3.5's own list works, and values follow v4.3 (so
`rounded-sm` is 0.25rem and a plain `ring` is 1px). These differ on purpose:

| Kbach | Tailwind |
| :-- | :-- |
| Shades 1 to 12 | 50 to 950 |
| `h-screen` is `100dvh` | `100vh` |
| `divide-color-*` (`divide-<color>` works too) | `divide-*` |
| `divide-x` uses left and right | Start and end |
| `ltr:` / `rtl:` use `:dir()` only | Also `[dir=…]` |
| `rotate-none` writes `transform` | `rotate` |
| `compose` | `@apply` |
| No `theme(…)` in brackets (`--spacing()` and `--alpha()` work) | Has it |

**Web only**, because React Native has no such thing: grid, tables, masks, rings,
filters, gradients, transitions, viewport units (`h-dvh`), logical sides (`ps-4`)
and anything using a CSS variable.

**Naming rule for public text:** say "Tailwind CSS-compatible class names", never
"Tailwind parity" or anything that suggests a connection. Every README keeps the
non-affiliation line.

**Checking against a new Tailwind version:** run its `getClassList()` through
`generate_css` with the shades converted. Check variants, bracket values and
modifiers separately, since that list leaves them out. Then compare the values,
not only whether a rule appears.

## How the engine is built

`packages/core-engine` is a Rust crate. `npm run build` there makes everything:

| Step | Output | Used by |
| :-- | :-- | :-- |
| `wasm-pack --target web` | `dist/` | The browser: react, browser, Expo Web |
| `wasm-pack --target nodejs` | `dist-node/` | Build plugins, the VS Code extension, tests |
| `finish-packages.mjs` | Removes wasm-pack's extra files | |
| `build:android` (needs the NDK) | `.so` files in `packages/react-native/android/src/main/jniLibs/` | Android |

### After any Rust change

1. `npm run build` in `packages/core-engine`. **Read the output:** without the NDK
   the Android step only warns. It can also miss the NDK under `turbo` on
   Windows, so run it directly in the package.
2. `npm run generate:wasm-base64` in `packages/react-native` (Expo Web's copy).
3. Rebuild `packages/browser` (it copies the `.wasm`).
4. `npm run verify:generated` at the root. It fails if any copy is old.

To be sure about an `.so`, look for a string from your change:

```sh
grep -ao "<text from your change>" packages/react-native/android/src/main/jniLibs/arm64-v8a/libkbach_core_engine.so
```

An old `.so` gives no error; Android just behaves as before.

### Traps

- **Run every cargo build through `rustEnv()`** (`scripts/rust-env.mjs`). It keeps
  your computer's folder names out of the published files.
- **`core-engine#build` has `"cache": false` in `turbo.json`.** Keep it: a cached
  build would skip the Android step and its warning.
- **Changed a Rust dependency?** Run `generate-rust-notices.mjs`, then
  `generate-notices.mjs <package>/THIRD_PARTY_NOTICES.md` for each package. Edit only
  the root `THIRD_PARTY_NOTICES.md`; the packages' copies are generated. A library
  published without its license file (jni 0.22) gets a copy from its repository in
  `packages/core-engine/licenses/<name>/`.

### Test what people install

| Command | Tests |
| :-- | :-- |
| `npm run test:live -- --local` | This workspace's packages, packed. Run it **before** publishing |
| `npm run test:live` | What npm serves, tag `beta`. Run it **after** |
| `npm run test:live -- --tag latest` | Another tag or version |

It builds real projects in a temp folder: the CDN script, Vite, Next.js (Turbopack
and webpack), React Native on both engines, and Expo Web. It needs the network, so
it isn't part of `npm test`. `--keep` leaves the project for you to look at.

## Engine internals

```
class → parser → registry (variants) → resolvers (utilities) → css.rs            web: CSS
                                                             → resolve_style.rs  native: style object
```

**Three engines must agree on native styles:** Rust for the web, Rust for native,
and the JavaScript one for Expo Go and iOS (`react-native/src/jsEngine/`).
`parity.test.ts` there compares them. Add a case for every change that reaches
native.

- **Rule order** (`build_rule`): the highest variant tier, then the second and
  third as small tie-breaks, so `dark:active:` always beats `dark:hover:`.
- **Older browsers** (`fallbacks` in `css.rs`): every declaration passes through
  one list that adds `-webkit-` twins, `vh` before `dvh`, and a plain color before
  `color-mix()`. Nothing else adds prefixes, so put a new one there.
- **Bracket values choose the property by their type** (`color.rs`):
  `text-[clamp(…)]` is a size, `bg-[url(…)]` an image. A hint decides when it's
  unclear: `text-[length:var(--x)]`.
- **`[name:value]` needs a real CSS property name** (`is_css_property_name`), or
  regex text in a scanned file would become a rule.
- **Variables that let classes combine in any order:**

  | Classes | Share |
  | :-- | :-- |
  | `shadow-*`, `ring-*`, `inset-shadow-*` | One `box-shadow` with five layers; each class sets its own |
  | `text-sm` and `leading-*` | `--kb-leading` |
  | `transition-*`, `duration-*`, `ease-*` | `--kb-duration` (150ms by default), `--kb-ease` |
  | `drop-shadow-*`, `text-shadow-*` and their colors | A color variable; a color alone draws nothing |
  | Gradients and masks | One variable per color stop or side |

  Native drops every value that uses a CSS variable.
- **"Did you mean"** comes only from `suggest.rs`: the 50–950 shade as 1–12, or a
  one-letter typo checked against the real engine.

## Problems

| You see | Why, and what to do |
| :-- | :-- |
| The config does nothing, or the build fails | A key with a hyphen isn't quoted |
| Hover styles don't show on a phone | Right: touch screens don't hover. Add `active:` |
| `text-shadow-blue-6` alone does nothing | A color needs a size: `text-shadow-md text-shadow-blue-6` |
| `md:` stopped working | `theme.screens` replaced the built-in sizes. Use `extend.screens` |
| A Rust change doesn't reach Android | The `.so` is old: see [After any Rust change](#after-any-rust-change) |

More in each package's file.
