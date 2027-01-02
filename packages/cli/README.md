# kbach-cli

Sets up [Kbach](https://kbach.vercel.app) in your project, and checks it.

## What's new in 0.0.1-beta.3

- **Fixed:** `init` installed an empty package instead of Kbach. It now installs the beta, and replaces the empty one if you have it.
- **Fixed:** `doctor` tells you when the empty package is what's installed.

```sh
npx kbach-cli@beta init
```

It works with Vite, Next.js and Expo. It shows its plan and asks
its questions before it writes anything, and it's safe to run again: what's already
set up is left alone. Run it with no command to pick one from a menu.

## Commands

| Command | What it does |
| :-- | :-- |
| `init [folder]` | Installs the right package and edits your config files |
| `doctor [folder]` | Checks the setup and changes nothing. Exits with 1 if something is wrong, so it works in CI |
| `ai [folder]` | Adds Kbach's rules for AI assistants to your project |
| `help [command]` | Explains a command |

In a monorepo, name the app (`npx kbach-cli@beta init apps/web`), or run it at the root
and pick one. After `npm install -g kbach-cli@beta` you can write just `kbach init`.

| Option | |
| :-- | :-- |
| `--dry-run` | Show what would change, and write nothing |
| `-y`, `--yes` | Take the default answer to every question |
| `--pm pnpm` | Choose npm, pnpm, yarn or bun yourself |
| `--cwd apps/web` | Work in another folder |
| `--json` | `doctor` only: print the results as JSON |

## What `init` changes

| Framework | Installs | Edits |
| :-- | :-- | :-- |
| Vite | `kbach-react` | `vite.config`, and the entry file |
| Next.js | `kbach-react` | `postcss.config`, and `globals.css` |
| Expo | `kbach-react-native` | `babel.config.js` |

Your formatting and comments stay. If a config file has an unusual shape, `init`
doesn't guess: it prints the lines to paste in yourself.

`init` works in this order, so stopping at a question leaves your project as it was:

1. Finds your framework and package manager.
2. Shows what it will install and which files it will edit.
3. Asks its questions, such as how dark mode should work.
4. Installs the package. If that fails, it stops and changes nothing else.
5. Edits the files, and says what to do next.

For example, in a new Vite app:

```sh
npm create vite@latest my-app -- --template react
cd my-app
npx kbach-cli@beta init --dry-run   # look first
npx kbach-cli@beta init
npm run dev
```

It needs Node.js 18 or newer.

## What `doctor` checks

| Framework | Checks |
| :-- | :-- |
| All | The package is installed, and `kbach.config.js` has no errors, if you have one |
| Vite | `vite.config` has the `kbach()` plugin, and `kbach.css` exists and is imported |
| Next.js | `postcss.config` has the plugin, and `globals.css` has Kbach's two markers |
| Expo | `babel.config.js` has the plugin, and Kbach isn't installed twice |

Under each failed check it says how to fix it. In CI, add it as a step. With `--json` a
script can read the results:

```sh
npx kbach-cli@beta doctor --json
```

## What `ai` writes

AI assistants know Tailwind CSS, so they write classes Kbach doesn't have. `ai` adds a
marked section with Kbach's rules to:

- `AGENTS.md`, created if missing. Codex, Copilot, Cursor and Gemini CLI read it.
- `CLAUDE.md`, `GEMINI.md` and `.github/copilot-instructions.md`, if you have them.

Claude Code reads `CLAUDE.md`. If you have none, create one with the line `@AGENTS.md`.

## Problems

| You see | What to do |
| :-- | :-- |
| "No Vite, Next.js or Expo found" | Run it in the folder with your app's `package.json`, or name the folder |
| It picked the wrong package manager | Name yours: `--pm pnpm` |
| React Native without Expo isn't set up | `kbach-react-native` is made for Expo. Add it with `npx install-expo-modules` |

## License

MIT

Tailwind CSS is a trademark of Tailwind Labs Inc. Kbach is an independent
project and is not affiliated with, sponsored by, or endorsed by Tailwind Labs.
