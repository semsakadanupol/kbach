# `@kbach/react-native`: reference for contributors and AI assistants

Kbach for React Native. Each `className` becomes a **style object at render
time**. The config file, colors, variants and the engine are in the
[main reference](https://github.com/semsakadanupol/kbach/blob/main/AGENTS.md).

> **Three things to know first**
>
> 1. **The babel plugin is needed everywhere, Expo Go included.** Without it
>    `className` does nothing, with no error.
> 2. **Shades are 1 to 12:** `bg-blue-6`, never `bg-blue-500`.
> 3. **`group-*`, `peer-*`, `has-[…]`, container queries, grid, `before:` and
>    `after:` do nothing here, without a warning.**

**On this page:** [Set up](#set-up) · [How it works](#how-it-works) ·
[Variants](#variants) · [What works where](#what-works-where) ·
[Dark mode](#dark-mode) · [Sizes and calc()](#sizes-and-calc) ·
[Dynamic tokens](#dynamic-tokens) · [Colors as values](#colors-as-values) ·
[Semantic HTML](#semantic-html-on-expo-web) · [Monorepos](#monorepos) ·
[Exports](#exports) · [Code notes](#code-notes) · [Problems](#problems)

---

## Set up

```sh
npx @kbach/cli init
```

It does everything below and is safe to run again. By hand:

1. `npm install @kbach/react-native`
2. Add the plugin to `babel.config.js`:

   ```js
   module.exports = function (api) {
     api.cache(true);
     return {
       presets: ['babel-preset-expo'],
       plugins: ['@kbach/react-native/babel-plugin'],
     };
   };
   ```

   The React Native CLI uses a plain object and
   `presets: ['module:@react-native/babel-preset']`.
3. Then, depending on the project:

   | Project | Next step |
   | :-- | :-- |
   | Expo Go, Expo Web | `npx expo start --clear` |
   | Expo dev client, EAS | `npx expo prebuild`, then `npx expo run:android` |
   | React Native CLI | `npx react-native start --reset-cache`, then rebuild the app |

After changing `babel.config.js` or `kbach.config.js`, restart with `--clear` or
`--reset-cache`. A plain restart may keep the old result.

## How it works

The babel plugin does two things in each of your files:

1. Sends JSX through Kbach's runtime (`@jsxImportSource`), so `className` works.
2. Applies `kbach.config.js` before the first render, if the file exists.

Then one of three engines makes the style:

| Running on | Engine | Covers |
| :-- | :-- | :-- |
| Android (dev client, CLI) | Rust, in the app | Everything React Native can show |
| Expo Web | Rust, as WASM | Everything, as real CSS |
| Expo Go | JavaScript (`src/jsEngine/`) | [Most of it](#what-works-where) |
| **iOS, every build** | JavaScript (`src/jsEngine/`) | Same as Expo Go: there's no iOS native module yet |

`react-native` is an **optional** peer dependency: your app brings its own. npm
still refuses a version older than 0.70.

## Variants

| Variant | Works from |
| :-- | :-- |
| `dark:`, `not-dark:` | The current color scheme |
| `sm:` to `2xl:`, `max-md:`, `not-md:`, your own screens | The window width |
| `min-[500px]:`, `max-[30rem]:` | The window width, in px or rem |
| `active:` | Press state, on `Pressable` |
| `hover:` | Mouse or trackpad only |
| `focus:` | `onFocus` and `onBlur` |
| `disabled:` | The element's own `disabled` prop |
| `data-[x=y]:`, `aria-[…]:` | The element's own props |

- **Props aren't inherited.** A disabled button doesn't make its text disabled.
  Repeat the prop:

  ```tsx
  <Pressable disabled>
    <Text disabled className="disabled:text-gray-5">Save</Text>
  </Pressable>
  ```

- **The class with more matching variants wins,** in any order: `dark:bg-black`
  beats `bg-white` in dark mode. If equal, the last one wins. `transform-none`
  always clears the transforms before it.

**Not supported** (accepted, but no style): `group-*`, `peer-*`, `has-[…]`,
container queries, `*:`, `**:`, `before:`, `after:` and other pseudo-elements.

## What works where

| | Android | Expo Go and iOS | Expo Web |
| :-- | :-- | :-- | :-- |
| Layout, spacing, borders, radius, colors, text, shadows | Yes | Yes | Yes |
| 2D transforms, `rotate-x/y`, `backface-*` | Yes | Yes | Yes |
| `object-*`, `container`, `w-3xs` / `w-2xs` / `w-xs` | Yes | No | Yes |
| "Unknown class" warnings | Yes | No | Yes |
| Grid, filters, gradients, rings | No | No | Yes |
| Transitions, animations | No | No | Yes |

- For a focus outline use `border-*` or `shadow-*`, since rings don't exist here.
- `text-lg` sets only the font size. Add `leading-*` for a line height.

## Dark mode

```tsx
import { useTheme } from '@kbach/react-native';
const { mode, isDark, setMode, toggle } = useTheme();
```

No setup or provider needed. To remember the choice, pass any
`{ getItem, setItem }` storage:

```tsx
import AsyncStorage from '@react-native-async-storage/async-storage';
<ThemeProvider persist={AsyncStorage}><App /></ThemeProvider>;
```

The saved mode wins over `defaultMode`. Use only one `ThemeProvider`; there is one
mode for the whole app. Outside React: `getGlobalDarkMode()`,
`toggleGlobalDarkMode()`, `setGlobalThemeMode()`.

## Sizes and calc()

| Class | Phone |
| :-- | :-- |
| `text-[20px]`, `p-[1.5rem]`, `p-[calc(16px+8px)]` | Works |
| `w-[calc(100%-3rem)]`, `w-[min(50%,20rem)]`, `h-[clamp(16rem,50%,32rem)]` | Works: measured first, so the right size comes one frame later |
| `text-[2em]`, `text-[50%]`, `h-[10vh]`, `calc(10vw+8px)` | Dropped, with a dev warning |

- A `%` inside `calc()`, `min()`, `max()` or `clamp()` works only for `width` and
  `height`. `calc()` takes one percentage and one fixed size; `min()` and `max()`
  take each as its own argument.
- No spaces inside `[…]`. Use `_`: `w-[calc(100%_-_3rem)]`.

Expo Web is real CSS and has none of these limits.

## Dynamic tokens

A value you can change while the app runs, like a CSS variable:

```tsx
import { setDynamicToken, useDynamicToken } from '@kbach/react-native';

setDynamicToken('sidebar-width', '240px');
<View className="w-[var(--sidebar-width)]" />;
const width = useDynamicToken('sidebar-width'); // '240px', or undefined
```

**Set the first value inside your root component, not at the top of a file.** Metro
may run a file's top level in the middle of another component's render, and React
then warns "Cannot update a component while rendering a different component".

```tsx
function RootLayout({ children }) {
  if (getDynamicToken('accent') === undefined) setDynamicToken('accent', '#8b5cf6');
  return <>{children}</>;
}
```

## Colors as values

```tsx
const colors = useColors();
colors.blue[6];                   // '#3b82f6'
colors.blue['6/50'];              // 50% opacity
colors.alpha(colors.blue[6], 30); // 30% opacity
colors.get('brand');              // your own color, typed as string
```

Use `colors.get('brand')`, not `colors.brand`, which TypeScript sees as
"a string or a set of shades". A color changes with the mode only if the config's
`dark` block has it. The `{ light, dark }` form works on the web only.

## Semantic HTML on Expo Web

`react-native-web` draws `<View>` as `<div>` and `<Text>` as a plain inline tag. A
role makes it the right element: `accessibilityRole="button"` gives `<button>`.
These have the role built in, and are nothing more than that:

`Button` · `Paragraph` · `H1` to `H6`

There's no `Div` or `Input`: `<View>` and `<TextInput>` already do that.

## Monorepos

Metro can load `react` or `react-native` twice, and then the dark mode switch does
nothing. In the app's `metro.config.js`, use `resolver.resolveRequest` to send both
names to the app's own `node_modules`. A normal single project never has this.

## Exports

| From | What |
| :-- | :-- |
| `@kbach/react-native` | Classes: `resolveStyle`, `clsx` |
| | Theme: `defaultTheme`, `getTheme`, `setTheme`, `resolveKbachConfig`, `applyKbachConfig`, `useColors` |
| | Dark mode: `useTheme`, `ThemeProvider`, `getGlobalDarkMode`, `getGlobalThemeMode`, `setGlobalThemeMode`, `toggleGlobalDarkMode`, `subscribeGlobalDarkMode` |
| | Tokens: `setDynamicToken`, `getDynamicToken`, `deleteDynamicToken`, `subscribeDynamicTokens`, `useDynamicToken` |
| | Elements: `Button`, `Paragraph`, `H1` to `H6` |
| | Types: `ThemeConfig`, `ColorEntry`, `ContainerConfig`, `StyleObject`, `KbachConfig`, `ThemeState`, `ThemeProviderProps`, `ThemeStorageAdapter`, `ThemeMode`, `ColorsAPI`, `ColorScale`, `ClassValue`, `ClassDictionary`, `ClassArray`, `ButtonProps`, `ParagraphProps`, `HeadingProps` |
| `/babel-plugin` | The babel plugin |
| `/jsx-runtime`, `/jsx-dev-runtime` | Added by the plugin |

A new export needs a line on the docs' React Native API page (checked there).

## Code notes

| File in `src/` | Job |
| :-- | :-- |
| `babel-plugin.js` | The two changes in [How it works](#how-it-works) |
| `jsxRuntimeCore.ts` | Reads props, and decides what makes an element redraw |
| `nativeBridge.ts` | Picks the engine |
| `jsEngine/` | The JavaScript engine |

Traps:

- **The JavaScript engine must match the Rust one.** Add a case to
  `jsEngine/parity.test.ts` for every change in either (build `core-engine` first).
- **Groups and compose names are expanded before the redraw checks**
  (`flatClasses`), or a `dark:` inside one wouldn't react to a theme change.
- **The theme lives on `globalThis`, not in a module variable.** On Expo Web the
  package is loaded twice, through `import` and through `require`, and both copies
  must see the same theme.
- **`setTheme` does nothing when the content is the same.** The babel plugin applies
  the config from every file, so Fast Refresh calls it many times.
- **In `package.json` `exports`:** every web entry needs a `node` condition equal to
  its `browser` one (Expo's server rendering uses it), and the native entries have no
  top-level `import` (dark mode would split in two). `packageExports.test.ts`
  explains both.
- **The Android `.so` files are committed binaries.** See
  [How the engine is built](https://github.com/semsakadanupol/kbach/blob/main/AGENTS.md#how-the-engine-is-built).

## Problems

| You see | Why, and what to do |
| :-- | :-- |
| `className` does nothing at all, no error | The babel plugin is missing, or Metro kept its cache: restart with `--clear` |
| One class does nothing, no warning | React Native can't do it: see [What works where](#what-works-where). Expo Go and iOS don't warn about typos either |
| `disabled:` on a `<Text>` does nothing | The `<Text>` needs its own `disabled` prop |
| The dark mode switch does nothing in a monorepo | Two copies of `react-native`: see [Monorepos](#monorepos) |
| Metro fails to bundle `kbach.config.js` | A key with a hyphen isn't quoted |
| A `ThemeProvider` warning in development | More than one `ThemeProvider` is mounted |
| A Rust change isn't on Android | The `.so` wasn't rebuilt |
