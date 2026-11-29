# @kbach/react-native

Utility-class styling for React Native — the same class names as
[`@kbach/react`](https://www.npmjs.com/package/@kbach/react), resolved to a
`StyleSheet`-ready style object instead of CSS.

> Native is Android-only (no iOS bridge yet) — on iOS, every
> build (dev client, CLI, EAS) runs the same reduced-coverage JS-fallback
> engine as Expo Go, not the full native engine. Ships a prebuilt native
> module — no Rust toolchain or manual linking.

## Install

```sh
npm install @kbach/react-native
```

Or skip straight to a working setup: `npx @kbach/cli init` detects Expo
or React Native CLI, installs this package, and patches
`babel.config.js` for you (on React Native CLI, it'll even offer to run
the native rebuild) — see [`@kbach/cli`](https://www.npmjs.com/package/@kbach/cli).
The steps below are what it automates, and still the fallback it prints
if your `babel.config.js`'s shape is too unusual for it to edit safely.

## Setup

The babel plugin (below) is **required on every target, including Expo
Go** — it's the only thing that makes `className` get intercepted at all;
without it, `className` is just an unrecognized prop RN silently ignores
(no styling, no warning). What differs per target is what happens *after*
that:

| Target | Setup |
| :-- | :-- |
| **Expo Go** | Add the babel plugin (below). A pure-JS fallback engine loads automatically after that — no other setup. |
| **Expo Web** / `react-native-web` | Add the babel plugin (below). Resolves through the same CSS engine `@kbach/react` uses after that — no other setup. |
| **Expo dev client / prebuild / EAS** | Add the babel plugin (below), then `npx expo prebuild && npx expo run:android`. |
| **React Native CLI** | Add the babel plugin (below), then restart Metro with `--reset-cache` and rebuild the app. |

The babel plugin, added to your existing `babel.config.js`:

```js
// Expo — keep the function form your project already has:
module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    plugins: ['@kbach/react-native/babel-plugin'],
  };
};
```

```js
// React Native CLI:
module.exports = {
  presets: ['module:@react-native/babel-preset'],
  plugins: ['@kbach/react-native/babel-plugin'],
};
```

A plain JS reload isn't enough after adding the plugin or editing
`kbach.config.js` — Metro's transform cache doesn't reliably pick up a
babel config change on its own. Restart with `--reset-cache` (`npx
react-native start --reset-cache` / `npx expo start --clear`).

Then write classes:

```tsx
import { View, Text } from 'react-native';

<View className="flex-1 items-center justify-center bg-white dark:bg-black">
  <Text className="text-lg font-bold">Hello Kbach</Text>
</View>;
```

## Theme

Optional. Create `kbach.config.js` at your project root — the babel plugin
picks it up automatically, no import or `applyKbachConfig()` call needed:

```js
// kbach.config.js
module.exports = {
  extend: {
    colors: {
      brand: '#ff6b35',
      surface: 'gray-2',
      dark: { surface: 'gray-11' }, // makes `bg-surface` mode-aware
    },
  },
};
```

It's plain JavaScript — **quote any key containing a hyphen**
(`'surface-dim': '#121318'`).

Full config reference (colors, spacing, breakpoints, fonts, dark mode) is
in [AGENTS.md](https://github.com/semsakadanupol/kbach/blob/main/AGENTS.md).

## Dark mode

Zero setup on every target. `dark:` classes react to the OS setting;
`useTheme()` gives you a manual toggle:

```tsx
import { useTheme } from '@kbach/react-native';

const { mode, isDark, setMode, toggle } = useTheme();
```

Works anywhere, no provider. `<ThemeProvider>` is optional — for seeding a
startup default and opt-in persistence (`<ThemeProvider persist={AsyncStorage}>`).
Mount at most one — a second instance logs a dev warning, since dark mode
is one global store, not scoped per provider.

## Dynamic values

For a value that changes at runtime without touching component state —
a live accent color, a user-picked theme:

```tsx
import { setDynamicToken, useDynamicToken } from '@kbach/react-native';

setDynamicToken('accent', '#8b5cf6');

<View className="bg-[var(--accent)]" />; // updates instantly, everywhere it's used
const accent = useDynamicToken('accent'); // '#8b5cf6' | undefined, reactive
```

Call `setDynamicToken` from a component's own render (guarded to fire
once), not from module top-level — see
[AGENTS.md §8](https://github.com/semsakadanupol/kbach/blob/main/packages/react-native/AGENTS.md)
for why and the exact pattern.

## Colors as values

For a real color string rather than a class — a chart prop, a shadow color:

```tsx
import { useColors } from '@kbach/react-native';

const colors = useColors();
colors.blue[6];        // '#2563eb'
colors.blue['6/50'];   // same at 50% opacity
colors.get('brand');   // a custom color, typed as plain `string`
```

## Semantic HTML on web

On Expo Web, `<View>`/`<Text>` render as a plain `<div>`/`<span>` by
default (`react-native-web`'s own choice, not this package's). For a real
`<button>`/`<h1>`-`<h6>`/`<p>` instead, use these — each is just the
right underlying component with its semantic role pre-set, so `className`
keeps working exactly like it does on a bare `Pressable`/`Text`:

```tsx
import { Button, H1, Paragraph } from '@kbach/react-native';

<H1 className="text-2xl font-bold">Page title</H1>
<Paragraph className="text-sm text-gray-7">Body copy.</Paragraph>
<Button className="px-4 py-2 rounded bg-blue-6" onPress={...}>Save</Button>
```

## Variant groups

Write a variant once for several classes:
`className="flex active:(bg-blue-6 opacity-50)"` is
`active:bg-blue-6 active:opacity-50`. Groups nest (`dark:(p-4 active:p-2)`)
and need no setup: every engine expands them before resolving. This is Kbach's
own syntax, not Tailwind CSS's.

## Compose: name a set of classes

Name a class list once in `kbach.config.js` and use the name:

```js
module.exports = {
  compose: {
    btn: 'px-4 py-2 rounded-lg',
    'btn-primary': 'btn bg-blue-6 active:(bg-blue-7 opacity-90)',
  },
};
```

`<Pressable className="btn-primary md:px-8">`. A name works like any class,
with variants and `!`, and the element's own classes win over a name's
(`btn-primary px-8` gets `px-8`). `compose` can also go under `extend`. Same
config as `@kbach/react`, so one `compose` serves the web and the app.

## What differs on native

React Native has no CSS cascade, so a fixed subset of modifiers is
supported — `dark:`, `sm:`–`2xl:`, `active:`, `hover:`, `focus:`,
`disabled:`, and `data-[…]:`/`aria-[…]:`. `group-*`/`peer-*`/`has-[…]` and
container queries parse without error but do not apply. When two classes
set the same property the more-specific one wins regardless of source
order (`dark:bg-black bg-white` → black in dark mode).

`hover:` only fires for pointer-capable input (mouse/trackpad) — it's
inert on pure touch, so don't expect it to do anything on a phone/tablet
with no attached pointer.

`disabled:`/`aria-[…]:`/`data-[…]:` read that exact element's own props —
never a parent's, since there's no `group-disabled:`-style cascade to
inherit through. `<Pressable disabled><Text className="disabled:text-gray-5">`
does nothing to the `Text`, silently, because `Text` never received a
`disabled` prop of its own; the prop has to be repeated on whichever
element the modifier is written on:
`<Pressable disabled><Text disabled className="disabled:text-gray-5">`.

Expo Go, and iOS in ANY build type (no native engine there yet — see the
callout at the top), cover the same documented subset of utilities (no
grid, filters, gradients, or DOM-only typography). Expo Web and a real
**Android** dev-client/CLI build cover the full set.

A malformed or misused value fails safely — a deduped, dev-only
`console.warn` naming the offending class and the fix, never a crash or
silently-wrong output. Confirmed across CSS-injection attempts, invalid
`calc()` operands, and double-mounting.

`clsx()` — this package's own bundled copy, `import { clsx } from
'@kbach/react-native'` — composes conditional class strings the same way
the standalone `clsx` package does. You don't need it for `dark:`/`sm:`/
etc. (those work as plain classes), but it's there for `isActive &&
'bg-blue-6'`-style composition.

See [this package's own AGENTS.md](https://github.com/semsakadanupol/kbach/blob/main/packages/react-native/AGENTS.md)
for the complete reference — modifier list, `calc()`/`min()`/`max()`/
`clamp()` support, dynamic tokens, monorepo setup, and failure modes; see
the [root AGENTS.md](https://github.com/semsakadanupol/kbach/blob/main/AGENTS.md)
for `kbach.config.js` and how the underlying engine is built.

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
