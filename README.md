# Milo

Simple enough to just write. Flexible enough to become your own.

Milo is an open-source Markdown editor for note-taking. It is early: the writing
core works, and extensions, annotations and embeds are still to come.

## What works

- Markdown with live preview. The source shows again wherever your cursor is.
- Inline `$math$` and block `$$math$$`, rendered with KaTeX.
- Notes on any word: press ⌘⌥F, type the note, press Esc. In Milo it shows
  as a superscript number that opens a card on hover; the file stores a standard Markdown
  footnote, so GitHub and other editors show it too.
- Customize (⌘,): theme, accent color, font, text size, line width and
  spacing, how notes look and open, and saved looks. Changes apply live.
- Embeds with Markdown's image syntax, `![caption](file)`, relative to the note:
  images, audio, other notes (shown inline, with Open), code files, and PDFs
  (a card that opens them in your PDF app). Web images load from the web.
- Highlighted code in fenced blocks.
- Features built as modules: appearance, math, notes and embeds so far.
- Plain `.md` files. Lines you did not edit keep their exact bytes.

## Shortcuts

| Action | Keys (⌘ on macOS, Ctrl elsewhere) |
| --- | --- |
| New, open, save, save as | ⌘N, ⌘O, ⌘S, ⌘⇧S |
| Bold, italic, code, strikethrough | ⌘B, ⌘I, ⌘E, ⌘⇧X |
| Math, link | ⌘⇧M, ⌘K |
| Add a note, back to the text | ⌘⌥F, Esc |
| Heading 1 to 6 | ⌘1 … ⌘6 |
| Source view | ⌘/ |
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
- `src/modules/`: the module API and the built-in math and notes modules
- `src/settings/`: saved settings, looks and the Customize panel
- `src/files/`: line endings and byte-order marks
- `src/document.ts`: the open file and unsaved changes
- `src-tauri/`: desktop shell and file writing

## Writing a module

A module can add Markdown syntax, draw it, and bind keys. It imports only from
`src/modules/api.ts`. This one shows `++Ctrl++` as a key cap:

```ts
import type { MiloModule } from '../api';

export const kbd: MiloModule = {
  id: 'kbd',
  name: 'Keyboard keys',
  syntax: [
    {
      defineNodes: ['Kbd'],
      parseInline: [
        {
          name: 'Kbd',
          parse(cx, next, pos) {
            if (next !== 43 || cx.char(pos + 1) !== 43) return -1; // "++"
            const length = cx.slice(pos + 2, cx.end).indexOf('++');
            return length < 1 ? -1 : cx.addElement(cx.elt('Kbd', pos, pos + length + 4));
          },
        },
      ],
    },
  ],
  renderers: [
    {
      node: 'Kbd',
      display: 'inline',
      cursorOffset: 2,
      content: (source) => source.slice(2, -2),
      render(key, element) {
        element.append(Object.assign(document.createElement('kbd'), { textContent: key }));
      },
    },
  ],
};
```

Save it as `src/modules/kbd/index.ts` and add it to the list in
`src/modules/index.ts`. A module can also list `settings` (choices, colors, numbers). They appear in
the Customize panel automatically, and their values are available to CSS as
`data-<module>-<id>` attributes and `--<module>-<id>` variables.

Modules are compiled into the app; loading third-party
modules while it runs is not supported yet.

## Roadmap

1. Foundation and writing (done, first pass)
2. Extension API, with math as the first module (done, first pass)
3. Notes as footnotes with an i-card (done, first pass)
4. Visual customization (done, first pass)
5. Embeds: images, code, linked documents, PDFs (done, first pass)
6. Public release

## License

MIT
