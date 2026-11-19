# apps/docs — the Kbach documentation site

The official docs: a Vite + `@kbach/react` app (it uses Kbach to style
itself), with a small Markdown reader of its own. The only app under
`apps/` that is tracked in git; the others are local sandboxes.

## Where things are

- **Pages:** `content/<slug>.md`, and their Khmer text in
  `content/km/<slug>.md` (same file name). Sidebar order and sections:
  `NAV` in `src/docs.ts`. `content/playground.md` is the playground page,
  outside the sidebar.
- **Khmer:** the site is at `/km/…`; interface words are in `src/i18n.ts`
  (`KM`); rules, glossary and type settings are in [KHMER.md](KHMER.md).
- **Sections** (2026-11-17): Getting started (introduction, installation,
  quick-start, editor-setup), Core concepts (how-it-works, utility-classes,
  variants, colors, dark-mode, dynamic-classes), Platforms (web,
  react-native, plain-html), Utilities (15 pages), Customization, API
  reference, Help (common-mistakes, ai-assistants, coming-from-tailwind,
  troubleshooting, faq). Old URLs
  redirect: `/cdn` → `/plain-html`, `/tailwind-differences` →
  `/coming-from-tailwind` (`REDIRECTS` in `src/docs.ts`).
- **Utility tables:** `::classes …` lines in a page, generated live by the
  engine (`src/components/ClassTable.tsx`). Classes in ` ```preview `
  blocks are safelisted into `src/kbach.css` by `vite.config.ts`.
- **"Web only" marks** in those tables: each class also goes through
  `resolve_style_json` (the engine's React Native output, the same Rust
  code the Android build runs), and `src/reference/native.ts` decides
  whether any property it returns is one React Native really uses, with a
  value it accepts. The engine sometimes returns properties React Native
  ignores (`float`, `columns`, `order`, `display: grid`, `"16px"` strings,
  `fontFamily: ui-sans-serif`), so "the engine returned something" isn't
  enough. A table where every class is web only gets one note above it.
  Classes with a variant (`md:`, `hover:`) get no mark. The iOS / Expo Go
  JavaScript engine differs from Android on a few classes (`object-*`,
  `w-3xs`/`2xs`/`xs` and the same sizes on min-w/max-w/basis); those are
  listed by hand on the React Native page, `#ios-and-expo-go`.
- **Repository links:** `src/site.ts` (GitHub URL, "Edit this page",
  "Report an issue"). "Last updated" under each page is its file's last
  commit date, worked out at build time in `vite.config.ts`
  (`__PAGE_DATES__`); a file not committed yet shows its modified time.
- **Home page:** `src/components/Landing.tsx`: Hero (headline, buttons
  and the install box on the left; a code card on the right with React /
  React Native / HTML tabs showing the same classes), Why (three cards),
  Explore, Closing. No live class demo in the hero: trying classes is the
  playground's job. Its texts go through `tr()`, so a new one needs a
  Khmer entry in `src/i18n.ts`. The build plugin scans `className=`,
  `clsx()`-style calls and template literals, not plain strings: a class
  kept in a `const x = "..."` gets no CSS (write it as a template
  literal), and the code card's samples are plain strings on purpose so
  they aren't scanned. `tests/e2e/home.mjs` checks that every class on
  the page has CSS and that the samples match across tabs.
- **Playground editor tabs:** the reader's `index.html`, script and
  `kbach.config.js`, then two read-only outputs: `kbach.css` (what the
  build plugin writes) and `native-styles.js`
  (`src/playground/nativeStyles.ts`): one style object per distinct class
  list, from `resolve_style_json` with the playground's theme, at the
  picked device's width (390 when the preview fills the panel) and the
  preview's light/dark. Properties are sorted with
  `src/reference/native.ts`: one React Native doesn't have is listed as
  "ignored", and a class with nothing at any width, mode or press is
  "web only". `hover:`, `focus:`, `disabled:`, `data-*:` and `aria-*:` are
  stripped before that check, because `@kbach/react-native`'s JSX runtime
  applies them from props, not the engine. The web theme's default
  `surface` color is removed too, since `@kbach/react-native`'s defaults
  don't have it. The playground offers one example on purpose
  (`ONLY_EXAMPLE` in `src/playground/examples.ts`); there's no examples
  menu.

## Build and deploy

`npm run build` runs `vite build`, then `scripts/prerender.mjs`, which
writes `dist/<slug>/index.html` and `dist/km/<slug>/index.html` for every
page (its own title, description, `lang` and share tags), `404.html`
(`noindex`) and `robots.txt`. Any static host serves the result.

Set the site's address when building for production:

```sh
KBACH_DOCS_URL=https://docs.example.com npm run build
```

With it, every page also gets `canonical`, `og:url` and `hreflang`
alternates (en, km, x-default), and `dist/sitemap.xml` lists every page
in both languages. Without it those are left out (the build says so).

It also writes `dist/llms.txt` and `dist/llms-full.txt` for AI assistants
(llmstxt.org). The rules in `llms.txt` are the first ` ```text ` block of
`content/ai-assistants.md`, which is itself a copy of `AI_RULES` in
`packages/cli/src/aiRules.ts`, the one source (the CLI's `ai` command writes
the same rules into a project's AGENTS.md). Change the rules there, then run
`node scripts/sync-ai-rules.mjs` from the repository root;
`tests/e2e/ai-rules.mjs` fails until the copies match. Added 2026-11-17 after the user gave Gemini a Kbach task
and it wrote Tailwind shades (`text-amber-700`) and put `window.kbachConfig`
after the CDN script; `content/common-mistakes.md` covers those mistakes.

The share picture is `public/og.png` (1200×630), made by
`node scripts/og-image.mjs` from the logo and the headline. Re-run it
after changing either.

## Tests

- `npm test`: syntax highlighting.
- `npm run test:e2e`: builds the site, serves it on port 5176 and runs
  every suite in `tests/e2e/` (`npm run test:e2e -- khmer` runs only the
  suites whose name contains `khmer`). Run from a shell at `C:\` on
  Windows if npm misbehaves with a lowercase `c:` working directory.
- No-browser suites, quick to run on their own with `node`:
  - `tests/e2e/khmer-content.mjs`: every Khmer page against its English
    one (section ids, code blocks and previews character for character,
    links, tabs). Fails when an English page changed and its Khmer page
    didn't.
  - `tests/e2e/api-reference.mjs`: every export and subpath export of
    `@kbach/react` and `@kbach/react-native` is named on its API page, in
    both languages. Fails when a package gains an export without docs.

## How the pages are written

The user's standard (2026-11-17): "100% legit about Kbach, easy to
understand, in both languages."

- **Every claim is checked** against the code, the package AGENTS.md
  files, or the engine itself (run the class through `generate_css` /
  `resolve_style_json` from `packages/core-engine/dist-node`). Sizes,
  versions and file names in the text are measured, not remembered.
- **Kbach on its own terms.** Explain every idea from zero, for someone
  who never used Tailwind CSS. Tailwind is named only on
  `coming-from-tailwind`, in one section of the introduction, in the FAQ,
  and in the trademark notice.
- **Say plainly what a platform can't do.** A page about a feature says
  when it doesn't work on React Native or in plain HTML.
- **Plain words:** short sentences, an example before the explanation,
  and a technical term explained the first time it appears. Avoid
  jargon such as "main axis" or "stacking context" when a plain phrase
  works.
- **Both languages in the same change**, following
  [KHMER.md](KHMER.md).

## When the packages change

A new export, option, variant or changed default belongs on the matching
page in both languages, in the same change. The API suite catches missing
exports; nothing catches a changed behavior, so check the page by hand.
