# `kbach-react`: reference for contributors and AI assistants

Kbach for the web. It scans your source **at build time** and writes one CSS
file. The config file, colors, variants and the engine are in the
[main reference](https://github.com/semsakadanupol/kbach/blob/main/AGENTS.md).

> **Shades are 1 to 12, not 50 to 950:** `bg-blue-6`, never `bg-blue-500`. Other
> class names work as in Tailwind CSS v4.

**On this page:** [Set up](#set-up) · [How it works](#how-it-works) ·
[Classes built at run time](#classes-built-at-run-time) · [Dark mode](#dark-mode) ·
[Plugin options](#plugin-options) · [Exports](#exports) ·
[Unknown-class warnings](#unknown-class-warnings) · [Code notes](#code-notes) ·
[Problems](#problems)

---

## Set up

```sh
npx kbach-cli@beta init
```

It does everything below and is safe to run again. By hand, start with
`npm install kbach-react@beta`.

**Vite**

```ts
// vite.config.ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { kbach } from 'kbach-react/vite';

export default defineConfig({ plugins: [kbach(), react()] });
```

Then `import './kbach.css'` once, in the entry file. The plugin creates it.

**Next.js, or any PostCSS build**

```js
// postcss.config.js
module.exports = { plugins: { 'kbach-react/postcss': {} } };
```

```css
/* globals.css: the plugin writes between these two lines */
/* kbach:start */
/* kbach:end */
```

Stylesheets without the two markers are left alone.

**[Variant groups](https://github.com/semsakadanupol/kbach/blob/main/AGENTS.md#variant-groups)
in Next.js** also need a wrapper. Vite needs nothing more.

```js
// next.config.js
const { withKbach } = require('kbach-react/next');
module.exports = withKbach({ /* your config */ });
```

## How it works

1. The plugin reads the files in `src`, `app`, `pages` and `components` and
   collects everything that looks like a class.
2. The engine turns each class into CSS rules.
3. The rules go between the markers in `kbach.css` or `globals.css`, in cascade
   order, with neighbouring rules merged.
4. In the browser, `className` is plain text. Nothing runs.

So **write every class in full**. `'bg-' + color` can't be found in the source.

Edits to `kbach.config.js` apply without a restart. If the file breaks while you
edit, the error is shown and the last good theme stays.

## Classes built at run time

| Way | When |
| :-- | :-- |
| `safelist: ['bg-red-6', …]` in the plugin | You know the possible values. Best: still plain CSS |
| `` kb(`bg-${color}-6`) `` | You don't. Run `await initKbach()` once first, and use the string `kb()` returns |
| `jsxImportSource: 'kbach-react'` | Every `className` goes through the engine. Also needs `initKbach()` |

`kb()` doesn't write a class again if `kbach.css` already has it.

## Dark mode

`dark:` follows the system with no setup. For a switch:

```js
// kbach.config.js
module.exports = { darkMode: 'class' }; // or 'attribute'
```

```tsx
import { useTheme } from 'kbach-react';
const { mode, isDark, toggle, setMode } = useTheme();
```

No provider is needed; `<ThemeProvider defaultMode="dark">` only sets the starting
mode. Outside React: `getGlobalDarkMode()`, `toggleGlobalDarkMode()`,
`setGlobalThemeMode()`.

| Setup | No flash of the wrong mode on load |
| :-- | :-- |
| Vite | Automatic: the plugin adds a small script to `index.html` |
| Next.js, React Router | Put `<KbachThemeScript />` in `<head>`, and `suppressHydrationWarning` on `<html>` |
| Only `kb()`, no plugin | Call `applyKbachConfig({ darkMode: 'class' })` before the first render |

## Plugin options

| Option | What it does |
| :-- | :-- |
| `include` | Folders to scan |
| `safelist` | Classes to always write |
| `cssFile` | Where the CSS goes |
| `config` | The config itself, instead of the file. Turns off watching it |
| `theme` | An already merged theme. Turns off watching too |
| `themeScript` | `{ defaultMode }`, or `false` to leave `index.html` alone |
| `root` | The project folder. For PostCSS, when its config isn't at the root |

## Exports

| From | What |
| :-- | :-- |
| `kbach-react` | Classes: `kb`, `initKbach`, `isKbachReady`, `clsx`, `disableRuntimeCSS`, `isRuntimeCSSDisabled`, `KbachReset` |
| | Theme: `defaultTheme`, `getTheme`, `setTheme`, `resolveKbachConfig`, `applyKbachConfig`, `useColors` |
| | Dark mode: `useTheme`, `ThemeProvider`, `KbachThemeScript`, `themeScript`, `getGlobalDarkMode`, `getGlobalThemeMode`, `setGlobalThemeMode`, `toggleGlobalDarkMode`, `subscribeGlobalDarkMode` |
| | Types: `ThemeConfig`, `KbachConfig`, `ColorEntry`, `ContainerConfig`, `DarkModeStrategy`, `ThemeState`, `ThemeProviderProps`, `ThemeMode`, `ThemeScriptOptions`, `ColorsAPI`, `ColorScale`, `ClassValue`, `ClassDictionary`, `ClassArray` |
| `/vite`, `/postcss`, `/next`, `/loader` | The build plugins |
| `/jsx-runtime`, `/jsx-dev-runtime` | For `jsxImportSource` |
| `/tools` | For tools built on Kbach: `formatKbachCSS`, `KBACH_START`, `KBACH_END`, `withColorVariables`, `classesWithOffsets`, `MODIFIERS`, `BASE_UTILITIES`, `COLOR_PREFIXES` |
| `/package.json` | |

A new subpath needs types for `import` and `require`, and a `typesVersions` entry
(`packageExports.test.ts` checks). A new export needs a line on the docs' React
API page (checked there).

## Unknown-class warnings

In development, a class that has no style and isn't in your own CSS is reported
with its file and line, and a fix when there is one: `bg-blue-500` → "did you mean
bg-blue-6?".

Only places where a class is certain are checked: `className=`, `kb=`, and
`clsx()`, `cn()`, `classnames()`, `cx()` and `kb()`. Text elsewhere still gets CSS
if it's a class, but never a warning, so ordinary sentences don't cause false
alarms.

## Code notes

| File in `src/` | Job |
| :-- | :-- |
| `kb.ts` | `kb()`: a class string in, its className out, its rules on the page |
| `liveSheet.ts` | The `<style>` that `kb()` writes to, in cascade order, and the reset before it |
| `staticSheet.ts` | The classes the page's `kbach.css` already has, which `kb()` leaves alone |
| `staticCss/engine.ts` | Scans a project and writes `kbach.css`, for the Vite and PostCSS plugins |
| `vite-plugin/scan.ts` | Finds classes. Not a JavaScript parser |
| `vite-plugin/lexer.ts` | Says where strings, regexes and comments end. Scanning and group rewriting both rely on it |
| `vite-plugin/groups.ts` | Rewrites variant groups. Only in strings, never in code |
| `colorVariables.ts` | Colors that change with the mode, as CSS variables |
| `darkModeStore.ts`, `themeScript.ts` | The saved mode, and the no-flash script. Keep their logic alike |

Traps:

- **Never build code from text** (`new Function`, `eval`). Security scanners report
  the package for it. The config loader uses a normal `import()`.
- **The config loader must skip Node's module cache**, both for `require` and
  `import`, or edits need a server restart. A config written with `export` always
  goes through `import()`.
- **The watcher reads only what a fresh start reads** (`isScannedSourceFile`).
  Otherwise a build's output gets scanned.
- **Only neighbouring CSS rules may merge,** so the cascade can't change. Repeated
  properties are kept on purpose: they're fallbacks for older browsers.
- **Reading `localStorage` can throw** (in a sandboxed frame). Keep it inside the
  `try`.
- **`kbach-browser` bundles files from this `src/`** (`kb`, `theme`, `config`,
  `colorVariables`, `darkModeStore`, `wasmLoader`). Its tests catch a rename.
- **Tests run in Node by default,** which is faster. A test file that needs the DOM
  starts with `// @vitest-environment jsdom`.

## Problems

| You see | Why, and what to do |
| :-- | :-- |
| A class works in one file but not another | That file is outside the scanned folders. Add its folder to `include` |
| The build fails after editing the config | A key with a hyphen isn't quoted |
| `kb()` throws or gives nothing | `initKbach()` hasn't finished. Await it first |
| React warns about `<html>` and hydration | Add `suppressHydrationWarning` to `<html>` |
| A variant group does nothing in Next.js | Wrap the config in `withKbach()` |
