# Contributing to Milo

Thank you for helping. Milo aims to be simple enough to just write, and
flexible enough to become your own. Changes are judged against that.

## Principles

1. **Simplicity:** the default experience is intuitive.
2. **Modularity:** features are independent wherever practical.
3. **Extensibility:** new functionality without modifying the core.
4. **Customizability:** users change things visually, without code.
5. **Performance:** typing stays instant, even in long notes.
6. **Portability:** notes stay plain Markdown that other apps can read.
7. **Consistency:** modules look and behave like one app.
8. **Approachability:** power without a steep learning curve.

Milo is not trying to be a productivity suite, or a copy of Obsidian or Neovim.

## Getting started

You need Node 24 and [Rust](https://rustup.rs). On Linux, also install
[Tauri's system packages](https://v2.tauri.app/start/prerequisites/).

```sh
npm install
npx playwright install webkit
npm run tauri dev       # desktop app
npm run dev             # in a browser at http://localhost:1420
```

## Checks

Run all of these before opening a pull request. CI runs them too.

```sh
npx tsc --noEmit
npm test                                   # unit tests
npm run test:e2e                           # browser tests
(cd src-tauri && cargo fmt --check && cargo test && cargo clippy --all-targets -- -D warnings)
```

## Where things are

- `src/editor/`: live preview and the machinery modules plug into
- `src/modules/`: features, one folder each, and `api.ts`, their only entry point
- `src/settings/`: saved settings, looks and the Customize panel
- `src/files/`: line endings and byte-order marks
- `src-tauri/`: the desktop shell, file reading and writing
- `docs/extensions.md`: how to write a module

## Rules that protect users

- **Never change bytes the user did not edit.** Saving keeps line endings and
  byte-order marks. `tests/format.test.ts` guards this.
- **The Markdown text is the document.** Rendering never edits it.
- **The page gets no broad file access.** Files go through commands in
  `src-tauri/src/file.rs`, which check what they accept.

## Pull requests

- Keep each one to a single change, with a test that fails without it.
- For a new feature, open an issue first so we can agree it fits.
- New features should usually be modules. See `docs/extensions.md`.
- Write in plain words: in code, comments, the interface and commit messages.

## Reporting bugs

Open an issue with what you did, what you expected and what happened. Attach
the smallest note that shows the problem. For security problems, see
`SECURITY.md` instead.

By contributing, you agree that your work is released under the MIT License.
