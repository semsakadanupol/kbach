# Kbach: reference for contributors and AI assistants

What every package shares: the config file, the colors, the class rules and how
the engine is built. Each package's own details are in its own file.

| File | Covers |
| :-- | :-- |
| [packages/react](packages/react/AGENTS.md) | `kbach-react`: web, Vite, Next.js |
| [packages/react-native](packages/react-native/AGENTS.md) | `kbach-react-native` |
| [packages/browser](packages/browser/AGENTS.md) | `kbach-browser`: the CDN script |
| [packages/icons](packages/icons/AGENTS.md) | `kbach-icons`: one icon set for React, React Native and HTML, in three looks, with animations, plus brand logos |
| [packages/cli](packages/cli/AGENTS.md) | `kbach-cli`: `init`, `doctor`, `ai` |
| [packages/vscode-extension](packages/vscode-extension/AGENTS.md) | `kbach-vscode` |
| [kbach-docs](https://github.com/semsakadanupol/kbach-docs) | The docs site. Its own repository, checked out at `apps/kbach-docs`; it installs Kbach from this repository's packages (`npm run kbach:update` there) |

**On this page:** [Read this first](#read-this-first) ·
[How Kbach works](#how-kbach-works) · [kbach.config.js](#kbachconfigjs) ·
[Colors](#colors) · [Variants](#variants) · [Variant groups](#variant-groups) ·
[Compose](#compose) · [Kbach's own classes](#kbachs-own-classes) ·
[Differences from Tailwind](#differences-from-tailwind-css) ·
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

Not sure about a class? Check the package's file, or run `npx kbach-cli doctor`.

## How Kbach works

| Package | Runs on | Classes become styles |
| :-- | :-- | :-- |
| `kbach-react` | Web | **At build time:** it scans your source and writes one CSS file |
| `kbach-react-native` | Expo: Expo Go and Expo builds (Android, iOS), Expo Web | **At render time:** a style object per element |
| `kbach-browser` | Any HTML page | **In the browser:** as the page loads, then on every change |
| `kbach-core-engine` | Inside the others | Rust, compiled to WASM. On a phone, `kbach-react-native` runs a JavaScript copy of its style code |
| `kbach-cli`, `kbach-vscode` | Your computer | Tools only; never part of an app |

How web and native differ:

| | `kbach-react` | `kbach-react-native` |
| :-- | :-- | :-- |
| Variants | All | On a phone: some. Expo Web: all |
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

Both forms work in `kbach-react-native` too, so one config serves the web and a phone.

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
| `stuck:`, `snapped:`, `scrollable:` | Style things **inside** the element marked `@container-scroll-state` (that one is the `sticky` or snapping element, or the scroller). One side: `stuck-top:`, `snapped-x:`, `scrollable-bottom:` |
| `[@media(min-width:900px)]:` | Any at-rule in brackets |
| `marker:`, `selection:` | Reach the element's children too |
| `disabled:` | Always `!important`, on purpose |

- **An unknown variant gives no rule at all**, so `hovr:bg-blue-6` never paints.
- **Breakpoints come from the theme.** With `theme.screens: { tablet: 768 }`
  there is no `md:` any more.
- **When two classes fight on the web**, the later variant tier wins, then the narrower
  class (`pl-8` over `p-4`). The tiers' order is in `registry.rs` and on the docs' Variants page (`#which-class-wins`); keep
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
| Next.js | `withKbach()` from `kbach-react/next` adds a loader |
| CDN script | Rewrites the page's `class` attribute |
| React Native | The engine, while resolving; no build step |
| Editor tools | `classesWithOffsets` in `kbach-react/tools` |

All use one expander, `groups.rs`. The phone copy (`jsEngine/groups.ts`) and the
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

In code: `compose.rs`, and `jsEngine/compose.ts` for phones, both tested against
`core-engine/tests/compose.json`. Rules from a name sort just below normal ones
(`ORDER_OFFSET`).

## Kbach's own classes

Tailwind CSS itself has none of these. All are **web only**.

| Classes | What they do |
| :-- | :-- |
| `animate-fade-in-up`, `animate-shake`, `animate-shimmer` … | About 50 ready-made animations: entrances (`-in`), exits (`-out`), attention and loops. Up, down, left and right are the way the element **moves** |
| `animate-duration-300`, `animate-delay-200`, `animate-ease-spring`, `animate-repeat-3`, `animate-once`, `animate-reverse`, `animate-paused`, `animate-distance-8`, `animate-scale-50` … | Options for the element's animation, in any order and under any variant |
| `stagger-100`, `stagger-reverse-100` | On the parent: each child's animation starts 100ms after the one before. 12 children, then the rest together |
| `animate-on-view`, `animate-on-scroll`, `animate-range-entry` | Play the animation by scrolling; `on-view` is done once the whole element shows, so the last one on a page can't stay half faded. Without browser support it plays once, as usual |
| `pt-safe`, `bottom-safe-or-4`, `p-safe-offset-2`, `h-screen-safe` | A phone's notch and home bar. The page needs `viewport-fit=cover` in its viewport `<meta>` |
| `p-fluid-8`, `gap-fluid-4/12`, `text-fluid-4xl` | Grow with the screen, from 320px to 1280px wide. `-fluid-8` starts at half. `-fluid-cq-…` follows the container instead (256px to 768px) |
| `grid-cols-fit-64`, `grid-cols-fill-64`, `grid-cols-fit-64/4` | As many columns as fit, each at least 64 wide; `/4` is the most |
| `anchor/menu` on a button, `anchored/menu anchor-bottom` on its popup | Holds the popup beside the button with no JavaScript, and flips it at the screen's edge |
| `corner-squircle`, `corner-t-bevel` | The shape of `rounded-*` corners |
| `clip-star`, `clip-hexagon`, `clip-slant-b` … | Cut the element to a shape |
| `text-stroke-2`, `text-stroke-red-6`, `text-gradient` | Outlined text; a gradient through the letters. `text-transparent` needs a stroke color, or the outline is transparent too |
| `prose`, `prose-sm` … `prose-2xl`, `not-prose` | On the box around text without classes (Markdown, a CMS): gives back what the reset takes, and styles the rest of an article. A class on an element inside wins; `not-prose` keeps a box out. Like the class of Tailwind's typography plugin, but colors come from the text, so there's no `prose-invert` and no `prose-<color>` |
| `ease-spring`, `ease-out-back`, `ease-bounce` … | More curves, also as `animate-ease-*` |

Names in the config win: an `animation.shake` of your own replaces `animate-shake`.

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
filters, gradients, transitions, [Kbach's own classes](#kbachs-own-classes), viewport units (`h-dvh`), logical sides (`ps-4`)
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

`kbach-react-native` ships no native code, so it runs in Expo Go. On a phone it uses
`src/jsEngine/`, a JavaScript copy of `resolve_style.rs`; its parity test compares the two
through `dist-node/`. A change to how a class looks on a phone goes in both.

### After any Rust change

1. `npm run build` in `packages/core-engine`.
2. `npm run generate:wasm-base64` and `npm run generate:web-glue` in
   `packages/react-native` (Expo Web's copy).
3. New class names or variants: `npm run generate:vocabulary` in `packages/react`
   (the editor's word list).
4. Rebuild `packages/browser` (it copies the `.wasm`).
5. `npm run verify:generated` at the root. It fails if any copy is old.
6. Changed `resolve_style.rs`? Make the same change in `packages/react-native/src/jsEngine/`
   and run its tests: the parity test fails until both agree.

### Traps

- **Run every cargo build through `rustEnv()`** (`scripts/rust-env.mjs`). It keeps
  your computer's folder names out of the published files.
- **`core-engine#build` has `"cache": false` in `turbo.json`.** Keep it: turbo would
  restore only `dist/`, not `dist-node/`, and doesn't see the root `Cargo.lock`.
- **Changed a Rust dependency?** Run `generate-rust-notices.mjs`, then
  `generate-notices.mjs packages/vscode-extension/THIRD_PARTY_NOTICES.md`, and build the
  packages. Edit only the root `THIRD_PARTY_NOTICES.md`; the copies are generated. The npm
  packages get theirs as `dist/THIRD_PARTY_LICENSES.txt`, from their builds: **don't put the
  `.md` at the top of an npm package**, Socket scored their license 80 with it.
  Build the engine first: the script searches the `.wasm` for `unicode-ident`'s data, and lists
  its Unicode license only if it finds some.
- **Keep each package's `README.md` at 100 lines or more.** Socket's Quality score counts
  them up to 100.

### Each README opens with what's new

Before **every** publish, betas too, rewrite the first section of each package's `README.md`:

```md
## What's new in 0.0.1-beta.2

- **New:** …
- **Changed:** …
- **Fixed:** …
- **Docs:** …
```

- It goes under the title and the line that says what the package is.
- Only what changed since the last **published** version, for someone who uses the package. Replace
  the old lines; don't collect them. A stable release sums up its betas.
- Leave out a kind with nothing in it. A package with no change isn't published, so its README
  stays as it is.
- `npm run verify:generated` fails when the heading isn't the version in `package.json`.

### Test what people install

| Command | Tests |
| :-- | :-- |
| `npm run test:live -- --local` | This workspace's packages, packed. Run it **before** publishing |
| `npm run test:live` | What npm serves, tag `beta`. Run it **after** |
| `npm run test:live -- --tag latest` | Another tag or version |

It builds real projects in a temp folder: the CDN script, Vite, Next.js (Turbopack
and webpack), React Native on both engines, and Expo Web. It needs the network, so
it isn't part of `npm test`. `--keep` leaves the project for you to look at.

### Install commands say `@beta`

While a package is a beta, `npm install` and `npx` without a tag give npm's `latest`, which isn't
the beta. `node scripts/sync-install-tag.mjs` writes `@beta` into every install command and
script link in the READMEs, the `AGENTS.md` files and the AI rules, or takes it out once the
version is stable. Run it after changing a version's kind, then `node scripts/sync-ai-rules.mjs`;
`npm run verify:generated` fails if one is wrong.

### Publish a beta

GitHub publishes the betas ([publish.yml](.github/workflows/publish.yml)): **Actions → Publish
betas → Run workflow**, on the branch to publish. It builds and tests everything, then publishes
each package whose version isn't on npm yet. With **Publish to npm** off it's only a test.

- It needs no login, token or 2FA code: npm trusts that file in this repository (Trusted
  Publishing). Renaming the file breaks that.
- The button is there only while the file is on `main` too.
- Betas only: `scripts/pack-betas.mjs` stops at any other version. It never touches `latest`.
- Each package is set up once, by its owner, logged in to npm:
  `npx npm@latest trust github <package> --file publish.yml --repo semsakadanupol/kbach --allow-publish`.
  npm drops a setup that hasn't published within 2 days, so do it when a beta is ready.
- The Rust and wasm-pack versions are written in the workflow. Update them there when yours change.

### What security scanners look at

Socket and `npm audit` read what npm serves. Before publishing, `npm audit` at the root
should find 0.

- **No install scripts, no `eval`, no minified code** in any package, and no runtime
  dependencies except `kbach-core-engine` in `kbach-react`.
- **A peer dependency's range starts at a version without known holes,** since a scanner
  judges the oldest one it allows: Vite 6.4.6, 7.3.8 and 8.1.7, PostCSS 8.5.18. When a hole is found in one, raise it, and the versions on the docs' Installation page.
- **`react-native` and `react-native-svg` are in `peerDependenciesMeta` only,** never in
  `peerDependencies`: there, Socket lists all they install as Kbach's alerts. **Keep the
  `peerDependenciesMeta` entries:** they make pnpm give each app's own copy.
- **Some reports are what the package is for:** the CLI starts your package manager and writes files,
  the plugins read your project, and the web engine fetches its `.wasm`.

## Engine internals

```
class → parser → registry (variants) → resolvers (utilities) → css.rs            web: CSS
                                                             → resolve_style.rs  native: style object
```

**Two copies of the native styles must agree:** `resolve_style.rs` (the docs'
playground and class tables use it) and the JavaScript one that phones run
(`react-native/src/jsEngine/`). `parity.test.ts` there compares them. Add a case
for every change that reaches native.

- **Files** (`core-engine/src/`): `lib.rs` has the functions JavaScript calls, and only joins
  the parts above. In `css.rs`, `VariantEffects` collects what a class's variants do to its rule
  (selector, wrappers, order). In `resolve_style.rs`, `StyleBuilder` turns declarations into a
  style object. Tests through the public functions are in `tests/`, a module's own in its file.
- **The tables are laid out by hand,** one line an entry: don't run `cargo fmt`, which makes them
  thousands of lines.
- **Rule order** (`build_rule`): the highest variant tier, then the second and
  third as small tie-breaks, so `dark:active:` always beats `dark:hover:`. Then the
  narrower class (`narrowness.rs`: `p-4` < `px-4` < `pl-4`, `size-4` < `w-4`), so the order
  classes are written or first used in never matters. A new class that sets part of what
  another sets goes in that table, and in `react-native/src/jsEngine/narrowness.ts`.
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
  | `animate-<name>` and its options | `--kb-animate-*`. An option also sets the plain property, for animations from the config |


  Native drops every value that uses a CSS variable.
- **The variables of animations, outlines, shadows, rings, transforms and filters must not reach
  the children,** or a parent's delay would be theirs too, and `ring-1` in a `shadow-2xl`
  box would draw the box's shadow again, and a button in an `outline-none` popup would
  have no focus ring (`uninherited_variables`). `lib.rs` writes `@property … { inherits: false }` for each one, and
  whatever collects the rules keeps one copy of each `@property` and `@keyframes`.
- **Built-in keyframes move with `translate`, `scale` and `rotate`, never
  `transform`,** so the element keeps its own `transform` classes meanwhile. Only
  Tailwind's four (`spin`, `ping`, `pulse`, `bounce`) use it.
- **Only those four can be named** in brackets or in a config `animation` as they
  are. The others need their `kb-` name (`animate-[kb-shake_1s]`), since a plain
  `shake` may be the app's own.
- **`prose` writes a rule per kind of element** (`PROSE_RULES`, `resolvers/prose.rs`), with the
  element in `:where()`, so each weighs as much as one class, and `PROSE_ORDER` sorts them first.
  When the reset (`react/src/reset.ts`) starts to change another element, give it a rule here.
- **`anchored` is `fixed`, not `absolute`.** An absolute popup only has the room of its
  `relative` parent, so it lands on its own button and never flips at the screen's edge.
- **"Did you mean"** comes only from `suggest.rs`: the 50–950 shade as 1–12, or a
  one-letter typo checked against the real engine.

## Problems

| You see | Why, and what to do |
| :-- | :-- |
| The config does nothing, or the build fails | A key with a hyphen isn't quoted |
| Hover styles don't show on a phone | Right: touch screens don't hover. Add `active:` |
| `text-shadow-blue-6` alone does nothing | A color needs a size: `text-shadow-md text-shadow-blue-6` |
| `md:` stopped working | `theme.screens` replaced the built-in sizes. Use `extend.screens` |
| `pt-safe` adds nothing on a phone | The viewport `<meta>` has no `viewport-fit=cover` |
| `stuck:` does nothing on the sticky element | It works on what's **inside** it: see [Variants](#variants) |
| A Rust change doesn't show on a phone | Phones run `jsEngine/`, a JavaScript copy: see [After any Rust change](#after-any-rust-change) |

More in each package's file.
