# Kbach IntelliSense (VS Code)

Class autocomplete, hover previews, and inline typo diagnostics for
[Kbach](https://github.com/semsakadanupol/kbach) — validated against the
real Rust-powered engine, not a hand-maintained copy of its rules.

> Preview. Works with `@kbach/react` and `@kbach/react-native` projects,
> and plain HTML pages on `@kbach/browser` (0.1.6).

## What it does

- **Hover** a class (`p-4`, `bg-blue-6`, `dark:bg-blue-8`, ...) to see its
  resolved CSS value — a real color swatch for color classes.
- **Inline diagnostics** for an unknown class, right as you type, with a
  one-click "Replace with ..." fix when a real one-character-typo match
  exists — the same validation the dev-server's own "Unknown class ...
  Typo?" warning uses, just surfaced at edit time instead of at runtime.
  On a React Native project specifically, also flags a class that parses
  fine but applies **zero style there** (`group-*`, `peer-*`, `has-[…]`,
  container queries, grid, pseudo-elements).
- **Your own CSS counts**: a class one of your stylesheets defines
  (`.card` in `styles.css`, `.scss`/`.less` too, or a page's `<style>` and
  linked stylesheets) is never flagged as unknown. Hover says it's yours,
  and a typo of it suggests it (`crad` → `card`).
- **Autocomplete** inside `className="..."`, `kb="..."`, and
  `clsx()`/`cn()`/`kb()` call arguments — and in an HTML page, inside
  `class="..."` and a `<script>`'s `classList.add()`/`remove()`/
  `toggle()`/`replace()` — modifiers (`dark:`, `hover:`,
  `sm:`, ...), utilities (each with its resolved value shown), and full
  color-shade completion (with a swatch preview) right after typing a
  color prefix like `bg-`/`text-`/`border-`.
- **Color picker** — a native, draggable color wheel for an arbitrary
  value (`bg-[#ff0000]`). A named palette shade (`bg-blue-6`) shows its
  color on hover but is deliberately NOT picker-editable — rewriting a
  curated theme color into a raw literal hex one drag at a time isn't
  something a wheel should make one click away.
- **Variant groups** (`hover:(bg-blue-7 shadow-lg)`): each class in a
  group is checked and explained as the class it becomes
  (`hover:bg-blue-7`), and underlined where it's written. With the cursor on
  a class, the lightbulb offers **Group the "hover:" classes**
  (`hover:bg-blue-7 hover:shadow-lg` → `hover:(bg-blue-7 shadow-lg)`), and
  inside a group, **Ungroup**.
- **`compose` names** from your `kbach.config.js` (`btn`, `btn-primary`)
  are completed with what each stands for, hovered with their full CSS, and
  suggested for a typo (`btn-primry` → `btn-primary`).
- **Conflicting classes**: `p-4 … p-6`, `flex grid`, or `hover:bg-red-6`
  next to `hover:(bg-blue-6)` set the same CSS, so only one of them does
  anything. Each one is flagged, as is a class written twice, with a quick
  fix to remove it. Classes meant to combine (`text-lg leading-7`,
  `shadow-lg ring-2`) are left alone.
- **Reads your own `kbach.config.js`** — a project's custom colors (and
  everything else it extends/replaces) show up correctly everywhere
  above instead of being flagged as unknown, automatically re-applied
  the moment you save that file. An HTML page's config is read the way
  the page reads it: `window.kbachConfig = { … }` in an inline
  `<script>`, or in the `kbach.config.js` a `<script src>` loads.

```tsx
<div className="flex items-center bg-blue-500">  {/* ← flagged: Kbach's shades are 1-12, not Tailwind's 50-950 */}
```

## Install

Search for **Kbach IntelliSense** in the Extensions view and choose
**Install**, or run

```sh
code --install-extension kbach.kbach-vscode
```

It starts on its own in JavaScript and TypeScript files (`.js`, `.jsx`,
`.ts`, `.tsx`) and HTML files. There's nothing to configure: it finds your
project's `kbach.config.js` by itself.

In an `.html` file it only works on a page styled by Kbach: one that loads
`@kbach/browser`, sets `window.kbachConfig` or loads a `kbach.config.js`,
or sits in a project with a `kbach.config.*` or an `@kbach/*` package. A
page on other CSS (Bootstrap, your own stylesheet) is left alone.

## Known limits

- Hover and diagnostics call the real engine directly, so they're never
  wrong. Autocomplete's general utility list is scraped from the Rust
  engine's own test fixtures rather than a complete enumeration — it can
  miss a real utility, though that never affects whether hover/
  diagnostics gets it right.
- Color-shade completion covers the full palette regardless.
- Classes from CSS loaded from another site (a CDN `<link>` to Bootstrap)
  or from `node_modules` aren't read, so those are flagged as unknown.
  Neither is a CSS Module's (`Card.module.css`): its classes are used as
  `styles.card`, not as a string. A class written with a template
  language (`{{ }}`, `{% %}`) isn't checked.
- The typo-correction catches a real typo (`flexx`) but not a wrong-
  convention mistake (Tailwind's `bg-blue-500` instead of Kbach's
  `bg-blue-6`) — a different edit distance entirely.

See [this package's own AGENTS.md](https://github.com/semsakadanupol/kbach/blob/main/packages/vscode-extension/AGENTS.md)
for the full architecture, including a real gotcha worth reading before
touching `src/engine.ts`.

## License

MIT

Tailwind CSS is a trademark of Tailwind Labs Inc. Kbach is an independent
project and is not affiliated with, sponsored by, or endorsed by Tailwind Labs.
See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for the Tailwind CSS
license notice.
