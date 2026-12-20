# CLAUDE.md

Rules for Claude Code in this repository.

## Keep AGENTS.md true

The `AGENTS.md` files say how Kbach works. Start with the [main one](AGENTS.md); each
package has its own.

The user also changes code directly, so a file can be out of date without this session
having touched anything.

- **Before working on a package,** check that its `AGENTS.md` matches the code for the
  part you're touching: setup, exports, variants, the config, problems.
- **If it doesn't match, fix it** as part of the task, even if nobody asked.
- **After a change of your own,** update it in the same change.
- **Write what's true now.** No dates, no old versions, no stories about past bugs; git
  keeps those. Give a reason only where someone might otherwise undo the code.

## Test before calling it done

- Run what exercises the change: the package's tests (`npm run test`, `cargo test`), and
  its lint or typecheck.
- **After a Rust change, rebuild the WASM and the `.so` files.** The source alone does
  nothing for users. See [After any Rust change](AGENTS.md#after-any-rust-change).
- Add a test that shows the bug, where practical.

## Ask before every commit and every publish

Each time, even if several were already approved in the same conversation:

- before a git commit, version bumps included;
- before `npm publish` of any package.

Finish and check the work first, so there's something real to approve. Then stop and
ask.

## Betas until the user says "release"

A plain "publish" means a beta.

| | Beta | Stable: only when the user says to release |
| :-- | :-- | :-- |
| Version | `0.0.N-beta.0`, `beta.1` … no limit | Last number up by one: `0.0.1` … `0.0.9`. After `0.0.9`, ask. Never raise the others yourself |
| Publish | `npm publish --tag beta` | The same, then `npm dist-tag add <package>@<version> latest` |
| Packages | The first beta of a version puts `core-engine`, `react`, `react-native`, `browser` and `cli` on the same number. After that, only what changed | Both tags, for each package published in that round. The others keep their `latest` |
| Docs site | Not pushed | Take out the beta notes and push it, which deploys it |

Never move `latest` for a beta.
