# Milo

Simple enough to just write. Flexible enough to become your own.

Milo is an open-source Markdown editor for note-taking. It is early: the writing
core works, and extensions, annotations and embeds are still to come.

## What works

- Markdown with live preview. The source shows again wherever your cursor is.
- Inline `$math$` and block `$$math$$`, rendered with KaTeX.
- Plain `.md` files. Lines you did not edit keep their exact bytes.

## Shortcuts

| Action | Keys (⌘ on macOS, Ctrl elsewhere) |
| --- | --- |
| New, open, save, save as | ⌘N, ⌘O, ⌘S, ⌘⇧S |
| Bold, italic, code, strikethrough | ⌘B, ⌘I, ⌘E, ⌘⇧X |
| Math, link | ⌘⇧M, ⌘K |
| Heading 1 to 6 | ⌘1 … ⌘6 |
| Source view | ⌘/ |
| Find | ⌘F |

## Develop

You need Node 24 and, for the desktop app, [Rust](https://rustup.rs).

```sh
npm install
npm run tauri dev      # desktop app
npm run dev            # in a browser at http://localhost:1420

npm test               # unit tests
npm run test:e2e       # browser tests (first: npx playwright install webkit)
(cd src-tauri && cargo test)

npm run tauri build    # installable app
```

## Layout

- `src/editor/`: Markdown, math and live preview
- `src/files/`: line endings and byte-order marks
- `src/document.ts`: the open file and unsaved changes
- `src-tauri/`: desktop shell and file writing

## Roadmap

1. Foundation and writing (done, first pass)
2. Extension API, with math as the first module
3. Annotations with your choice of display
4. Visual customization
5. Embeds: images, code, linked documents, PDFs
6. Public release

## License

MIT
