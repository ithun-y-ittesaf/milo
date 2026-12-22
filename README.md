# Milo

Simple enough to just write. Flexible enough to become your own.

Milo is an open-source Markdown editor for note-taking. It is early, but
writing, notes, embeds, customization and the module API all work.

## What works

- Markdown with live preview. The source shows again wherever your cursor is.
- Inline `$math$` and block `$$math$$`, rendered with KaTeX. While you type
  math, its result shows right under the TeX.
- Tables, drawn LaTeX-style by default: centered, with rules above, below and
  under the header. Colons in the Markdown set a column's alignment, and
  Customize → Tables changes the default. Tab moves between cells;
  ⌘⌥→, or the + beside the table, adds a column.
- Callouts with GitHub's and Obsidian's syntax: `> [!note]`, `> [!warning] Title`,
  `> [!tip]-` to start folded.
- A slash menu: type `/` at the start of a line to insert any block.
- Notes on any word: press ⌘⌥F, type the note in its Notecard, press Enter,
  and keep writing. In Milo a note is a superscript number that opens its
  Notecard; click the note there to change it. The note's text stays hidden
  (Customize → Note text shows it at the cursor; source view, ⌘⌥/, always shows it); the file stores a standard Markdown
  footnote, so GitHub and other editors show it too.
- Customize (⌘,): theme, accent color, font, text size, line width and
  spacing, how notes look and open, and saved looks. Changes apply live.
- Embeds with Markdown's image syntax, `![caption](file)`, relative to the note:
  images, audio, other notes (shown inline, with Open), code files, and PDFs
  (a card that opens them in your PDF app). Web images load from the web.
- Code blocks drawn as boxes, highlighted, with a Copy button.
- An outline of the note's headings at the right edge: bars that open into a list
  and jump to a section.
- Shortcuts you can change: click one in Keyboard Shortcuts (⌘/).
- Features built as modules: appearance, math, tables, callouts, notes and embeds.
- Plain `.md` files. Lines you did not edit keep their exact bytes.

## Install

Download the installer for your system from the Releases page.

- **macOS:** open the `.dmg` and drag Milo to Applications. Milo is not yet
  signed, so the first time, right-click it and choose **Open**.
- **macOS with Homebrew:**

  ```sh
  brew trust ithun-y-ittesaf/milo
  brew install --cask ithun-y-ittesaf/milo/milo
  ```

  `brew upgrade --cask milo` then brings in new versions.
- **Windows:** run the `.msi` or `-setup.exe`. If Windows warns that the app is
  unrecognized, choose **More info**, then **Run anyway**.
- **Linux:** use the `.AppImage`, `.deb` or `.rpm`.

## Shortcuts

These are the defaults; change any of them in Keyboard Shortcuts (⌘/).

| Action | Keys (⌘ on macOS, Ctrl elsewhere) |
| --- | --- |
| New, open, save, save as | ⌘N, ⌘O, ⌘S, ⌘⇧S |
| Bold, italic, code, strikethrough | ⌘B, ⌘I, ⌘E, ⌘⇧X |
| Math, link | ⌘⇧M, ⌘K |
| Add a note; save it and keep writing | ⌘⌥F, then Enter (Shift+Enter for a new line, Esc to cancel) |
| Heading 1 to 6 | ⌘1 … ⌘6 |
| Insert a block (heading, list, table, math, callout…) | / at the start of a line |
| Next or previous table cell | Tab, Shift+Tab |
| Add a table column right or left; delete it | ⌘⌥→, ⌘⌥←; ⌘⌥⌫ |
| Keyboard shortcuts | ⌘/ |
| Source view | ⌘⌥/ |
| Customize | ⌘, |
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

- `src/editor/`: Markdown and live preview
- `src/modules/`: the module API and the built-in modules
- `src/shortcuts/`: the Keyboard Shortcuts panel and the keys users chose
- `src/outline/`: the outline at the right edge
- `src/settings/`: saved settings, looks and the Customize panel
- `src/files/`: line endings and byte-order marks
- `src/document.ts`: the open file and unsaved changes
- `src-tauri/`: desktop shell and file writing

## Writing a module

Every feature is a module that adds syntax, renderers, shortcuts or settings
through one small API. Start with [docs/extensions.md](docs/extensions.md).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Report security problems as described
in [SECURITY.md](SECURITY.md).

## Roadmap

1. Foundation and writing (done, first pass)
2. Extension API, with math as the first module (done, first pass)
3. Notes as footnotes with a Notecard (done, first pass)
4. Visual customization (done, first pass)
5. Embeds: images, code, linked documents, PDFs (done, first pass)
6. Public release (done, as pre-releases; the apps are not signed yet)
7. Tables, callouts, code blocks and a slash menu (done, first pass)

## License

MIT
