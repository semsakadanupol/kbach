# Kbach — reference for AI assistants

The shared/cross-package reference: what Kbach is, `kbach.config.js`
(read by both bindings), the color palette, and how the underlying Rust
engine is built. Each binding's own package-specific reference — install,
setup, resolution model, modifiers, exports, failure modes — lives in that
package's own `AGENTS.md`, not here:

- [`packages/react/AGENTS.md`](packages/react/AGENTS.md) — `@kbach/react` (web)
- [`packages/react-native/AGENTS.md`](packages/react-native/AGENTS.md) — `@kbach/react-native`
- [`packages/browser/AGENTS.md`](packages/browser/AGENTS.md) — `@kbach/browser`, the no-build CDN `<script>`
- [`packages/cli/AGENTS.md`](packages/cli/AGENTS.md) — `@kbach/cli`, the setup-automation CLI
- [`packages/vscode-extension/AGENTS.md`](packages/vscode-extension/AGENTS.md) — `kbach-vscode`, the editor extension
- The documentation site (English only since 2026-11-27, https://kbach.vercel.app) is its own repository, [semsakadanupol/kbach-docs](https://github.com/semsakadanupol/kbach-docs), checked out at `apps/kbach-docs` but not part of this one; its `AGENTS.md` covers its build, tests and deploys. It installs the `@kbach/*` packages from npm, so a change here reaches the docs only once it's published.

The user-facing package READMEs are deliberately short; these `AGENTS.md`
files are the authoritative reference.

> **Before writing a single class, read this.** Kbach's class vocabulary
> LOOKS like Tailwind CSS — same utility names, same `dark:`/`hover:`/
> `sm:` modifier syntax, same `bg-`/`text-`/`p-` prefixes — closely enough
> that pattern-matching on Tailwind muscle memory silently produces wrong
> or non-resolving classes in three specific, easy-to-miss ways:
>
> 1. **Shades are `1`–`12`, NOT Tailwind's `50`–`950`.** `bg-blue-500` is
>    not a Kbach class — it silently resolves to nothing (an "Unknown
>    class" warning, not a visible color). The real class is `bg-blue-6`
>    (`1` = lightest, `12` = darkest — the numbering is inverted from
>    Tailwind's too, not just rescaled). See §7.
> 2. **On `@kbach/react-native` specifically, a large chunk of real
>    Tailwind has no native equivalent at all and silently does nothing**:
>    `group-*`, `peer-*`, `has-[…]`, container queries, grid, `before:`/
>    `after:` and other pseudo-elements. These PARSE without error and
>    apply zero style — there is no warning for "this is a real utility
>    native just doesn't support yet" (as opposed to a typo, which DOES
>    warn). See `packages/react-native/AGENTS.md` §4.
> 3. **An arbitrary value's unit matters more on native than on web.**
>    `text-[20px]`/`w-[2rem]` work; `text-[2em]`/`w-[50%]`/`h-[10vh]` on
>    native need real layout/cascade context that doesn't exist at
>    resolve time and get dropped (dev-only warning, not a crash) unless
>    they're one of the specific measured/reduced shapes
>    `packages/react-native/AGENTS.md` §7/§7.1 documents. Web has none of
>    this restriction.
>
> When in doubt about whether a specific class/value/modifier is
> supported, don't guess from Tailwind familiarity — check the relevant
> package's own AGENTS.md, or run `npx @kbach/cli doctor` / rely on the
> dev-time "Unknown class ... Typo?" warning, which is real and accurate
> for a genuine typo (as opposed to the silent-no-op cases above, which
> are real utilities on a platform that doesn't support them yet).

---

## 1. What Kbach is

A utility-first styling engine — the same class-name vocabulary as Tailwind
CSS v4, plus Kbach's own 26-family color palette — with a **shared Rust
core** compiled to different targets, and two thin bindings on top:

| Package | Target | Resolution model |
| :-- | :-- | :-- |
| `@kbach/core-engine` | Rust → WASM (web) + JNI `.so` (Android). Consumed by the two below; not used directly. | Parser + resolvers. |
| `@kbach/react` | Web / DOM | Class strings are scanned at **build time** and compiled to a real CSS file. |
| `@kbach/react-native` | Android (JNI), Expo Web (WASM), Expo Go (JS fallback) | Class strings are resolved to a **style object at render time**. |
| `@kbach/browser` | Plain HTML via a CDN `<script>` (no bundler, no React) | Class strings in the page are resolved **in the browser at load time** (WASM) and watched for changes. Bundles `@kbach/react`'s runtime from source — see [`packages/browser/AGENTS.md`](packages/browser/AGENTS.md). |
| `@kbach/cli` | Node CLI | Not a runtime dependency — automates the setup below via codemods (`init`), read-only diagnostics (`doctor`), and writes Kbach's rules for AI assistants into a project's `AGENTS.md` / `CLAUDE.md` / `GEMINI.md` (`ai`). |
| `kbach-vscode` | VS Code extension | Not a runtime dependency — `className` (and, in an HTML page on `@kbach/browser`, `class`) completion/hover/diagnostics in the editor, validated against the real engine. |

Both bindings read the same optional `kbach.config.js` and expose the same
`useTheme()` / `useColors()` / dark-mode API.

---

## 2. `@kbach/react` (web)

Install, build-plugin wiring (Vite/PostCSS), the runtime `kb()`/
jsx-runtime paths, dark mode, plugin options, and the full exports list
— see [`packages/react/AGENTS.md`](packages/react/AGENTS.md). `npx
@kbach/cli init` automates the Vite/PostCSS wiring below — see §4.

---

## 3. `@kbach/react-native`

Install/setup per target (Expo Go/Web/dev-client, React Native CLI), what
the babel plugin does, the three-engine resolution model (including why
iOS runs the JS fallback in every build type), the native modifier set,
`calc()`/dynamic tokens/colors-as-values, monorepo caveats, the full
exports list, and package-specific failure modes — see
[`packages/react-native/AGENTS.md`](packages/react-native/AGENTS.md).
`npx @kbach/cli init` automates the per-target setup below — see §4.

---

## 4. `@kbach/cli` (setup automation)

`npx @kbach/cli init` detects which of the four frameworks above a
project is (Vite/Next.js → `@kbach/react`; Expo/React Native CLI →
`@kbach/react-native`) and performs the install + config-file wiring
each package's own §1/§2 above documents by hand, via format-preserving
codemods (never string templating) that are safe to re-run at any time.
`npx @kbach/cli doctor` runs the equivalent read-only diagnostics with a
real exit code, usable as a CI gate. Full detail — detection logic, the
exact codemod per framework, the `doctor` check list, non-interactive/CI
behavior, failure modes — in
[`packages/cli/AGENTS.md`](packages/cli/AGENTS.md).

---

## 5. `kbach-vscode` (editor extension)

VS Code `className` completion (and `class` in an HTML page that uses
Kbach, since 0.1.6, with the page's own `window.kbachConfig`), hover
(resolved CSS value + a color swatch), inline diagnostics (unknown class with a one-click typo
quick-fix, plus a React-Native-only "parses but applies no style here"
warning for `group-*`/`peer-*`/grid/pseudo-elements/etc.), and a native
color picker for arbitrary color values — all validated against the real
engine (via its Node-target WASM build, vendored into the extension's
own `dist/` rather than depended on live — see that package's own
AGENTS.md §1 for a real, confirmed gotcha around that), not a second
hand-maintained copy of its rules. It reads each project's own
`kbach.config.js` (§6) through a PORT of `@kbach/react`'s loader + merge
algorithm, so a change to §6's semantics has to be mirrored in
`packages/vscode-extension/src/kbachConfigResolve.ts` /
`kbachConfigLoader.ts` too. Autocomplete's utility list is scraped
fixture tokens plus an engine-verified generated spacing-scale set — not
an exhaustive enumeration, a known, documented limit. Full detail in
[`packages/vscode-extension/AGENTS.md`](packages/vscode-extension/AGENTS.md).

---

## 6. `kbach.config.js` (shared by both bindings, and read by `kbach-vscode`)

A plain JS module exporting a `KbachConfig`. On web the plugin
auto-discovers it at the project root; on native the babel plugin
auto-applies it. Same shape either way. `kbach-vscode` (§5) also loads it
(from the nearest `package.json` directory above the edited file) so
editor diagnostics/completion know about custom colors and values.

```js
module.exports = {
  darkMode: 'media',        // 'media' (default) | 'attribute' | 'class'
  theme: { /* REPLACES a section of the defaults entirely */ },
  extend: { /* MERGES into the defaults — the common case */ },
  compose: { btn: 'px-4 py-2 rounded-lg' },  // named class bundles, §8.3 (extend.compose works too)
};
```

> **Plain JavaScript, not JSON.** Any object key containing a hyphen must
> be quoted: `'surface-dim': '#121318'`. An unquoted `surface-dim:` is a
> syntax error and the whole file fails to load (on native this surfaces as
> a Metro bundling error).

### 6.1 `extend.colors`

Each value is a literal color OR a reference to another color name,
optionally with an `/opacity` suffix (0–100):

```js
colors: {
  brand: '#ff6b35',           // literal hex
  accent: 'orange-5',         // references a built-in palette color
  accentSoft: 'orange-5/50',  // ...at 50% opacity
  brandSoft: 'brand/30',      // references a color defined EARLIER in this object
  danger: 'red',              // not a known name -> literal CSS value
}
```

**Mode-aware colors** — two equivalent forms:

```js
// per-color pair
colors: { surface: { light: 'gray-2', dark: 'gray-11' } }

// grouped `dark` block (better when most colors are mode-aware)
colors: {
  surface: 'gray-2',
  card: 'white',
  dark: { surface: 'gray-11', card: 'gray-9' },
}
```

Both make `bg-surface` (no `dark:` prefix) resolve to the right shade for
the current mode. `dark` is a reserved key, not a color name. A name under
`dark` with no matching top-level entry is skipped. Each side of a pair
may itself be a reference (`'gray-2'`, `'brand/30'`); `@kbach/react`
(web) and `kbach-vscode` resolve it, while `@kbach/react-native`'s own
merge still skips the per-color pair form. In `@kbach/react`'s static CSS
(Vite/PostCSS) and in `@kbach/browser`, a mode-aware hex color compiles to
`rgb(var(--kb-color-<name>))` on the class as written, and the variable is
defined for both modes (`@kbach/react` 1.0.0-beta.31+ writes only the
colors the page's classes use, in kbach.css's one `:root`); releases up to `@kbach/react` 1.0.0-beta.28
expanded it into per-mode classes instead, so a plain `className` got no
style. On native it resolves to the concrete side for the current scheme
at render time.

### 6.2 Other `extend` sections

```js
extend: {
  spacing: { gutter: 24, 4: 20 },                    // p-gutter; p-4 is 20px now
  screens: { '3xl': 1920, md: 800 },                 // 3xl:flex-row; md: now from 800px
  fontFamily: { display: '"Cal Sans", sans-serif' }, // font-display
  container: { center: true, padding: '2rem' },
  keyframes: { wiggle: { '0%, 100%': { transform: 'rotate(-3deg)' }, '50%': { transform: 'rotate(3deg)' } } },
  animation: { wiggle: 'wiggle 1s ease-in-out infinite', 'spin-slow': 'spin 3s linear infinite' }, // animate-wiggle
}
```

**Custom keyframes (web only; core-engine 1.0.0-beta.22, @kbach/react
1.0.0-beta.35).** `resolveKbachConfig` turns each `extend.keyframes` entry
(steps as objects, camelCase or kebab-case properties, or the body as a
CSS string) into the CSS text inside `@keyframes name { … }`, in
`ThemeConfig.keyframes`; `extend.animation` goes to `ThemeConfig.animation`
as is. In the engine (`effects.rs`), `animate-<name>` takes
`theme.animation[name]` before the built-ins, and every `animation` value
(config or `animate-[…]`) goes through `link_builtin_keyframes`, which swaps
a built-in's short name for its real `kb-` keyframes (`spin` → `kb-spin`)
unless the config defines keyframes of that name. `animation_keyframes`
(resolvers/mod.rs) then emits one `@keyframes` rule (order -1) per name in
the value that the theme or the built-ins define; a name that isn't a CSS
identifier is never emitted. The static CSS (`format.ts`) and `kb()` each
keep one copy of a repeated `@keyframes` block. This was first built in
July 2026 (commit 7df5573, the old TypeScript engine) and lost in the move
to the Rust engine; through core-engine 1.0.0-beta.21 `animate-wiggle`
resolved to nothing, and `animate-[spin_3s_linear_infinite]` named
keyframes that didn't exist. `kbach-vscode`'s port of the merge
(`kbachConfigResolve.ts`) does the same. `@kbach/react-native`'s config
merge ignores both (no CSS keyframes on native).

**Breakpoint variants come from the theme, not only the registry.**
`registry.rs` registers the five built-in names (`sm`…`2xl`); any other
name in `theme.screens` (`3xl`, `tablet`) and `max-<name>` for every
breakpoint are resolved against the theme instead: css.rs
`theme_modifier` on web, `native_modifier_state` in resolve_style.rs on
native, and `nativeModifierState` in the JS port (jsEngine/resolveStyle.ts),
which must stay in step (parity.test.ts checks them at five widths).
`3xl:` is `@media (min-width: 1920px)`, sorted with the built-in tiers by
width; `max-md:` is `@media (width < 768px)`, strictly below, so `md:` and
`max-md:` never overlap. On native they compare the window width the same
way. Before core-engine 1.0.0-beta.18 neither worked: the modifier was
skipped and the rule applied at every width. A built-in name the theme
doesn't have (`theme.screens` REPLACES `sm`…`2xl`, so `{ tablet: 768 }`
leaves no `md`) is unknown: no rule on the web (css.rs `build_rule_with_mode`,
`theme.screens.get(modifier)?`), as on native and in the JS port, so the
build and kbach-vscode flag it. Through core-engine 1.1.1-beta.1 the web
side fell back to width 0: `md:flex` was `@media (min-width: 0px)`, at every
width, while native never applied it (fixed in core-engine 1.1.1-beta.2; lib.rs test
`a_built_in_breakpoint_the_theme_replaced_gets_no_rule`).

**An unknown modifier produces no rule** (since 1.0.0-beta.18). Before,
css.rs skipped a modifier the registry didn't know, so a typo like
`hovr:bg-blue-6` painted the background always. The same pass added
`nth-3:`/`nth-last-2:`/`nth-of-type-4:` (plain-number forms) and named
containers: `@container/main` sets `container-name` (web only; native
drops it like `container-type`), and `@md/main:` / `@min-[400px]/main:`
query that ancestor.

**Variants added in 1.0.0-beta.19** (registry.rs, with tests in lib.rs
`variant_gap_tests`):
- **Container sizes:** `@sm:` … `@7xl:` and `@max-md:` use Tailwind CSS v4's
  container scale (`CONTAINER_SIZES`: `@sm` is 24rem, `@md` 28rem), named
  ones too (`@md/main:`). They used to use the screen widths (`@md` was
  768px). The `is_container_responsive` flag is gone; they're plain
  `container_query` conditions.
- **`min-<bp>:`** is `<bp>:` spelled out, on web and on both native engines.
- **`data-open:`** is `[data-open]`.
- **`has-checked:`** is `:has(*:checked)`, any self-condition variant.
- **`group-*` / `peer-*` / `in-*` / `not-*`** take any variant that is only a
  condition on the element itself (`self_condition`): `group-data-open:`,
  `group-data-[state=open]:`, `peer-aria-[…]:`, `group-has-checked:`,
  `not-data-open:`.
- **Media variants:** `forced-colors:`, `inverted-colors:`, `noscript:`, and
  `not-` on a plain media variant (`not-print:` is `@media not print`).
- **Native:** all of these except `min-<bp>:` are web-only. Native skips a
  class behind them, as it does for `group-*`.

**Also in 1.0.0-beta.19, from a comparison with Tailwind CSS 4.3.5's own
variant list** (registry.rs / css.rs, tests in lib.rs
`tailwind_4_3_gap_tests`). Each of these produced no rule before:
- **`not-` on anything at-rule shaped:** `not-md:` / `not-max-md:` /
  `not-3xl:` (`@media not (min-width: 768px)`), `not-dark:` (media:
  `@media not (prefers-color-scheme: dark)`; class / attribute:
  `:not(.dark *)` / `:not([data-theme="dark"] *)`), `not-max-[900px]:`,
  `not-@md:`, `not-@md/main:`, `not-supports-[…]:`. `not-dark:` and
  `not-<breakpoint>:` also work on both native engines.
- **`pointer-none:` / `any-pointer-none:`.**
- **Container queries:** `@min-md:` (`@md:` spelled out), `@[400px]:`
  (`@min-[400px]:` without the `min-`), named ones too. One function,
  registry.rs `container_condition`, now serves the unnamed and the named
  (`/main`) forms; the named `min-[…]`/`max-[…]` path used to skip the
  arbitrary-value safety check.
- **`supports-`:** a bare property (`supports-grid:` is `@supports (grid:
  var(--kb))`), a variable (`supports-(--x):`), and a whole condition in
  the brackets (`supports-[not_(display:grid)]:`,
  `supports-[selector(:has(a))]:`), not only a declaration.
- **Arbitrary at-rules:** `[@media(min-width:900px)]:`, `[@media_print]:`,
  `[@supports(display:grid)]:`, `[@container(min-width:300px)]:`.

**Variant behavior changed in 1.0.0-beta.19** (same comparison):
- **`hover:` is wrapped in `@media (hover: hover)`**, as in Tailwind CSS
  v4, and so are `group-hover:`, `peer-hover:`, `in-hover:` and
  `has-hover:`. On a touch screen `:hover` sticks after a tap; now those
  styles don't apply there at all. `not-hover:` stays a plain
  `:not(:hover)`.
- **`open:`** is `:is([open], :popover-open, :open)` (it was `[open]`, so an
  open popover didn't match); **`inert:`** is `:is([inert], [inert] *)`.
- **`marker:` / `selection:` also reach descendants**: the rule has two
  selectors, `.c::marker, .c *::marker`, so `marker:text-blue-6` on a
  `<ul>` colors its items' markers. css.rs builds a selector list for this;
  an ancestor prefix (`.dark `) goes on each.
- **A variant written after `*:` / `**:` is a condition on the children**:
  `*:data-[x]:flex` is `.c > *[data-x]` (it was `.c[data-x] > *`). Written
  before it, the condition stays on the element (`first:*:flex`). So
  variant order matters once `*:`/`**:` is involved.
- **`max-[900px]:`, `@max-md:`, `@max-[400px]:` are strictly below**
  (`width < …`), like `max-md:` already was. They used `max-width`, so they
  and the matching min variant both applied at exactly the boundary. On
  native too (both engines).
- **`group-[&_p]:` / `peer-[&…]:`**: an `&` in the brackets says where the
  group goes (`.group p `). It used to be left in the selector as written.

`fontFamily` values are web-shaped fallback stacks even in the native
package — native strips them to the first name at resolve time, so the
same config works unmodified on Expo Web.

### 6.3 `theme` vs `extend`

`theme.colors` / `theme.spacing` / `theme.screens` / `theme.fontFamily`
**replace** the built-in section entirely (e.g. `theme.colors` drops the
default 26-family palette). `extend` merges on top. `container`,
`keyframes` and `animation` only exist under `extend` (they're inherently
additive).

### 6.4 Runtime application

`resolveKbachConfig(config)` → a merged `ThemeConfig` (pure function).
`applyKbachConfig(config)` = `resolveKbachConfig` + `setTheme` + re-sync of
dark-mode DOM state. Call `applyKbachConfig` yourself only to change the
theme *after* startup (e.g. a per-user theme after login); the normal
build-time / babel-time path needs no call.

---

## 7. The palette

26 hue families (`gray`, `red`, `orange`, `amber`, `yellow`, `lime`,
`green`, `emerald`, `teal`, `cyan`, `sky`, `blue`, `indigo`, `violet`,
`purple`, `fuchsia`, `pink`, `rose`, `slate`, `zinc`, `neutral`, `stone`,
and since core-engine 1.0.0-beta.19 Tailwind CSS v4.2's four tinted
neutrals `mauve`, `olive`, `mist`, `taupe`), shades `1`–`12` (**1 =
lightest, 12 = darkest** — inverse of Tailwind's 50–950), plus `white`,
`black`, `transparent`, `current`. The four new families are Tailwind's
oklch values converted to sRGB hex; their shade 12 is shade 11 at 0.58x,
the step the older families take.

Used as classes (`bg-blue-6`, `text-gray-11`) or as values via
`useColors().blue[6]`. The shade file is generated from the Rust source of
truth (`generate-palette.mjs`), not hand-maintained in either binding.

---

### Arbitrary properties need a real property name

`[mask-type:luminance]` (`parser.rs`): the name before the colon must be a
CSS property name, plain or vendor-prefixed (`mask-type`, `-webkit-mask`: a
letter first, then letters, digits and `-`) or custom (`--my_var`), checked by
`is_css_property_name`. Before (through core-engine 1.1.1) any text there
passed, so a regex string from a bundled library, three.js's
`[\\[\\]\\.:\\/]`, became the rule `\\[\\]\\.: \\/` (2026-12-17; how it got
scanned: react AGENTS.md §2).

## 8. How the engine is built

`@kbach/core-engine` is a Rust crate. `npm run build` in that package
produces:

- `wasm-pack build --target web` → `dist/` — used by `@kbach/react` and by
  `@kbach/react-native`'s Expo Web path. Vendored as a base64-embedded
  `.wasm` + a trimmed glue file so bundlers don't choke on
  `import.meta.url`.
- `wasm-pack build --target nodejs` → `dist-node/` — used by the build
  plugins (Vite/PostCSS) at compile time.
- `scripts/finish-packages.mjs` then removes the `package.json`, README and
  LICENSE wasm-pack writes into both (they named another package,
  "kbach-core-engine 0.0.0", inside ours). `dist-node/` keeps a
  `package.json` of only `"type": "commonjs"`: the package is ESM.
- `build:android` (cargo-ndk) → `libkbach_core_engine.so` for `arm64-v8a`
  and `x86_64`, copied into
  `packages/react-native/android/src/main/jniLibs/`. **These are prebuilt
  binaries committed into the package** — a Rust change does NOT rebuild
  them at a consumer's build time; the maintainer must re-run
  `build:android` and republish. Verify with a `strings` grep against the
  `.so` when in doubt.
- **After any of those, regenerate React Native's web copy**
  (`npm run generate:wasm-base64` in `packages/react-native`) and rebuild
  `@kbach/browser` (it copies `dist/`'s `.wasm`). `npm run verify:generated`
  at the root fails when a copy is stale. React Native 1.0.0-beta.58 shipped
  an Expo Web engine from 2026-11-14 because this step was skipped for
  core-engine beta.20 to beta.23.
- **After publishing, test what npm actually serves:** `npm run test:live`
  (`scripts/live-test/run.mjs`; `-- --tag latest` or a version, `-- --keep`
  to keep the project). `-- --local`, for BEFORE a publish, packs this
  workspace's built packages instead and skips the CDN check; it also loads
  each React Native web entry (`rn-web-check.cjs`). It installs the published `@kbach/*` (tag `beta` by
  default) into a fresh temp folder, never this workspace, and checks variant
  groups and `compose` through the CDN (jsDelivr, in jsdom with the real
  network), a Vite build, a Next.js 16 build with Turbopack and with webpack,
  and `@kbach/react-native`'s JSX runtime on the JS and the native engine
  (the TurboModule stubbed onto the engine's Node build). Fixtures are in
  `scripts/live-test/fixtures/`. It needs the network, so it isn't part of
  `npm test` or CI. Run it once `npm view @kbach/<pkg> dist-tags` shows the
  new version. Against `--tag latest` (1.0.0, before both features) all six
  steps fail, which is the check that it can fail. 1.1.1-beta.0 shipped a
  React Native reactivity bug the workspace tests missed, and this kind of
  run is what found it.

Every cargo run goes through `scripts/rust-env.mjs` (`scripts/build.mjs`
for the two wasm-pack builds, `build-android.mjs`, and the `.so` check in
`verify-generated.mjs`): `--remap-path-prefix` replaces the build
machine's home, `CARGO_HOME`, `RUSTUP_HOME` and crate folder in the panic
paths Rust embeds. Through core-engine 1.0.0-beta.23 every published
`.wasm` and `.so` carried the maintainer's Windows home folder. Run a new
cargo build through `rustEnv()` too, or the drift check and the published
binaries stop matching.

Internal pipeline (shared by all targets): **parser** (tokenizes a class
into modifiers + utility + arbitrary value) → **registry** (maps each
modifier to its selector/media/pseudo behavior and an ordering tier) →
**resolvers** (per utility family: layout, spacing, color, border,
typography, effects, transform, …) → either **`css.rs`** (emits CSS text,
web) or **`resolve_style.rs`** (emits an RN style object, native). Web
gets cascade/specificity for free from CSS + the registry's per-modifier
`order` tiers; native reconstructs a small specificity model
(satisfied-modifier count) in `resolve_style.rs`.

**Rule order with several variants (`build_rule` in `css.rs`,
core-engine 1.0.0-beta.23).** A rule's `order` is its highest variant
tier plus its second-highest × 1e-5 plus its third-highest × 1e-8. That
tie-break is below the 0.001 gap between the closest registry tiers, so
it never moves a rule into another tier. Through beta.22 only the highest tier
counted: `dark:hover:` and `dark:active:` (likewise `md:…`,
`motion-safe:…`) both sorted at 30, and the stable sort kept whichever
the page used first, so `motion-safe:active:animate-none` beat
`motion-safe:hover:animate-spin` on one page and lost on another. The
user-facing order is documented in the docs' Variants page
(`#which-class-wins`); keep that list in step with `registry.rs`.

**Older browsers (`fallbacks` in `css.rs`, core-engine 1.0.0-beta.20,
2026-11-19).** Kbach writes CSS with no autoprefixer after it, so the
CSS writer adds, just before a declaration, what older browsers need: a
`-webkit-` twin for `backdrop-filter`, `background-clip`, `mask-*`
(`mask-composite` in WebKit's own words: `intersect` → `source-in`),
`user-select`, `hyphens`, `box-decoration-break` and `appearance`;
`overflow: hidden` before `overflow: clip`; `vh`/`vw`/`vmin`… before
`dvh`/`svh`/`lvh`/`dvw`/…; and the plain color before
`color-mix(in srgb, <color> N%, transparent)` (the opacity of a non-hex
color). Never for custom properties (`--kb-*`). Every declaration of
every rule goes through it, so a new utility gets its fallbacks for free;
a property that needs a new prefix goes in that one list. The CSS
minifier of a Next.js app (Lightning CSS) drops a fallback that none of
the project's `browserslist` targets need: with Next's default targets,
the `overflow: clip` and `dvh` stand-ins go, the `-webkit-` twins stay.
No stand-in exists (they do nothing in a browser without them, which is
fine): `text-wrap: balance/pretty`, `field-sizing`, `@starting-style`,
`scrollbar-*`, `:has()` and `@container` variants. The docs' FAQ
("Which browsers does it work in?") says the same for readers.
No deprecated properties either: `sr-only` hides with
`clip-path: inset(50%)` and `not-sr-only` undoes it with `clip-path: none`
(through core-engine 1.0.0-beta.20 they wrote `clip: rect(0, 0, 0, 0)` /
`clip: auto`, which Firefox's compatibility panel flags as deprecated).

### 8.1 Tailwind v4 parity: what matches, and the known differences

**Naming and licensing.** "Tailwind CSS" is a trademark of Tailwind Labs;
Kbach is independent and not endorsed by them. Public text says
"Tailwind CSS-compatible class names", never "Tailwind parity" or anything
implying affiliation, and every README carries the non-affiliation line.
Default theme values derived from Tailwind (MIT) require its notice, and so
do the Rust libraries compiled into the `.wasm` and `.so` files (their part
of the file is written by `packages/core-engine/scripts/generate-rust-notices.mjs`:
run it after changing a Rust dependency).
`THIRD_PARTY_NOTICES.md` at the repo root is the single source, copied into
each package that ships the engine (`core-engine`, `react`,
`react-native`, `browser`, `vscode-extension`) by
`packages/core-engine/scripts/generate-notices.mjs` and listed in each
`files`. `npm run verify:generated` fails if a copy drifts. Edit only the
root file.

**Measured, not assumed.** Coverage is checked by running Tailwind's own
complete class list (`__unstable__loadDesignSystem(...).getClassList()`
from the `tailwindcss` package) through `generate_css`, with Tailwind's
palette rewritten to Kbach's (`red-500` → `blue-6`) so the check measures
utilities, not color names. As of 2026-11-07, against Tailwind 4.3.5:
**all 8,751 distinct utilities resolve (100%)**, up from 59.9%.
"Resolves" is necessary, not sufficient: each family was also checked
against Tailwind's own output, value by value. Re-run the comparison when
moving to a new Tailwind release; new families show up as gaps.

**The class list is not the whole surface.** `getClassList()` leaves out
variants (`getVariants()`), anything with a modifier or an arbitrary
value, and some utilities outright (`@container-size` isn't in it). The
2026-11-14 pass therefore ran three more checks against the same 4.3.5,
all through `candidatesToCss()`: every variant Tailwind accepts, a
hand-written list of 760 syntax forms, and a per-property comparison of
the two outputs' literal values. After core-engine 1.0.0-beta.19 every
class, every accepted variant and every probed form produces a rule, and
the value comparison shows only notation (`-2` vs `calc(2 * -1)`) and the
deliberate differences listed below. That pass found two kinds of gap the
"100%" above had hidden.

Forms that produced nothing: `@container-size` and `@container-[…]`
(each with `/name`); the opacity forms `/[0.37]`, `/[37%]`, `/(--o)` and
a decimal `/2.5` (one parser, parser.rs `parse_alpha`, used for named and
arbitrary colors alike); gradient interpolation (`bg-linear-to-r/oklch`,
`/longer`, `/[in_hsl_longer_hue]`, declared twice so a browser without it
keeps the plain gradient) and `bg-gradient-to-r`; an opacity on a shadow
size (`shadow-xl/20`, also inset-, drop- and text-shadow: the default
color's alpha); `grid-cols-13` and up, `aspect-3/2`, `decoration-3`,
`underline-offset-3`; `max-w-screen-md`; bare `filter` /
`backdrop-filter`; and a bracket or variable value on `transition-`,
`scale-`, `transform-`, `list-`, `contain-`, `bg-linear-`/`bg-radial-`,
and the mask stops, angles and radial size. `--spacing(4)` and
`--alpha(color / 50%)` inside an arbitrary value are expanded by the
parser (`expand_theme_functions`); they used to be emitted verbatim.

Forms that produced the wrong CSS: `grayscale-50` / `invert-20` /
`sepia-50` and their `backdrop-` twins were always 100%; the leading `-`
was dropped on `-col-start-2` (and `-col-end`, `-row-*`),
`-outline-offset-2`, `-underline-offset-2`, `-tracking-wide`,
`-bg-linear-45`, `-bg-conic-180` and `-scale-x-100`;
`bg-[#ff0000]/[0.37]` wrote `#ff0000]/[0.37`, and `text-[14px]/[20px]`
likewise (it is now the size with its line-height, on native too); an
arbitrary shadow color (`shadow-[#333]`, `shadow-(color:--c)`, and the
inset-/drop-/text- forms) was written as the whole shadow; `content-none`
/ `content-[…]` set only `--kb-content`, never `content`; and a whole
gradient in brackets (`bg-linear-[25deg,red_5%,yellow_60%]`) was invalid
without a `from-*`, since the color stops were appended unconditionally
(they now arrive through `--kb-gradient-tail`, which `from-*`/`via-*`
set).

**How the newer families are built** (same designs as Tailwind's, with
`var()` fallbacks standing in for Tailwind's `@property` defaults, since
this engine emits no `@property` rules):
- **One composed `box-shadow`** (effects.rs `BOX_SHADOW_COMPOSE`): five
  layers, `inset-shadow`, `inset-ring`, `ring-offset`, `ring`, `shadow`.
  Each utility sets only its layer variable, and the drawing ones emit the
  identical composition, so `shadow-lg ring-2 inset-shadow-sm` shows all
  three in any order. (Before, `shadow-*` and `ring-*` each set
  `box-shadow` and erased each other.) `ring-offset-*`, `ring-inset` and
  the ring/shadow color utilities set only their variable.
- **Gradient masks** (mask.rs `resolve_gradient`): `mask-image` is always
  linear ∩ radial ∩ conic layers; the edge masks (`mask-t-from-50%`,
  `mask-x-to-20`) feed the linear layer, one gradient per side.
- **Recolorable shadows:** every `drop-shadow-*` and `text-shadow-*` size
  reads `--kb-drop-shadow-color`/`--kb-text-shadow-color`, which the color
  utilities set. A color class on its own draws nothing (Tailwind v4).
- **Composed `contain`:** `contain-size`/`-layout`/`-paint`/`-style` each
  set a slot, so any combination works.
- **`placeholder-<color>`** is parsed as `placeholder:text-<color>`
  (parser.rs), keeping the class as written for the selector.
  `divide-<color>` is an alias of `divide-color-<color>`.

**Values follow Tailwind v4.3**, including the scales v4 renamed or changed
from v3 (as of core-engine 1.0.0-beta.16; earlier releases used the v3
values). Checked value by value against Tailwind's own output:
- `rounded-sm` 0.25rem (v3's 0.125rem is `rounded-xs`); `rounded-4xl` 2rem.
- `shadow-sm` is v4's two-layer shadow (v3's `shadow-sm` is `shadow-xs`);
  `shadow-2xs` exists. Native's `shadowRadius`/`shadowOpacity` table
  follows the same scale.
- `blur-sm`/`backdrop-blur-sm` 8px (v3's 4px is `-xs`).
- `drop-shadow-xs` … `drop-shadow-2xl` and `text-shadow-2xs` …
  `text-shadow-lg` use v4's values. (Bare `text-shadow` isn't a Tailwind
  class; Kbach keeps it as an extra.)
- Bare `ring` is 1px with a `currentColor` default (v3: 3px, translucent
  blue). v3's look is `ring-3 ring-blue-6/50`. Ring, ring-offset, outline
  and outline-offset widths take any whole number (`ring-3`,
  `outline-offset-6`), not just v3's 0/1/2/4/8.
- `outline` is 1px; `outline-N` alone draws a solid outline; `outline-none`
  is `outline-style: none`; `outline-hidden` is invisible but survives
  forced-colors mode. Styles go through `--kb-outline-style`, so
  `outline-2 outline-dashed` works in either order.
- `text-xs` … `text-9xl` carry v4's default line-height, as
  `line-height: var(--kb-leading, <ratio>)`. Every `leading-*` sets
  `--kb-leading`, so it wins in either order. Web only: native keeps
  font-size alone, since RN line heights are absolute numbers.
- Bare `transition` uses v4's explicit property list (visual properties,
  not layout). `transition-all` is `all`.

**Arbitrary values pick their property by type** (core-engine
1.0.0-beta.18). parser.rs strips a Tailwind type hint into
`ParsedClass::type_hint` (`text-[length:var(--x)]` -> value `var(--x)`,
hint `length`), and color.rs `is_length`/`is_image` decide: a hint wins,
else the value's shape (a number+unit or a calc()/clamp()/min()/max()
over lengths is a length; url()/image-set()/*-gradient() an image). So
`bg-[linear-gradient(…)]` is background-image, `text-[clamp(…)]`
font-size, `stroke-[2.5]` stroke-width, `ring-[3px]` the ring width.
Before, each went to the color property, and hints stayed in the value.
Negative arbitrary angles (`-rotate-[30deg]`) now flip.

**Tailwind v4 syntax** (same release): `p-4!` (important at the end),
`p-(--gap)` / `text-(length:--size)` (the CSS-variable shorthand; the
modifier splitter now also respects parentheses), and opacity on an
arbitrary color, `bg-[#c7a25d]/40` (parser.rs `color_with_opacity`:
rgba() for hex, color-mix() otherwise; a non-color value with an
opacity, `w-[10px]/50`, resolves to nothing). Number utilities accept
only numbers: `z-banana`/`order-banana`/`grow-x`/`duration-x` used to
pass through as invalid CSS, and `order-first`/`-last`/`-none` wrote
`order: first`; they are now ±9999/0.
`transition-[width]` / `transition-[opacity,transform]` (a bracketed
property list; "transition-" isn't a value prefix, so effects.rs reads the
utility name and allows only property-name characters) produced nothing
before 1.0.0-beta.19.
Also new in 1.0.0-beta.19 (gaps found writing the docs site; each used to
produce nothing, or the wrong property):
- `text-sm/6` (size plus line-height: a number on the leading scale, a
  named leading such as `tight`, `[20px]` or `(--lh)`). It sets
  line-height directly, not `--kb-leading`. Native multiplies a named or
  unitless leading by the size (`text-sm/tight` is 14 × 1.25 = 17.5) and
  drops the class when the leading is a CSS variable.
- `font-[550]` was `font-family: 550`. An arbitrary `font-` value is now a
  weight when it's a number, has a `number:`/`integer:` hint, or is a bare
  variable (`font-(--w)`, as in Tailwind CSS v4: **this changed**, it used
  to be a family); otherwise it's a family (`font-[Inter]`,
  `font-(family-name:--f)`, `generic-name:` is now a known hint). Native
  takes only 100-900 in hundreds.
- `object-[25%_75%]` / `object-(--p)` (web only), `duration-initial`
  (`--kb-duration: initial`, like `ease-initial`), and `align-[4px]` /
  `align-(--x)`: "align-" is now a value prefix, with the eight keywords
  checked in one arm.
The JS port (react-native `jsEngine/`) has the same changes;
parity.test.ts covers them.

**"Did you mean" suggestions** come from one place, suggest.rs
`suggest_class`, exported over WASM: a Tailwind shade maps to Kbach's
(50->1, 100->2, …, 900->10, 950->11, exact because the palettes line
up), else a one-edit typo fix checked against the real resolver. Used
by @kbach/react's unknown-class warning, kbach-vscode's quick fix and
React Native's dev warning. The JS port (iOS/Expo Go) mirrors the
parser and resolver changes above; parity.test.ts covers them.

**Remaining differences** (not value changes, just naming/shape):
- **`h-screen` / `w-screen`** (and the `block-`/`inline-` forms) are
  `100dvh` / `100dvw`, not Tailwind's `100vh` / `100vw`: deliberate, see
  layout.rs `resolve_screen_size`.
- **`disabled:` forces `!important`**: deliberate, see registry.rs.
- **`font-sans`** is `ui-sans-serif, system-ui, sans-serif, …`. Tailwind
  4.3.5's default stack starts `-apple-system, BlinkMacSystemFont, 'Segoe
  UI', Roboto, …`. Found on 2026-11-14 and left as is.
- **`theme(…)`**, Tailwind v3's function, isn't expanded in an arbitrary
  value (`--spacing()` and `--alpha()` are): the parser has no theme.
- **`ltr:` / `rtl:`** are `:dir(…)` only, without Tailwind's `[dir=…]`
  attribute fallback.
- **`not-hover:`** has no second rule for devices that can't hover.
- **Border colors between children** are `divide-color-*`, not
  `divide-*` (`divide-x`/`divide-y` are the width utilities), and
  `divide-x` uses physical left/right sides, not v4's logical inline ones.
- **Gradient stop positions** accept both Tailwind's `from-10%` and
  Kbach's original `from-10`.
- **`rotate-none`/`scale-none`** set the identity transform rather than
  the standalone CSS `rotate`/`scale` property, since Kbach composes every
  transform into one `transform` value. Same visual result.

**Never on native:** rings (a `var()`-built `box-shadow`), and generally
any CSS custom property or `var()`-containing value, which
`resolve_style.rs` (and the JS port's `resolveStyle.ts`) drop before
building the RN style. They exist only to make web cascades
order-independent; native used to receive them as bogus keys such as
`KbRingWidth`.

**Transitions get Tailwind's defaults:** every `transition-*` emits
`transition-duration: var(--kb-duration, 150ms)` and
`transition-timing-function: var(--kb-ease, cubic-bezier(0.4, 0, 0.2, 1))`,
and `duration-*`/`ease-*` set those two variables. The result is the same
whichever class lands later in the stylesheet (Tailwind's
`--tw-duration` technique).

**Web-only by design** (React Native has no equivalent, so these are
resolved in web-only dispatch paths and never reach native): table and
`list-item` displays, every logical utility (`ps`/`pe`/`ms`/`me`,
`pbs`/`pbe`/`mbs`/`mbe`, `inset-s`/`-e`/`-bs`/`-be`, `scroll-ms`/…,
`border-bs`/`-be`, `block-*`/`inline-*` viewport sizes), viewport units
(`h-dvh`, `w-svw`, `size-lvh`, …), `h-lh`, `max-w-none`/`max-h-none`,
`max-w-prose`, `max-w-screen-<bp>`, `*-safe`/last-baseline alignment, `flex-1/2`, masks,
`inset-shadow-*`/`inset-ring-*`, `contain-*`, `wrap-*`, and the `inherit`
color keyword. The native merge also drops `object-position` and
`container-type` (not RN styles; they used to leak through from
`object-*`/`@container`).

**Three engines must agree** on everything native: the Rust web resolver,
the Rust native resolver, and the Expo Go / iOS JS port
(`packages/react-native/src/jsEngine/`).
`packages/react-native/src/jsEngine/parity.test.ts` runs the same class
strings through the JS port and through Rust's `resolve_style_json` (from
`dist-node/`) and requires identical style objects. Add a case there for
any native-reaching resolver change.

---

### 8.2 Variant groups (Kbach-only syntax, core-engine 1.1.1-beta.0)

`hover:(bg-blue-7 shadow-lg)` is `hover:bg-blue-7 hover:shadow-lg`: one
variant (or a chain, `md:hover:(…)`) written once for several classes. Groups
nest (`dark:(bg-gray-10 hover:(bg-gray-9))` → `dark:bg-gray-10
dark:hover:bg-gray-9`), and `!` after one makes each class important. The user
asked for it on 2026-11-28 ("avoid use the same pseudocode in one div") and
chose it knowingly over a JS helper: it is NOT Tailwind syntax (Tailwind turned
it down), an addition beside the Tailwind CSS-compatible names, which still work
as before. Rules (`core-engine/src/groups.rs`): a group is a `(` right after a
variant's `:` (with a variant before it, so a bare `:(` is none), outside any
`[…]`, closed by its matching `)`; `p-(--x)`, `bg-[url(a.png)]`,
`[&:hover]:` are never groups; an unbalanced one stays as written (it then
shows as an unknown class).

**One expander, reached everywhere.** `groups::expand_variant_groups` runs first
in `generate_css`, `generate_css_attr` and `resolve_style_json` (so the
className handed back, and every selector, is the flat one), and is exported
as `expand_groups` (wasm). The Expo Go / iOS JS engine has a port
(`react-native/src/jsEngine/groups.ts`). `core-engine/tests/variant-groups.json`
is the one set of cases: groups.rs's test, the port's test and
`@kbach/react/tools`'s `classesWithOffsets` test all read it, so the three
can't drift. A browser splits a class attribute on spaces, so a group must
become flat classes before it reaches the page:
- `@kbach/react` (Vite): the plugin's `transform` hook rewrites groups in
  your files' string literals (`vite-plugin/groups.ts`,
  `rewriteVariantGroups`: strings only, never code or comments, only when
  every resulting token looks like a class, line breaks kept). Next.js:
  `@kbach/react/loader` (a webpack loader Turbopack runs too), added by
  `withKbach()` from `@kbach/react/next` (Turbopack `rules` with
  `{ not: 'foreign' }`, plus a webpack rule). The scanner (`scan.ts`
  `pushTokens`) expands before splitting, so kbach.css and the
  unknown-class warnings see each class. `kb()` returns the flat className.
  A string built at runtime (`'hover:(' + x + ')'`) isn't rewritten: write
  groups out in full, like any class.
- `@kbach/react-native`: the jsx-runtime hands className to the engine,
  which expands (Rust on Android, the JS port on Expo Go / iOS, WASM on
  Expo Web). No build step needed.
- `@kbach/browser`: a `class` attribute with `:(` is rewritten to the flat
  classes (`runtime.ts` `classTokens`, through `expandGroups` in
  `react/src/wasmLoader.ts`), then styled; the observer sees the rewrite and
  finds nothing more to do.
- `kbach-vscode` and the docs playground: `classesWithOffsets` (tools) gives
  each class with its group's variants applied and its own text's offsets,
  so warnings underline the class where it's written; quick fixes and the
  color picker write the class without the group's variants
  (`writtenForm`).

Verified through real builds: `react/src/vite-plugin/groups.build.test.ts`
(a Vite build), `apps/next-sandbox` (`withKbach`, a grouped
`dark:(…)` in app/page.tsx; `next build` and `next build --webpack` both
ship the flat classes and their CSS), browser's `verify-bundle.mjs`.

### 8.3 `compose`: named class bundles (Kbach-only, core-engine 1.1.1-beta.1)

```js
// kbach.config.js
compose: {
  btn: 'px-4 py-2 rounded-lg font-semibold',
  'btn-primary': ['btn bg-blue-6 text-white', 'hover:(bg-blue-7 shadow-lg)'],
}
// <button className="btn-primary md:px-8">
```

A value is a class string, or an array of them (joined), and can use
variant groups and other compose names. A name is used like any class:
`btn-primary`, `md:btn`, `hover:(btn)`, `btn!` (every class important). It
is the replacement for Tailwind's `@apply`, which Kbach doesn't have. The
config key is top level, next to `darkMode`, or under `extend` (both are
read and merged, the top-level entry winning a name both have). Through
1.1.1-beta.1 only the top level was read (both since react 1.1.1-beta.2,
react-native 1.1.1-beta.3, browser 1.1.1-beta.2): `extend.compose`, where everything
else in the file goes and so where people put it, was silently ignored. Each
`resolveKbachConfig` (react
`config.ts`, react-native `config.ts`, kbach-vscode `kbachConfigResolve.ts`)
puts it on the theme as `compose` (name → class string), which is what the
engine reads (`ThemeConfig.compose`, theme.rs).

**Unlike a variant group, a compose name is never rewritten.** It's an
ordinary word (`btn` may be an id or a translation key elsewhere in the
source), so the build-time transform and the CDN leave it alone and it stays
on the element:
- Web (`generate_css` / `generate_css_attr`, `lib.rs` `rules_for_class`):
  the name gets every rule of the classes it stands for, each built for the
  NAME's text: the class is parsed and resolved as itself
  (`md:hover:bg-blue-7`), then its `parsed.original` (the only field the
  selector is built from) is set to the token written (`md:btn`), giving
  `@media (min-width: 768px) { .md\:btn:hover { … } }`. No rule is written
  under a composed class's own name. Each compose rule's `order` is lowered
  by `compose::ORDER_OFFSET` (1e-12, below css.rs's smallest tie-break
  step), so `<b class="btn px-8">` gets px-8 over btn's padding whichever is
  written first, while a `md:btn` rule still beats a plain `px-8`.
- Native (`resolve_style.rs`, and `jsEngine/compose.ts` on Expo Go):
  `expand_compose_classes` puts every compose token's classes FIRST, then the
  element's own, so those win a tie, matching the web. The react-native
  jsx-runtime expands compose names too (`jsxRuntimeCore.ts` `flatClasses`)
  before its reactivity checks, or a `dark:`/`md:`/`hover:` inside a name
  would be invisible to them.

A value may name other compose entries, up to 8 deep; a name that refers
back to itself is left as written (and resolves to nothing). A compose name
wins over a utility of the same name. Cases shared by Rust and the Expo Go
port: `core-engine/tests/compose.json`. Real Vite build:
`react/src/vite-plugin/compose.build.test.ts`. kbach-vscode completes the
names (with what they stand for), hovers one with its full rules, and
suggests one for a typo (`btn-primry`).

## 9. Cross-package differences at a glance

| | `@kbach/react` | `@kbach/react-native` |
| :-- | :-- | :-- |
| When classes resolve | Build time (plugin scan) | Render time (per element) |
| Output | CSS file | RN style object |
| Full modifier set | Yes | Web target only; native has a documented subset |
| `dark:` | Plain CSS | Live parameter (native) / CSS (web) |
| Dynamic classes | `kb()` + `initKbach()` | Always dynamic; no init step |
| `calc()` with non-constant units | Real CSS | Constant reduced; `%` w/h measured; `vw`/`vh` dropped |
| Config discovery | Vite/PostCSS plugin | Babel plugin auto-apply |

---

## 10. Common failure modes

Shared across both packages, since `kbach.config.js` is read by both:

- **`kbach.config.js` "does nothing" / build error** — an unquoted
  hyphenated key. Quote it. (Web: `loadConfigFile` re-throws the syntax
  error, failing the build loudly. Native: surfaces as a Metro bundling
  error.)
- **Borders 4× too thick: `border-2` renders 8px, `border-t-4` 16px,
  `divide-x-2` 8px** — numbered border/divide widths went through the
  spacing scale (n × 4px) instead of meaning N px, on web, native AND
  Expo Go, in every release from `@kbach/core-engine` 1.0.0-beta.2 through
  1.0.0-beta.15. Fixed in core-engine 1.0.0-beta.16 (`border_width_px` in
  `resolvers/border.rs`, mirrored as `borderWidthPx` in the JS port);
  upgrade `@kbach/react`/`@kbach/react-native`/`@kbach/browser` to the
  releases built on it.
- **`transition-colors` (or any `transition-*`) animates nothing** —
  same releases as above: no default duration was emitted, so the
  transition ran in 0s unless a `duration-*` class was added. Fixed in the
  same release (Tailwind's 150ms default).
- **After upgrading to core-engine 1.0.0-beta.16, some elements look
  different** — that release moved every v3 value to Tailwind v4.3 (§8.1).
  Expected changes: `rounded-sm` larger, `shadow-sm` stronger, `blur-sm` /
  `backdrop-blur-sm` stronger, `drop-shadow-*` and `text-shadow-*` softer,
  bare `ring` thinner and in the text color, `outline-N` now visible
  without a style class, text sizes with tighter default line-heights, and
  bare `transition` no longer animating width/height. To keep a v3 look,
  use the renamed class (`rounded-xs`, `shadow-xs`, `blur-xs`,
  `ring-3 ring-blue-6/50`, `transition-all`). Also in that release:
  `shadow-*` and `ring-*` on the same element now both show (they used to
  erase each other); `ring-offset-N` alone no longer draws a ring; and
  `text-shadow-<color>` / `drop-shadow-<color>` alone draw nothing (pair
  them with a size, e.g. `text-shadow-md text-shadow-blue-6`).

- **Hover styles don't show on a phone after upgrading to core-engine
  1.0.0-beta.19** — expected: `hover:` and `group-hover:`/`peer-hover:`
  are now inside `@media (hover: hover)`, Tailwind CSS v4's behavior
  (§6.2). For a style that should show on touch too, use `active:` or
  `focus:`, or `[&:hover]:` for a bare `:hover`.
- **`*:hover:…` / `*:data-[x]:…` changed which element it styles** — same
  release: a variant written after `*:`/`**:` is now a condition on the
  children. Put it before the `*:` for the old meaning.
- **`grayscale-50`, `invert-20`, `sepia-50` look fully applied, or
  `-col-start-2` / `-outline-offset-2` / `-tracking-wide` /
  `-scale-x-100` ignore their minus** — every release through
  core-engine 1.0.0-beta.18. Fixed in 1.0.0-beta.19.

Package-specific failure modes (stale-version symptoms, monorepo
duplicate-instance issues, prebuilt-binary staleness, …) live in each
package's own `AGENTS.md` — see
[`packages/react/AGENTS.md`](packages/react/AGENTS.md) §7 and
[`packages/react-native/AGENTS.md`](packages/react-native/AGENTS.md) §13.
