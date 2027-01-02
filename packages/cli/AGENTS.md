# `kbach-cli`: reference for contributors and AI assistants

Sets Kbach up in a project and checks it. The config file, colors and the engine
are in the
[main reference](https://github.com/semsakadanupol/kbach/blob/main/AGENTS.md).

| Command | What it does |
| :-- | :-- |
| `npx kbach-cli@beta init [folder]` | Installs the right package and edits the config files. Safe to run again |
| `npx kbach-cli@beta doctor [folder]` | Checks a project and changes nothing. Exits with 1 if a check fails, so it works in CI |
| `npx kbach-cli@beta ai [folder]` | Writes Kbach's rules for AI assistants into the project. `init` offers it too |
| `npx kbach-cli@beta help [command]` | Help for one command. `<command> --help` does the same |

With no command, in a terminal, it asks which one, and starts on `doctor` if Kbach is
installed, else `init`. Without a terminal it prints the help. After
`npm i -g kbach-cli@beta`, the command is just `kbach`.

| Option | |
| :-- | :-- |
| `--dry-run` | Show what would change, and write nothing |
| `-y`, `--yes` | Take the default answer to every question. Without a terminal this is on anyway |
| `--pm <npm\|pnpm\|yarn\|bun>` | Otherwise it looks for a lockfile here and in the folders above |
| `--cwd <folder>` | Work in another folder. A folder after the command does the same |
| `--json` | `doctor` only: print `{ ok, framework, packageManager, checks }` and nothing else |
| `-h`, `--help`; `-v`, `--version` | |

A wrong command or option exits with 2 and suggests the closest one ("Did you mean
init?"). `src/args.ts` parses; `src/help.ts` has the help pages.

## Which framework

`src/detect.ts` reads `package.json`:

| Found | Framework | Installs |
| :-- | :-- | :-- |
| `expo` | Expo | `kbach-react-native` |
| `vite`, `react` and a `vite.config.*` file, no `react-native` | Vite | `kbach-react` |
| `next` | Next.js | `kbach-react` |

`react-native` without `expo` sets up nothing: `kbach-react-native` is made for Expo, so
`init` and `doctor` print `WITHOUT_EXPO_HINT` (add Expo with `npx install-expo-modules`).

If it finds more than one, `init` asks. If it finds none, it looks for a monorepo's
apps (`src/monorepo.ts`: the `workspaces` in `package.json`, else
`pnpm-workspace.yaml`, else `apps/*` and `packages/*`) and asks which one. Without a
terminal it stops instead and lists the commands to run, because a wrong guess would
edit the wrong files. `doctor` uses the first match, since it changes nothing; at a
monorepo root it lists the apps.

## What `init` changes

It runs in this order, so a cancel at a question leaves the project as it was:

1. Finds the framework and the package manager, and prints them.
2. Shows the plan: what it will install and which files it will edit.
3. Asks its questions: dark mode (web only), and the AI rules.
4. Installs, unless the package is already installed and in `package.json` (`0.0.0-stage`, the
   empty package that holds each name on npm, doesn't count). A beta CLI installs `@beta` and a
   stable one npm's `latest`: `npmTag()` in `src/version.ts`, which also sets the commands it
   prints. If the
   install fails, it stops there, shows the last lines of the error, and changes
   nothing else.
5. Edits the files, one line each: updated, created, or already set up.
6. Prints a summary and what to do next.

| Framework | Edits | Then |
| :-- | :-- | :-- |
| Vite | `kbach()` in `vite.config.*`, before `react()`; `import './kbach.css'` in the entry file | `npm run dev` |
| Next.js | The plugin in `postcss.config.*`; the two markers at the end of `globals.css` | `npm run dev` |
| Expo | The plugin in `babel.config.js` (created if missing) | `npx expo start --clear` |

- Dark mode is asked only for Vite and Next.js; on a phone it follows the device.
  `kbach.config.js` is created only for an answer other than "follow the system",
  and only if there isn't one.
- For Expo it also installs `babel-preset-expo` when the project can't reach it. npm
  sometimes hides it inside `expo`'s own folder.
- Entry files: `src/main.*`, or `app/root.*` (React Router).
- Stylesheets: `globals.css` in `app/`, `src/app/`, `styles/` or `src/styles/`.
- Each flow has a `…Plan()` for step 2 and a `run…Init()` for steps 4 to 6. The
  shared steps are in `src/init/steps.ts`; `Changes` in `src/ui.ts` prints each file
  and counts them for the summary.

## Rules for AI assistants

`AI_RULES` in `src/aiRules.ts` is the only source. `kbach ai` writes it between two
markers in `AGENTS.md` (created if missing), and in `CLAUDE.md`, `GEMINI.md` and
`.github/copilot-instructions.md` if they exist.

After changing the rules, run `node scripts/sync-ai-rules.mjs` at the repository
root. It updates every `llms.txt`; `npm run verify:generated` fails until you do. The docs site has its own copy to update after the release.

## Rules for the code

- **Every edit checks first whether it's already done.** Running `init` twice must
  change nothing the second time.
- **Edit code with `recast`, never by joining strings,** so the user's formatting and
  comments stay. Two edits only add a line and are plain text: the CSS markers and
  the entry import.
- **Config codemods go through `patchSource()`** (`src/codemods/ast.ts`): it parses,
  prints, and gives `doctor` its "already set up" check. A codemod only holds the edit.
- **When unsure, don't edit.** Return the reason as a string; the user then gets the
  snippet to paste.
- **Write files with `writeFileAtomic()`,** so a crash can't leave half a file.
- **Ask every question before the first write.** Then Ctrl+C really changes nothing.
- **Every question goes through a wrapper that checks `isInteractive()`.** Asking
  without a terminal crashes. The wrappers take the safe default instead.
- **Without a terminal, no spinners.** Output goes to a log there; `progress()` prints
  one line instead.
- **Only `cli.ts` reads `process.cwd()`.** Everything else gets the folder passed in,
  or `--cwd` breaks.
- **Show paths relative to the project**, with `rel()`, and say how to fix a problem
  in one sentence.
- **Run package managers with `spawnTool()`.** On Windows they need a shell, which gets
  one string; only fixed names go in it.
- **Libraries are dev dependencies, bundled into `dist/cli.js`,** so `npx` downloads
  one package. `bundle-licenses.mjs` collects their licenses.

Config shapes it can edit:

| File | Shapes |
| :-- | :-- |
| `vite.config` | `export default defineConfig({ plugins: […] })` |
| `babel.config.js` | A plain object, or a function that returns one |
| `postcss.config` | `module.exports = {}`, `export default {}`, or `const config = {}` then `export default config` |

## What `doctor` checks

| Check | For |
| :-- | :-- |
| The package is installed (looks in parent folders too) | All |
| `kbach.config.js` can be read. It's only parsed, never run | All |
| `kbach()` is in `vite.config` | Vite |
| `kbach.css` exists, isn't empty and is imported | Vite |
| The PostCSS plugin and the CSS markers are there | Next.js |
| The babel plugin is there | Expo |
| There's only one `react` and one `react-native` | Expo |

## Problems

| You see | Why, and what to do |
| :-- | :-- |
| No `globals.css` found | It's in another folder. Add the markers yourself and import it |
| "Couldn't safely edit" and a snippet | The config has an unusual shape. Paste the snippet in |
| The APK check fails | Rebuild the app; reinstalling won't help |
| `init` stops and lists `init <folder>` commands | No terminal, and a monorepo root or more than one framework. Run the one for your app |
