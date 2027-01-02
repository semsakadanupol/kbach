# `kbach-react-native`: reference for contributors and AI assistants

Kbach for Expo. Each `className` becomes a **style object at render time**. It
ships no native code, so it runs in Expo Go as well as in Expo builds. The config file, colors, variants and the engine are in the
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
npx kbach-cli@beta init
```

It does everything below and is safe to run again. By hand:

1. `npm install kbach-react-native@beta`
2. Add the plugin to `babel.config.js`:

   ```js
   module.exports = function (api) {
     api.cache(true);
     return {
       presets: ['babel-preset-expo'],
       plugins: ['kbach-react-native/babel-plugin'],
     };
   };
   ```

3. Then, depending on the project:

   | Project | Next step |
   | :-- | :-- |
   | Expo Go, Expo Web, a development build | `npx expo start --clear` |
   | EAS | Nothing more: there's no native code to rebuild |

After changing `babel.config.js` or `kbach.config.js`, restart with `--clear`. A
plain restart may keep the old result.

A React Native app without Expo can add it with `npx install-expo-modules@latest`;
`init` says so instead of setting up a project without Expo.

## How it works

The babel plugin does two things in each of your files:

1. Sends JSX through Kbach's runtime (`@jsxImportSource`), so `className` works.
2. Applies `kbach.config.js` before the first render, if the file exists.

Then one of two engines makes the style:

| Running on | Engine | Covers |
| :-- | :-- | :-- |
| Android and iOS: Expo Go, development and release builds | JavaScript (`src/jsEngine/`) | Everything React Native can show: see [What works where](#what-works-where) |
| Expo Web | Rust, as WASM | Everything, as real CSS |

Your app brings its own `react-native`: use 0.81 (Expo SDK 54) or newer, the first with no
known security holes in it or in what it installs. npm doesn't check this. `package.json` names
`react-native` in `peerDependenciesMeta` only, as an optional peer of any version: package
managers still give Kbach the app's own copy, and security scanners don't list everything React
Native installs as Kbach's. **Don't remove that entry:** in a pnpm workspace Kbach would then get
another app's React Native.

## Variants

| Variant | Works from |
| :-- | :-- |
| `dark:`, `not-dark:` | The current color scheme |
| `sm:` to `2xl:`, `max-md:`, `not-md:`, your own screens | The window width. Every one follows a turned phone or an opened foldable by itself (`reactiveElement.ts` reads the names from the theme) |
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
  beats `bg-white` in dark mode. If equal, the element's own beat a compose name's, then the
  narrower wins (`pl-8` over `px-4`: `narrowness.ts`), then the last one. `transform-none`
  always clears the transforms before it.

**Not supported on a phone** (accepted, but no style): `group-*`, `peer-*`, `has-[…]`,
container queries, `*:`, `**:`, `before:`, `after:` and other pseudo-elements. Expo Web
styles with CSS, so all of them work there.

## What works where

| | Phone (Android, iOS) | Expo Web |
| :-- | :-- | :-- |
| Layout, spacing, borders, radius, colors, text, shadows | Yes | Yes |
| 2D transforms, `rotate-x/y`, `backface-*` | Yes | Yes |
| `object-contain` … `object-scale-down` (on `<Image>`), `container` | Yes | Yes |
| "Unknown class" warnings at run time | No: the VS Code extension shows them as you type | Yes |
| Grid, filters, gradients, rings | No | Yes |
| Transitions, animations | No | Yes |
| [Kbach's own classes](https://github.com/semsakadanupol/kbach/blob/main/AGENTS.md#kbachs-own-classes) (`pt-safe`, `p-fluid-8` …) | No | Yes |

- `container` on a phone is the full width, with the config's `center` and `padding`
  (a padding per screen size uses its `DEFAULT`). The max-width steps are web only.

- For a focus outline use `border-*` or `shadow-*`, since rings don't exist here.
- For the notch, home bar and an iPhone Duo's column on the right use
  `react-native-safe-area-context` on all four sides; `pt-safe` is web only.
- `text-lg` sets only the font size. Add `leading-*` for a line height.

## Dark mode

```tsx
import { useTheme } from 'kbach-react-native';
const { mode, isDark, setMode, toggle } = useTheme();
```

No setup or provider needed. On Expo Web the store keeps the choice in
`localStorage['kbach-theme']` itself (the same key as `kbach-react`). On a phone, to
remember it, pass any `{ getItem, setItem }` storage:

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
import { setDynamicToken, useDynamicToken } from 'kbach-react-native';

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
"a string or a set of shades". A color changes with the mode when the config writes it as
`{ light, dark }` or puts it in the `dark` block (`config.ts`).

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
| `kbach-react-native` | Classes: `resolveStyle`, `clsx` |
| | Theme: `defaultTheme`, `getTheme`, `setTheme`, `resolveKbachConfig`, `applyKbachConfig`, `useColors` |
| | Server rendering: `KbachStyles` (Expo Web: CSS and saved theme in the HTML; a phone renders its children) |
| | Dark mode: `useTheme`, `ThemeProvider`, `getGlobalDarkMode`, `getGlobalThemeMode`, `setGlobalThemeMode`, `toggleGlobalDarkMode`, `subscribeGlobalDarkMode` |
| | Tokens: `setDynamicToken`, `getDynamicToken`, `deleteDynamicToken`, `subscribeDynamicTokens`, `useDynamicToken` |
| | Elements: `Button`, `Paragraph`, `H1` to `H6` |
| | Types: `ThemeConfig`, `ColorEntry`, `ContainerConfig`, `StyleObject`, `KbachConfig`, `ThemeState`, `ThemeProviderProps`, `ThemeStorageAdapter`, `ThemeMode`, `KbachStylesProps`, `ColorsAPI`, `ColorScale`, `ClassValue`, `ClassDictionary`, `ClassArray`, `ButtonProps`, `ParagraphProps`, `HeadingProps` |
| `/babel-plugin` | The babel plugin |
| `/jsx-runtime`, `/jsx-dev-runtime` | Added by the plugin |

A new export needs a line on the docs' React Native API page (checked there).

## Code notes

| File in `src/` | Job |
| :-- | :-- |
| `babel-plugin.js` | The two changes in [How it works](#how-it-works) |
| `jsxRuntimeCore.ts` | Android and iOS: reads an element's props, and styles it or makes it a `ReactiveElement` |
| `reactiveElement.ts` | Which classes make an element redraw, and the component that does |
| `stateVariants.ts` | Settles `hover:`, `focus:`, `disabled:`… before the engine runs |
| `elementStyle.ts` | The `style` for a class string: dynamic tokens, percent sizes, the element's own style |
| `jsxRuntimeCoreWeb.ts` | The same for Expo Web, where classes become real CSS |
| `nativeBridge.ts` | Runs the JavaScript engine, with a cache and the dev warnings |
| `jsEngine/` | The JavaScript engine |

Traps:

- **The JavaScript engine must match `resolve_style.rs`.** The docs' playground and
  class tables use the Rust one. Add a case to `jsEngine/parity.test.ts` for every
  change in either (build `core-engine` first).
- **No native code.** Expo Go can't load it. `packageExports.test.ts` checks that
  `files` lists only JavaScript and text.
- **Groups and compose names are expanded before the redraw checks**
  (`flatClasses`), or a `dark:` inside one wouldn't react to a theme change.
- **The theme lives on `globalThis`, not in a module variable.** If a bundle ever
  holds two copies of the package, both must see the same theme.
- **On Expo Web every class is in `data-kb`, `group` and `peer` too.** react-native-web
  drops `className`, so the CSS (`generate_css_attr`) selects `[data-kb~="group"]`, not
  `.group`; `group_and_peer_as_attributes` in `css.rs` converts the ancestor part.
- **Expo Web renders pages on the server** (the `server` and `static` outputs; Expo's
  app template uses `server`). There is no `document` there, and React throws on a
  `useSyncExternalStore` without its third argument. So every hook passes a server
  value. `cssInjector.web.ts` keeps the server's rules (ordered, capped at 10,000, `<`
  escaped) and `<KbachStyles>` writes them after the app, where React moves them into
  `<head>`, before react-native-web's styles: that's why `css.rs` gives web selectors
  a second `[data-kb]`. Its theme script comes before the app.
  `serverRendering.test.tsx` checks all of it.
- **`nativeBridge.web` and `cssInjector.web` are shared dist files**, like `theme`.
  With a copy per entry, the runtime's server rules never reach `index.web`'s
  `KbachStyles`. `distSingleton.test.ts` checks it.
- **Every build is CommonJS; there's no ESM build.** An ESM build would carry a
  second copy of the web engine's ~800 KB of WASM, and it loaded a second copy of
  the package's state beside the CommonJS one. Bundlers and Node's `import` load
  CommonJS fine. `packageExports.test.ts` fails on any `.mjs` in `exports`.
- **`setTheme` does nothing when the content is the same.** The babel plugin applies
  the config from every file, so Fast Refresh calls it many times.
- **In `package.json` `exports`:** every web entry needs a `node` condition equal to
  its `browser` one (Expo's server rendering uses it), and the native entries have no
  top-level `import` (dark mode would split in two). `packageExports.test.ts`
  explains both.

## Problems

| You see | Why, and what to do |
| :-- | :-- |
| `className` does nothing at all, no error | The babel plugin is missing, or Metro kept its cache: restart with `--clear` |
| One class does nothing, no warning | React Native can't do it, or it's a typo: see [What works where](#what-works-where). The VS Code extension flags both |
| `disabled:` on a `<Text>` does nothing | The `<Text>` needs its own `disabled` prop |
| The dark mode switch does nothing in a monorepo | Two copies of `react-native`: see [Monorepos](#monorepos) |
| Metro fails to bundle `kbach.config.js` | A key with a hyphen isn't quoted |
| A `ThemeProvider` warning in development | More than one `ThemeProvider` is mounted |
| A change in `resolve_style.rs` doesn't show on a phone | Phones run `jsEngine/`: make the same change there |
| `z-50` on a popup (`anchored/…`) still draws under later content | Every View has `z-index: 0` (react-native-web does this on the web too), so each View is a stacking context and `z-*` only orders siblings. Put the `z-*` on the ancestor that is a sibling of the content to cover |
