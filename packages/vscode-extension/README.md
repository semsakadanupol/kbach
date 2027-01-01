# Kbach IntelliSense

VS Code support for [Kbach](https://kbach.vercel.app) classes: completion, previews and
warnings, checked by the same engine that styles your app.

## What's new in 0.0.1

- **New:** it knows `prose`, `prose-lg` and `not-prose`, the classes for articles.
- **New:** every icon and logo name inside `<kb-icon name="">` and `<kb-brand name="">`.
- **New:** turn the React Native warnings off and on with one click.

Works in JavaScript and TypeScript files (React and React Native), and in HTML pages,
wherever your project uses Kbach. Everywhere else it stays quiet, so a Tailwind project
next door gets no warnings.

## What you get

| | |
| :-- | :-- |
| **Completion** | Classes, variants and colors, with what each one does |
| **Hover** | The CSS of a class, and its color |
| **Unknown classes** | Underlined, with a one-click fix: `bg-blue-500` → `bg-blue-6`, `flexx` → `flex` |
| **Conflicts** | `p-4 … p-6` set the same thing. Each is flagged, with a fix to remove it |
| **React Native** | A warning for classes a phone can't show, such as `group-hover:` or grid. Off and on again with one click |
| **Icons in HTML** | In `<kb-icon name="">` and `<kb-brand name="">`: every name, with a picture of the icon, and the looks and animations |
| **Color picker** | For your own colors, such as `bg-[#ff0000]` |
| **Variant groups** | Turn `hover:a hover:b` into `hover:(a b)`, and back |
| **Fix on save** | Every unknown class with a sure fix, fixed at once |
| **Status bar** | **✓ Kbach** when it works in the open file. Hover it to see why |

It reads your `kbach.config.js`, so your own colors and `compose` names work too, as
soon as you save. Classes from your own CSS files are never called unknown.

## Install

Search for **Kbach IntelliSense** in the Extensions view, or run:

```sh
code --install-extension kbach.kbach-vscode
```

There's nothing to set up.

## Which files

Like Prettier, it decides per file, and the status bar shows the answer. It works in a
file when:

- the file imports `kbach-…`, or the HTML page loads Kbach or sets
  `window.kbachConfig`;
- or its project has a `kbach-*` package or a `kbach.config.js`. The project is the
  nearest `package.json` with dependencies, so in a monorepo each app decides for
  itself.

`node_modules`, build output (`dist`, `build`, `.next` …), `*.min.js` and `*.d.ts`
files are always left alone. When the status bar says **⊘ Kbach**, its tooltip says why;
click it for the log.

## Settings

| Setting | Default | |
| :-- | :-- | :-- |
| `kbach.enable` | `true` | Turn it off, everywhere or for one folder |
| `kbach.detect` | `"project"` | `"always"`: every JS, TS and HTML file, Kbach or not |
| `kbach.exclude` | `[]` | Globs of files to leave alone, such as `"**/legacy/**"` |
| `kbach.lint.unknownClass` | `"warning"` | `"error"`, `"warning"`, `"info"`, `"hint"` or `"ignore"` |
| `kbach.lint.conflict` | `"warning"` | The same, for two classes that set the same thing |
| `kbach.lint.nativeUnsupported` | `"warning"` | The same, for classes a phone can't show |

To fix unknown classes when you save:

```json
"editor.codeActionsOnSave": { "source.fixAll.kbach": "explicit" }
```

Conflicts aren't fixed on save: which of the two to keep is up to you.

In an Expo app that also runs on the web, web-only classes are often on purpose. To stop
the warnings for them, pick **Turn off web-only warnings in this workspace** from the
warning's quick fix, or run **Kbach: Toggle Web-Only Warnings**, which turns them back on
too. It writes `kbach.lint.nativeUnsupported` to the workspace settings.

**Kbach: Restart** reads every config, project and stylesheet again. **Kbach: Show
Output** opens the log: which files it works in, and why, and any config that didn't
load.

## Good to know

- **Completion can miss a real class.** Hover and warnings can't, since they ask the
  engine.
- **Classes from another site's CSS** (a Bootstrap link) or from `node_modules` aren't
  read, so they're flagged as unknown.
- **Palette colors** such as `bg-blue-6` show their color but can't be changed with the
  picker, so a drag never replaces your theme's color by accident.

## License

MIT

Tailwind CSS is a trademark of Tailwind Labs Inc. Kbach is an independent
project and is not affiliated with, sponsored by, or endorsed by Tailwind Labs.
See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for the Tailwind CSS
license notice.
