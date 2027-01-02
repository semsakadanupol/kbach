# Kbach

A utility-first styling engine with a shared Rust core, for the web and for
React Native. Class names are Tailwind CSS-compatible, with Kbach's own color
palette.

**Documentation: [kbach.vercel.app](https://kbach.vercel.app)**

## Quick start

In an existing project:

```sh
npx kbach-cli@beta init
```

It finds your framework (Vite, Next.js or Expo), installs the
right package and sets it up. For a plain HTML page, add one tag instead:

```html
<script src="https://cdn.jsdelivr.net/npm/kbach-browser@beta"></script>
```

## Packages

| Package | What it's for |
| :-- | :-- |
| [`kbach-react`](packages/react) | React on the web: Vite, Next.js, any PostCSS build |
| [`kbach-react-native`](packages/react-native) | Expo: Expo Go and Expo builds on Android and iOS, and Expo Web |
| [`kbach-browser`](packages/browser) | Plain HTML, from a CDN, no build |
| [`kbach-cli`](packages/cli) | `init` sets a project up, `doctor` checks it |
| [`kbach-vscode`](packages/vscode-extension) | VS Code extension: completion, hover, warnings |
| [`kbach-core-engine`](packages/core-engine) | The Rust engine. Installed for you, never added by hand |

## Development

```sh
npm install
npx turbo run lint test build
npm run verify:generated   # every generated copy of the engine is current
```

| To build | You need |
| :-- | :-- |
| The engine (`packages/core-engine`) | Rust with the `wasm32-unknown-unknown` target, and `wasm-pack` |

> A Rust change reaches the packages only after `npm run build` in
> `packages/core-engine` and the copy steps in
> [After any Rust change](AGENTS.md#after-any-rust-change).

## More

- [AGENTS.md](AGENTS.md): how everything works inside, for contributors and AI
  assistants. Each package has its own.
- [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md): licenses of included work.

## License

MIT

Tailwind CSS is a trademark of Tailwind Labs Inc. Kbach is an independent
project and is not affiliated with, sponsored by, or endorsed by Tailwind Labs.
