# `kbach-vscode`: reference for contributors and AI assistants

The VS Code extension, published as `kbach.kbach-vscode`. What it does for users is in
its [README](README.md); this file is about the code. The config file, colors, variants
and the engine are in the
[main reference](https://github.com/semsakadanupol/kbach/blob/main/AGENTS.md).

> **Never `require('kbach-core-engine/node')` in code that ships.** It works in this
> repository through a workspace link and breaks for every user, with no error: no
> completion, no hover, no warnings. The build copies the engine into `dist/`, and
> `src/engine.ts` loads that copy through a path made at run time, so the bundler
> can't pull it in.

**On this page:** [Where things are](#where-things-are) ·
[Which files](#which-files) · [Reading classes](#reading-classes) · [Completion list](#completion-list) ·
[Warnings](#warnings) · [The project's config](#the-projects-config) ·
[HTML pages](#html-pages) · [The user's own CSS](#the-users-own-css) ·
[Build and release](#build-and-release) · [Problems](#problems)

---

## Where things are

| File in `src/` | Job |
| :-- | :-- |
| `extension.ts` | Starts everything: registers the providers, the commands and the file watchers |
| `editor/` | Everything else that talks to VS Code: [its files](#the-editor-folder) |
| `detectFile.ts` | Does the extension work in this file, and why |
| `engine.ts` | Loads the engine, resolves classes, keeps each project's theme |
| `scanTokens.ts` | Finds classes in JS, TS and HTML |
| `completionContext.ts` | Is the cursor inside a class list? |
| `conflicts.ts` | Two classes that set the same CSS |
| `classActions.ts` | Group, ungroup and remove a class |
| `colorToken.ts`, `colorValue.ts` | The color picker |
| `kbachConfigLoader.ts`, `kbachConfigResolve.ts` | Load and merge `kbach.config.js` |
| `htmlConfig.ts` | The config of an HTML page |
| `nativeUnsupported.ts` | Classes React Native can't show, and what the web-only warning toggle writes |
| `userCss.ts` | Classes from the user's own stylesheets |

The rest of `src/` doesn't import `vscode`, so it can be tested alone. `extension.test.ts` runs
the whole extension in a stand-in for VS Code, `test/fakeVscode.ts`. When you use more of VS
Code's API, add it there.

### The `editor/` folder

| File | Job |
| :-- | :-- |
| `completion.ts`, `hover.ts`, `colorPicker.ts` | One provider each |
| `diagnostics.ts` | Finds the problems and shows them |
| `codeActions.ts` | The lightbulb, and fix on save |
| `webOnlyWarnings.ts` | The command that turns those warnings off and on |
| `fileStatus.ts` | Does the extension work in this document: the settings, then `detectFile.ts` |
| `theme.ts` | A document's theme, its colors, and configs that didn't load |
| `stylesheets.ts` | The project's own CSS classes, kept current |
| `projectFiles.ts` | What to forget when a config or a `package.json` changes |
| `statusBar.ts`, `log.ts`, `documents.ts` | The status bar, the log, and small helpers |

Hover and warnings ask the real engine, so they can't disagree with it. Completion is a
list, and can miss a class.

## Which files

`detectFile()` decides, the way Prettier does, in this order. The first answer wins:

1. Not JS, TS or HTML: off.
2. Dependencies, build output, `*.min.js`, `*.d.ts`, `*.generated.*`, or over a million
   characters: off.
3. The file imports `kbach-…`, or the page loads Kbach (`pageLoadsKbach`): on.
4. Walking up from the file: a `kbach.config.*`, or a `package.json` with a `kbach-*`
   package: on. A `package.json` with other dependencies is the project, and it doesn't
   use Kbach: off. A `package.json` with none (`{"type":"module"}`) is passed over. The
   walk stops at a `.git` folder or the workspace folder.
5. `kbach.detect: "always"`: on. Otherwise off.

`kbach.enable` and `kbach.exclude` come first, in `editor/fileStatus.ts`. Every provider asks
`isKbachDocument()` before it does anything.

- **The nearest project decides, not the monorepo's root.** A Tailwind app inside a
  Kbach monorepo would otherwise get every class underlined.
- **Results are cached per folder and per document version,** and cleared when a
  `package.json` or a config changes, when a setting changes, and by **Kbach: Restart**.
- **The status bar** shows ✓, ⊘ or ⚠ (config didn't load) for the open file, with the
  reason in the tooltip. A click opens the "Kbach" log, which records each file's answer
  once, and every config error.

## Reading classes

- **Warnings look in fewer places than completion, on purpose.** A missing suggestion
  does no harm; a wrong underline does. Warnings read only quoted strings in
  `className`, `kb`, `clsx()`, `cn()`, `kb()`, `classnames()` and `cx()`.
- **Skipped:** comments, code inside a string, and a string that's being compared
  (`tone === 'code'`).
- **Variant groups:** each class is read as its full form (`hover:bg-blue-7`) and
  underlined where it's written. A fix writes it back **without** the group's variant,
  or the variant would be added twice.

## Completion list

It comes from `kbach-react/tools` (`MODIFIERS`, `BASE_UTILITIES`, `COLOR_PREFIXES`),
which the docs' playground uses too. `packages/react/scripts/generate-vocabulary.mjs`
makes it from the engine's source: every name it matches on, alone and after each prefix
that takes a value, keeping only what the engine resolves. A new word appears by itself;
numbers and values made of parts (`safe-or-4`) are listed in the script. Color classes
aren't in it, since they come from the project's theme.

After a change in the engine run `npm run generate:vocabulary` in `packages/react`, and
after a change in the palette `npm run generate:colors` here.

## Warnings

| Warning | Rule |
| :-- | :-- |
| Unknown class | The engine gives no rules, and it isn't in the user's own CSS. The suggestion comes from the engine (`suggest_class`) |
| Conflict | Two classes in **one** string with the same selector, the same at-rules and exactly the same properties. In a React Native project, not a web-only class and one that works on a phone (`text-4xl text-fluid-6xl`): that's the phone's fallback, on purpose |
| No style on React Native | Only in a React Native project |

Each kind has a severity setting: `kbach.lint.unknownClass`, `.conflict` and
`.nativeUnsupported` (`error`, `warning`, `info`, `hint`, `ignore`). `findProblems()`
finds them all; `checkDocument()` applies the settings.

**Kbach: Toggle Web-Only Warnings** (`kbach.toggleNativeWarnings`), also the quick fix on a
`native-unsupported` warning, switches `.nativeUnsupported` between `ignore` and on: an
Expo app that also runs on the web uses web-only classes on purpose. It writes to the
workspace settings, or to the folder's if the folder sets the value (else the write would be
hidden under it); with no folder open, to the user settings. Turning them on takes the
value away when the level above says something other than `ignore`, and writes `warning`
otherwise. `toggleNativeLevel()` in `nativeUnsupported.ts` decides.

`source.fixAll.kbach` replaces every unknown class that has a suggestion, for fix on
save. It runs `findProblems()` again rather than reading the shown warnings, which can be
300 ms old. It never touches conflicts.

Classes that only share some properties are meant to be combined (`text-lg leading-7`)
and aren't flagged. Separate strings aren't compared: `clsx('p-4', big && 'p-6')` is
fine.

**The color picker works only on bracket colors** (`bg-[#fff]`). Changing a palette
color would replace `bg-blue-6` with a raw hex code. While the user drags, find the
class again on every step; VS Code keeps sending the old range, and the text changes
length.

## The project's config

1. From the edited file, go up to the nearest `package.json`. Not to the workspace
   folder, which is often a monorepo's root.
2. Load `kbach.config.*` from there.
3. Merge it over the defaults: the web ones if the project uses `kbach-react`, the
   native ones otherwise.

The result is kept until the config, its `package.json` or a file it `require()`s
changes.

- **`kbachConfigLoader.ts` and `kbachConfigResolve.ts` are copies** of the code in
  `kbach-react`, because importing it would bring React along. Change both together.
- **The loader must skip Node's module cache.** The extension runs for hours, so a saved
  config would otherwise never reload.
- **Known limit:** files that an `export`-style config `import`s can't be reloaded. The
  user has to reload the window.
- A config that fails to load is logged, turns the status bar to ⚠, and shows one
  message until it changes. The defaults are used meanwhile.

## HTML pages

The extension starts for every `.html` file, so it first checks that the page uses Kbach
(`isKbachDocument`): it loads `kbach-browser` or a `kbach.js`, sets
`window.kbachConfig`, loads a `kbach.config.js`, or its project has Kbach. Otherwise it
does nothing.

- **`<kb-icon>` and `<kb-brand>`** are suggested by VS Code's own HTML support, not by
  `extension.ts`: `contributes.html.customData` points at `dist/kbach-icons.html-data.json`, which
  the build copies from `kbach-icons` (`dist/html-data.json`). It works in every HTML file,
  whatever `kbach.detect` says. Build `packages/icons` first.
- **A small tag reader finds `class` attributes** (`readHtmlTag`). The JavaScript scanner
  can't be used: an apostrophe in a sentence would confuse it. Values with template
  syntax (`{{ }}`, `{% %}`) are skipped.
- **In a `<script>`** it also reads `classList.add`, `remove`, `replace` and `toggle`.
- **The config** is found as the page finds it: inline, then a `<script src>`, then the
  project's. It's a browser script, so it runs in a sandbox (`node:vm`).
- Pages are always web, so there are no React Native warnings.

## The user's own CSS

`userCss.ts` reads the class names in every `.css`, `.scss` and `.less` file, except
generated folders and `node_modules`. For HTML pages it also reads `<style>` and linked
local files. Those classes are never called unknown, and they're offered for typos.

CSS Modules are left out: their classes are used as `styles.card`, so a plain `"card"`
there really is a mistake.

## Build and release

| Command | |
| :-- | :-- |
| `npm run build` | Bundles the extension and copies the engine and the icons' HTML data into `dist/` |
| `npm run package` | Makes the `.vsix` |
| `code --install-extension <file>.vsix --force` | Installs it. **Then reload the window**, or the old one keeps running |

To release: raise `version` in `package.json`, run `npm run package`, then open
[the publisher page](https://marketplace.visualstudio.com/manage/publishers/kbach),
choose **…** → **Update** and upload the file. `npm run publish:marketplace` does the
same from the command line, and needs an Azure DevOps token.

- **`version` must be three plain numbers.** The Marketplace refuses `-beta.1`; the
  "Preview" badge comes from `"preview": true`.
- **Keep the `kbach-core-engine` and `kbach-react` versions equal to the workspace's,**
  or npm installs a second copy and the tests run against that one.
- The icon must be a PNG.
- The README is the Marketplace page.
- A new listing can show a 404 for a while, until the Marketplace has checked it.

## Problems

| You see | Why, and what to do |
| :-- | :-- |
| Nothing works after installing, no error | `dist/` has no `kbach_core_engine.js` and `.wasm`. Build with `npm run build`, not only `tsup` |
| A new version changes nothing | Reload the window |
| Nothing in a file, and the status bar says ⊘ Kbach | The tooltip says why. See [Which files](#which-files), or set `kbach.detect` to `"always"` |
| A change on disk isn't picked up | Run **Kbach: Restart** |
| Custom colors are called unknown | The config isn't beside the nearest `package.json`, isn't saved, or has an error (look for the message) |
| A real class isn't suggested | The completion list misses it. Hover and warnings still know it |
