# @kbach/cli

Sets up [Kbach](https://kbach.vercel.app) in your project, and checks it.

```sh
npx @kbach/cli init
```

It works with Vite, Next.js, Expo and the React Native CLI. It shows its plan and asks
its questions before it writes anything, and it's safe to run again: what's already
set up is left alone. Run it with no command to pick one from a menu.

## Commands

| Command | What it does |
| :-- | :-- |
| `init [folder]` | Installs the right package and edits your config files |
| `doctor [folder]` | Checks the setup and changes nothing. Exits with 1 if something is wrong, so it works in CI |
| `ai [folder]` | Adds Kbach's rules for AI assistants to your project |
| `help [command]` | Explains a command |

In a monorepo, name the app (`npx @kbach/cli init apps/web`), or run it at the root
and pick one. After `npm install -g @kbach/cli` you can write just `kbach init`.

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
| Vite | `@kbach/react` | `vite.config`, and the entry file |
| Next.js | `@kbach/react` | `postcss.config`, and `globals.css` |
| Expo | `@kbach/react-native` | `babel.config.js` |
| React Native CLI | `@kbach/react-native` | `babel.config.js`, and offers to rebuild the app |

Your formatting and comments stay. If a config file has an unusual shape, `init`
doesn't guess: it prints the lines to paste in yourself.

## What `ai` writes

AI assistants know Tailwind CSS, so they write classes Kbach doesn't have. `ai` adds a
marked section with Kbach's rules to:

- `AGENTS.md`, created if missing. Codex, Copilot, Cursor and Gemini CLI read it.
- `CLAUDE.md`, `GEMINI.md` and `.github/copilot-instructions.md`, if you have them.

Claude Code reads `CLAUDE.md`. If you have none, create one with the line `@AGENTS.md`.

## License

MIT

Tailwind CSS is a trademark of Tailwind Labs Inc. Kbach is an independent
project and is not affiliated with, sponsored by, or endorsed by Tailwind Labs.
