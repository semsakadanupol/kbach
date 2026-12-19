# `@kbach/react` — reference for AI assistants

The web binding of [Kbach](https://github.com/semsakadanupol/kbach) — the
same Tailwind-v4-shaped class-name vocabulary as `@kbach/react-native`,
resolved at **build time** into a real CSS file via a shared Rust/WASM
core. This file covers `@kbach/react` only; for the cross-package
overview, `kbach.config.js` reference, the color palette, and how the
underlying engine is built, see the repo root's
[AGENTS.md](https://github.com/semsakadanupol/kbach/blob/main/AGENTS.md).

> **Before writing a single class, know this — Tailwind familiarity
> actively misleads here:** color shades are `1`–`12` (lightest→darkest),
> not Tailwind's `50`–`950`. `bg-blue-500` is not a Kbach class — it
> silently resolves to nothing (an "Unknown class ... Typo?" dev warning,
> not a visible color, and ONLY if the string was actually reachable by
> the static scanner — see §2). The real class is `bg-blue-6`. Full
> palette: root AGENTS.md §7. Everything else in real Tailwind's utility
> vocabulary works here essentially as-is — unlike `@kbach/react-native`,
> web has the full modifier set with no native-platform gaps.

---

## 1. Install + wire up the build

```sh
npx @kbach/cli init
```

Automates everything below — installs `@kbach/react`, patches
`vite.config.ts` or `postcss.config.js` via a format-preserving codemod
(never string templating), and for the PostCSS path ensures the marker
pair exists in `globals.css`. Safe to re-run at any time (idempotent —
reports "already wired up" rather than duplicating an entry). See
[`packages/cli/AGENTS.md`](../cli/AGENTS.md) for exactly what it detects
and changes, and what it does when a codemod can't safely apply (prints
the same manual snippet shown below, rather than guessing).

The manual steps below are both the CLI's own fallback and the accurate
reference for what it actually does — start here if you're wiring this
up by hand, or the CLI reported it couldn't:

```sh
npm install @kbach/react@beta
```

**Vite:**

```ts
// vite.config.ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { kbach } from '@kbach/react/vite';

export default defineConfig({ plugins: [kbach(), react()] });
```

**Next.js / any PostCSS bundler:**

```js
// postcss.config.js
module.exports = { plugins: { '@kbach/react/postcss': {} } };
```

```css
/* globals.css — the plugin fills between these markers */
/* kbach:start */
/* kbach:end */
```

The bundler runs every stylesheet through PostCSS (other global CSS files,
CSS modules); the plugin fills only the one with the markers and returns
at once for the rest: no project scan, no watcher dependencies, no
warning. Only half a marker pair warns. Through 1.0.0-beta.32 each
stylesheet without markers scanned the whole project, made itself rebuild
on every source change, and printed a "no marker pair" warning (found
moving the docs site to Next.js, 2026-11-19).

Then import the generated CSS once from your entry point
(`import './kbach.css'` for Vite; `import './globals.css'` for PostCSS) and
write `className="..."` normally.

**Variant groups (1.1.1-beta.0):** `className="p-4 hover:(bg-blue-7 shadow-lg)"`
works as `hover:bg-blue-7 hover:shadow-lg` (root AGENTS.md §8.2). With Vite
nothing more to do: the plugin's `transform` hook rewrites groups in your
files' strings (`src/vite-plugin/groups.ts`). With Next.js wrap the config:

```js
// next.config.js
const { withKbach } = require('@kbach/react/next');
module.exports = withKbach({ /* your config */ });
```

`withKbach` adds `@kbach/react/loader` (`src/loader.ts`) for Turbopack
(`turbopack.rules`, `{ not: 'foreign' }`, no `as`: the file stays TSX) and
for webpack (an `enforce: 'pre'` rule), keeping your own rules and webpack
function. It takes any object (`T extends object`), so a typed `next.config.ts`
(`const nextConfig: NextConfig = …; export default withKbach(nextConfig)`)
type-checks: through 1.1.1-beta.2 (fixed in 1.1.1-beta.3) the parameter was `Record<string, unknown>`,
which Next's `NextConfig` interface isn't, and `next build` failed with TS2345.
`src/next.types.test.ts` is checked against Next's real types by the
package's lint (`next` is a devDependency for it). Without groups you don't need it. The PostCSS plugin reads groups
on its own (the scanner expands them).

**Compose** (`kbach.config.js` top-level `compose: { btn: 'px-4 py-2' }`,
`KbachConfig.compose` in config.ts, put on the theme as `compose`): a name is
NOT rewritten in source (the transform only touches `:(`), it stays in the
class string, and the engine writes its classes' rules under the name's own
selector. Nothing to set up: the scanner finds `btn-primary` like any class,
and `kb('btn')` / the Vite and PostCSS plugins all just pass the theme. Root
AGENTS.md §8.3 has how and why; `vite-plugin/compose.build.test.ts` is the
real-build check.

## 2. How resolution works

1. At build time the plugin walks your `include` dirs (`src`, `app`,
   `pages`, `components` by default), extracts every string that looks like
   a class list, and hands each to the WASM engine. A string on either side
   of a comparison (`lang === 'diff' && 'bg-green-6/10'` inside `clsx()`)
   is a tested value, not classes, and is skipped (scan.ts
   `pushClassLikeStrings`); before 1.0.0-beta.30 it was warned about as an
   unknown class. The dev server's watcher (`add`/`unlink`,
   `handleHotUpdate`) reads exactly the files that walk reads
   (`isScannedSourceFile`, scan.ts: a source file under an `include` dir,
   outside `SKIP_DIRS` and dot folders). Through 1.1.1 it read any changed
   `.js`/`.ts` outside `node_modules`, so a production build written while
   the dev server ran (`build/client/assets/three-….js`) was scanned, and
   three.js's minified `` `[\\[\\]\\.:\\/]` `` became two broken rules in
   a project's kbach.css (2026-12-17). A file outside every `include` dir
   is no longer read on a hot update either, the same as on a fresh start.
2. The engine parses each class → emits CSS rules (with the correct
   `@media` / selector wrappers for modifiers).
3. Rules are written between the `/* kbach:start */` / `/* kbach:end */`
   markers of a `kbach.css` file. The plugin finds an existing marked file
   under your source dirs or the project root, else creates one; pass
   `cssFile` to pin the path. `format.ts` sorts them into cascade order, then
   groups them the way a person would write them: neighbouring rules for the
   same selector become one block, and neighbouring rules under the same
   `@media`/`@supports` share one (`ruleMerge.ts`; before 1.1.1-beta.4 a
   compose name came out as one `.btn-primary { … }` per class, each hover rule
   in its own `@media (hover: hover)`), then each breakpoint's rules go in one
   block (`mediaMerge.ts`). Only neighbours merge, so the cascade can't
   change: the declarations, their order, selectors and at-rules are exactly
   the engine's (`ruleMerge.test.ts`). Repeated properties are kept, since
   some are deliberate older-browser fallbacks.
4. At runtime `className` is a plain string prop — **nothing calls the
   engine**, the CSS already exists. No async init.

Mode-aware colors (`surface: { light, dark }`, built in or from
`kbach.config.js`) compile to `rgb(var(--kb-color-<name>))` against the
class as written (`.bg-surface`). `staticCss/engine.ts` gets this by
handing the engine `withColorVariables(theme)` (colorVariables.ts).
`format.ts` writes the light values in kbach.css's one `:root` (with
`--kb-dark-mode` and the extracted `--color-*`/`--spacing-*`) and the dark
ones under the dark-mode selector after it, via `colorVariableParts(theme,
used)`: only the colors the rules reference (`var(--kb-color-<name>)`).
Up to 1.0.0-beta.30 it wrote every mode-aware color in the theme, used or
not, in a second `:root` of its own. Pruning is safe because `kb()` and
`useColors()` inject the full set at runtime (`ensureColorVariablesInjected`,
`colorVariablesCss(theme)`). `kb()` uses the
same variable form (kb.ts `refreshEngineTheme`, 1.0.0-beta.29+) and
injects the variables, so `kb('bg-surface')` returns `bg-surface`
unchanged; only a mode-aware color whose values aren't hex still comes
back expanded (`bg-[…] dark:bg-[…]`), which is why callers must use the
string `kb()` returns.

## 3. Runtime pieces (opt-in, these DO call the engine)

- **`kb(dynamicClassString)`** — resolve a class list assembled from
  runtime data (`kb(\`bg-${color}-6\`)`). Requires `await initKbach()` once
  before first use. Prefer a `safelist: [...]` plugin entry when the
  possible values are known ahead of time (stays fully static).
  It leaves classes the static kbach.css already defines to that file
  (kb.ts `staticClasses`, found by the `--kb-dark-mode` declaration the
  plugin writes on `:root`). Before 1.0.0-beta.29 it injected them again,
  into a `<style data-kbach>` that comes later in the document, so a
  runtime `.grid` beat a static `@media (min-width: 1024px) .lg:hidden`
  on another element: responsive classes broke once `kb()` ran.
- **`@kbach/react/jsx-runtime`** — a `jsxImportSource` override that
  intercepts *every* element's `className` at runtime instead of relying on
  the static scan. Also needs `await initKbach()`.
- **No-build CDN usage is a SEPARATE package, `@kbach/browser`**
  (packages/browser), which bundles this package's runtime modules (`kb`,
  `theme`, `config`, `colorVariables`, `darkModeStore`, `wasmLoader`)
  straight from `src/`. Renaming or changing those modules' exports (or
  `wasmLoader.ts`'s internal `initKbachFrom`) breaks that package, and its
  own tests catch it. See [packages/browser/AGENTS.md](../browser/AGENTS.md).

## 4. Dark mode

`dark:` classes work through plain CSS with zero setup, following the OS
(`@media (prefers-color-scheme)`).

For a **manual toggle**, add one line to `kbach.config.js`:

```js
export default { darkMode: 'attribute' }; // or 'class'
```

Nothing else — the plugin auto-discovers the file, and the runtime reads
the strategy back out of the generated CSS. Then:

```tsx
import { useTheme } from '@kbach/react';
const { mode, isDark, toggle, setMode } = useTheme();
```

No provider needed (`useTheme` reads a global store). `<ThemeProvider
defaultMode="dark">` only seeds a startup default. Outside React:
`getGlobalDarkMode()` / `toggleGlobalDarkMode()` / `setGlobalThemeMode()`.

Pure-runtime (`kb()`-only, no build step): call `applyKbachConfig({
darkMode: 'attribute' })` yourself once before first render.

**Storage that throws:** darkModeStore reads `window.localStorage` inside a
try (`storage()`), since in a frame sandboxed without allow-same-origin the
getter itself throws a SecurityError. Until 1.1.1-beta.8 the read was outside
it, so the module threw as it loaded and an app (or `@kbach/browser`, which
bundles this store) in such an embed styled nothing. The choice then lives
for the session only. `darkModeStore.test.ts` "loads and works where merely
reading window.localStorage throws".

**Server rendering (Next.js):** with `'attribute'`/`'class'` the store writes
`data-theme`/`dark` onto `<html>` in the browser before React hydrates
(darkModeStore.ts), so `<html>` needs `suppressHydrationWarning` or React
logs a hydration mismatch for its `className`/`data-theme` (seen in a
create-next-app project, 2026-11-29). It only silences `<html>`'s own
attributes.

**No flash on load (1.1.1-beta.6):** `themeScript()` (themeScript.ts) is the
inline script that applies the saved choice before the first paint, the same
logic as darkModeStore's startup (`localStorage['kbach-theme']`, else
`defaultMode`, else the system; `dark`/`light` class for 'class',
`data-theme` for 'attribute'; storage that throws is caught). The Vite
plugin injects it first in index.html's `<head>` (`transformIndexHtml`,
`head-prepend`) when `darkMode` is 'class' or 'attribute', not for 'media'.
Option: `themeScript: { defaultMode } | false`. With server rendering
(Next.js, React Router: no index.html) render `<KbachThemeScript
defaultMode="…" />` (KbachThemeScript.tsx) in `<head>`. Without a
`darkMode` it sets both markers, right for either strategy: the store's own
first apply removes the one the page doesn't use. `themeScript.test.ts` (the
script in every state), `vite-plugin/themeScript.build.test.ts` (a real
Vite build, opened in jsdom with a saved choice). Before it, a dark-mode
visitor saw the light page until the app's JavaScript ran.

## 5. Plugin options (`KbachPluginOptions`)

`root`, `theme` (a resolved `ThemeConfig`), `config` (a `KbachConfig`, same
shape as `kbach.config.js` — see the root AGENTS.md's config reference),
`include` (dirs to scan), `safelist` (classes to always emit), `cssFile`
(explicit output path), `themeScript` (the no-flash script in index.html:
`{ defaultMode }`, or `false` to leave index.html alone; §4). PostCSS: `root` defaults to `process.cwd()`; pass
it if `postcss.config.js` isn't at the project root.

## 6. Exports

`initKbach`, `isKbachReady`, `kb`, `disableRuntimeCSS`,
`isRuntimeCSSDisabled`, `setTheme`, `getTheme`, `defaultTheme`,
`KbachReset`, `KbachThemeScript`, `themeScript`, `resolveKbachConfig`, `applyKbachConfig`, `useTheme`,
`ThemeProvider`, `useColors`, `clsx`, `getGlobalDarkMode`,
`getGlobalThemeMode`, `setGlobalThemeMode`, `toggleGlobalDarkMode`,
`subscribeGlobalDarkMode`. Types: `ThemeConfig`, `ColorEntry`,
`ContainerConfig`, `DarkModeStrategy`, `KbachConfig`, `ThemeState`,
`ThemeProviderProps`, `ThemeMode`, `ThemeScriptOptions`, `ColorsAPI`, `ColorScale`, `ClassValue`,
`ClassDictionary`, `ClassArray`. The docs site's `tests/e2e/api-reference.mjs`
fails when an export here is missing from the React API page.

Subpaths: `/vite`, `/postcss`, `/jsx-runtime`, `/jsx-dev-runtime`,
`/tools` (since 1.1.0), `/loader` and `/next` (since 1.1.1-beta.0: the Next.js side
of variant groups, see §1) and `/package.json`. `/tools` is for tools built
on Kbach, so they never keep a copy of this package's code:
`formatKbachCSS`, `KBACH_START`, `KBACH_END` (kbach.css as the plugin
writes it), `withColorVariables`, the completion list `MODIFIERS` /
`BASE_UTILITIES` (`src/tools/generatedVocabulary.ts`, `npm run
generate:vocabulary`) and `COLOR_PREFIXES`, `classesWithOffsets` (1.1.1-beta.0:
every class in a class string with its variant group's variants applied, and
where its own text is, for editors; `src/tools/groups.ts`, held to the
engine's cases by its test), types `RuleEntry` and `ClassAt`. The docs'
playground and kbach-vscode use it. Each subpath has `.d.mts` types for
`import` and `.d.ts` for `require`, plus a `typesVersions` entry for
TypeScript's older `node` resolution, which ignores `exports`;
`src/packageExports.test.ts` fails when a new subpath misses either.

## 7. Editing kbach.config.js

The Vite plugin watches `kbach.config.{js,mjs,cjs}` at the root: on a
change it re-reads the file, rebuilds the theme and a fresh engine,
rescans and rewrites kbach.css, with no restart (`reloadConfig` in
vite-plugin/index.ts, 1.0.0-beta.29+). A config that fails to load
mid-edit is reported and the last good theme kept. Both loaders bypass
Node's module cache (`delete require.cache[…]`; `import()` with a `?t=`
query, marked for webpack, Turbopack and Vite to leave alone). Don't build
that import with `new Function`, as it was until 1.1.2-beta.2: security
scanners (Socket) report the package as running code from text. A `.js` config that is an ES module goes straight
to `import()`: in an ESM-type project, and one written with `export`/
`import` in a project without `"type": "module"` (`looksLikeEsModule`, the
Next.js default: `create-next-app` sets no `type`). Node 22+ can `require()`
either, but into the ESM cache, where clearing `require.cache` never
reached it. Through 1.1.1-beta.1 (fixed in 1.1.1-beta.2) the second case was missed, so under
`next dev` (Turbopack and webpack) every edit to such a config needed a
server restart; `postcss-plugin/index.test.ts` "reads an edited
kbach.config.js fresh" runs the built plugin twice in one real Node process
to hold it. The PostCSS
plugin re-reads the config on every run the same way, and registers it
as a postcss `dependency` message so Next.js rebuilds on save. An explicit
`config`/`theme` plugin option disables the watcher.

## 8. Unknown-class warnings

In development, a scanned class that resolves to nothing (and isn't
defined in the project's own CSS) prints a terminal warning with its
`file:line:column`. It names the fix when there is one, from the
engine's `suggest_class` (vite-plugin/wasmNode.ts
`suggestClassForToken`): `bg-blue-500` → "did you mean bg-blue-6? Kbach
color shades run 1–12, not 50–950.", `flexx` → "did you mean flex?".
The suggestion is computed only for a class that is really unknown.

Only a class written where a class is certain is checked: `className=`/
`kb=` (a string or a `{…}` expression) and the arguments of `clsx(`/`cn(`/
`classnames(`/`cx(`/`kb(` (scan.ts `extractClassCandidates`, its `checked`
set). The scanner's catch-all over every other template literal still
feeds the engine, so a class list kept in a variable gets its CSS, but a
typo there isn't reported, the same trade kbach-vscode makes. Through
1.1.2-beta.0 every word of those template literals was checked, so a
sentence (`` `Read about ${title}` ``) or a CSS value
(`` `-${h}px 0px 0px 0px` ``) printed a warning per word ("Read", "about",
"0px", "co-worker." …) on every dev-server start (2026-12-17, a React
Router portfolio). The `at file:line:column` now points at the class
written whole, not the first place its letters appear (`in` used to point
inside `Links`).

The scanner isn't a JS parser. Comments come out first, and
vite-plugin/lexer.ts decides where a string, a regex literal and a `//`
comment start and end, for it and for the variant-group rewrite
(groups.ts). Through 1.1.2-beta.1 any quote opened a string that ran to
the next one like it, so a quote in a regex (`` /["'`]/ ``) or an
apostrophe in JSX text (`Don't`) turned the file inside out after it: a
JSDoc's `className="…"` was reported as `Unknown class …` (2026-12-18).
The same slip lost real classes, which then had no CSS in a static build:
those after a regex holding `//` or `/*`, or after a bare `https://…` in
JSX text on the same line. A `className="…"` string written over several
lines wasn't read at all; it is now. A token without a letter or a digit
is never a class.

## 9. Common failure modes

- **`p-(--gap)`, `bg-blue-6/(--o)`, `text-(length:--size)` (any class
  using the CSS-variable shorthand) produce no CSS in a static build** —
  releases through 1.0.0-beta.29: the scanner (vite-plugin/scan.ts
  `hasUnbracketedParen`) dropped every token with a parenthesis outside
  brackets, to keep prose like `kb()` out of the class list, so these
  never reached the engine. `kb()` at runtime was unaffected. The scanner
  now lets through a `(--name)` / `(hint:--name)` group that follows a `-`
  or `/`. The bracket spelling (`p-[var(--gap)]`) always worked.
- **`animate-wiggle` from `extend.keyframes`/`extend.animation` has no
  style, or `animate-[spin_3s_linear_infinite]` doesn't spin** — you're on
  `@kbach/react` 1.0.0-beta.34 / core-engine 1.0.0-beta.21 or earlier:
  config keyframes were lost in the move to the Rust engine. Restored in
  1.0.0-beta.35 / core-engine 1.0.0-beta.22 (see the root AGENTS.md §6.2).
  kbach.css keeps one copy of each `@keyframes` block (`format.ts`), even
  when several classes use it.
- **A press style loses to the hover style under `dark:`, `md:` or
  `motion-safe:`** (`dark:hover:bg-x dark:active:bg-y` keeps the hover
  color while pressed; `motion-safe:active:animate-none` doesn't stop
  `motion-safe:hover:animate-spin`), and only on some pages: you're on
  `@kbach/react` 1.0.0-beta.35 / core-engine 1.0.0-beta.22 or earlier,
  where two rules with the same highest variant tied and the first one used
  on the page won. Fixed in core-engine 1.0.0-beta.23 (root AGENTS.md,
  "Rule order with several variants"). A plain `active:` still loses to
  `motion-safe:hover:` by design: `motion-safe:` is a later tier.
- **Build fails after adding/editing `kbach.config.js`** — an unquoted
  hyphenated object key (`surface-dim:` instead of `'surface-dim':`) is a
  syntax error; `loadConfigFile` (vite-plugin/index.ts) re-throws it
  rather than silently falling back to defaults, so the whole build fails
  loudly. Quote the key.
- **A dynamic `kb(...)` call returns nothing / throws** — `initKbach()`
  hasn't resolved yet. It's async; await it once before the first `kb()`
  call, or prefer a static `safelist` entry when the value set is known
  ahead of time.
- **A mode-aware color class (`bg-surface`, or a `{ light, dark }` color
  from `kbach.config.js`) has no style at all with plain `className`** —
  `@kbach/react` 1.0.0-beta.28 and earlier wrote rules only for the
  engine's expanded `bg-[#…] dark:bg-[#…]` classes, which only `kb()` and
  the jsx-runtime path ever put on an element. Fixed in the release after
  beta.28 (see §2). On an affected version, use the jsx-runtime path or
  write the two classes yourself.
- **A class works in one file but not another** — it's outside every
  `include` dir the plugin scans (default: `src`, `app`, `pages`,
  `components`). Add the directory via the plugin's `include` option.
