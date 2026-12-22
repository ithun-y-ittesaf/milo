# Writing a Milo module

Every feature beyond plain Markdown is a module: math, notes, embeds and even
the appearance options. A module is one folder in `src/modules/` that imports
only from `src/modules/api.ts` and from itself. You do not need to know how the
editor works inside.

A module can do five things, all optional:

| Field | What it does |
| --- | --- |
| `syntax` | Teaches the Markdown parser new syntax. |
| `renderers` | Draws that syntax (or existing syntax) in place of its source. |
| `keys` | Adds keyboard shortcuts. |
| `settings` | Adds options to the Customize panel. |
| `commands` | Adds entries to the slash menu. |

## A complete example

This module shows `++Ctrl++` as a key cap. It ships with Milo, switched off, in
`src/modules/_example/index.ts`; copy that folder to start your own.

```ts
import type { MiloModule } from '../api';

/** Shows `++Ctrl++` as a key cap. Not enabled: a template for new modules. */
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
  settings: [
    {
      id: 'style',
      label: 'Key style',
      type: 'choice',
      default: 'outline',
      options: [
        { value: 'outline', label: 'Outline' },
        { value: 'filled', label: 'Filled' },
      ],
    },
  ],
};
```

To switch a module on, add it to the list in `src/modules/index.ts`. Removing
it from that list removes the feature and nothing else.

## Principles

- **The Markdown text is the document.** Renderers only change how text is
  drawn. They never edit the document while drawing.
- **Behaviour and presentation stay separate.** Put looks in CSS that follows
  your settings, so users can restyle without code.
- **Show the source where the cursor is.** Milo does this for you: a rendering
  is replaced by its source while the cursor is inside it.
- **Fail small.** If your renderer throws, Milo shows the source text and
  carries on. Do not catch errors only to hide them.
- **Stay portable.** Prefer syntax other Markdown apps already understand.

## Syntax

`syntax` takes [Lezer Markdown extensions](https://github.com/lezer-parser/markdown#extension).
Define node names with `defineNodes`, then add inline parsers (`parseInline`)
or block parsers (`parseBlock`). Use `before` or `after` to order your parser
against built-in ones such as `Link`, `Escape` or `FencedCode`.

See `src/modules/math/syntax.ts` (inline and block math) and
`src/modules/footnotes/syntax.ts` (footnote references and definitions).

## Renderers

```ts
interface Renderer {
  node: string;
  display: 'inline' | 'block' | 'hidden';
  content(source: string, context: DocumentContext): string | null;
  cursorOffset: number;
  atomic?: boolean;
  preview?: boolean;
  keepHidden?(setting): boolean;
  render(content: string, element: HTMLElement, context: RenderContext): void | (() => void);
}
```

- `node`: the syntax node to draw. One renderer per node name.
- `display`:
  - `inline` sits in the line, like math in a sentence.
  - `block` takes over whole lines when the node fills them. While the cursor
    is inside, the source shows with the rendering underneath.
  - `hidden` removes whole lines from view, and the blank lines above them,
    until the cursor goes there. Footnote text uses this.
- `content` turns the node's source into what you need to draw. Return
  `null` to leave the source alone. Milo redraws only when this string changes,
  so include everything your drawing depends on.
- `cursorOffset`: where a click on the rendering puts the cursor, counted from
  the start of the node.
- `atomic`: edited through the rendering, not as text. The source never
  shows in the live view, arrow keys step over it, deleting removes it whole,
  and clicks go to your rendering. Notes use this.
- `preview`: what shows while the cursor is inside. A `block` rendering shows
  under its source, in a box, unless this is `false` (callouts use `false`:
  their source reads well as it is). An `inline` rendering floats under its
  source only if this is `true` (math uses it, so you see the result as you
  type).
- `keepHidden`: for `hidden` blocks. Return true to keep the source hidden
  even where the cursor goes: the cursor steps around it and typing never runs
  into it. It is asked again when settings change. Note text uses this.
- `render` fills `element`. Return a function to clean up timers, listeners
  or object URLs when the element is removed.

Clicks on buttons, links, inputs and media inside a rendering work normally.
Any other click moves the cursor into the source.

### The context

`content` receives a `DocumentContext`; `render` receives a `RenderContext`:

| Method | Use |
| --- | --- |
| `nodes(name)` | Every node with this name in the document, with `from`, `to` and `source`. |
| `slice(from, to)` | The document's text between two positions. |
| `setting(key)` | A setting's current value, such as `'notes.open'`. Read it when you need it. |
| `renderMarkdown(text, element)` | Draws Markdown, with every module's renderers, into an element. Returns a cleanup. |
| `moveCursor(pos)` | Moves the cursor, which shows the source there. |
| `edit(changes, cursor?)` | Changes the document as one undoable step, in answer to the user. Never call it while drawing. |
| `position()` | Where the node this rendering draws starts in the document. |
| `readFile(src)` | Reads a file next to the note, as a `Blob`. Only some file types are allowed. |
| `openFile(src)` | Opens a file in its default app. |
| `openNote(src)` | Opens a note in Milo. |
| `layoutChanged()` | Call after content loads and changes size. |

## Keys

`keys` takes [CodeMirror key bindings](https://codemirror.net/docs/ref/#view.KeyBinding).
Use `Mod` for Cmd on macOS and Ctrl elsewhere. A command receives
`{ state, dispatch }`; return `true` if it handled the key, so other bindings
can run when it did not. `api.ts` exports `toggleWrap` for wrapping the
selection and `nodesIn(state, name)` for finding nodes.

Give a binding a `label` and an `id` and it is listed in Keyboard Shortcuts
(⌘/) under your module's name, where users can change its keys. `key` is the
default. Choices are saved under the `id`, so keep it the same:

```ts
keys: [{ id: 'inline', key: 'Mod-Shift-m', run: toggleWrap('$'), label: 'Inline math' }],
```

## Slash commands

`commands` adds entries to the menu that opens when you type `/` at the start
of a line or after a space. Picking one replaces what was typed with `before`
and `after`, with the cursor between them, or calls `run(view)` instead.

```ts
interface SlashCommand {
  label: string;
  detail?: string; // a hint, such as the syntax it writes
  keywords?: string; // other words that find it
  block?: boolean; // starts on its own line, apart from a paragraph above
  before?: string;
  after?: string;
  run?(view: EditorView): void;
}
```

```ts
commands: [
  { label: 'Math block', detail: '$$ … $$', keywords: 'equation', block: true, before: '$$\n', after: '\n$$' },
],
```

## Settings

```ts
interface Setting {
  id: string;
  label: string;
  type: 'choice' | 'color' | 'number';
  default: string | number;
  options?: { value: string; label: string }[]; // choice
  swatches?: string[]; // color; '' means the theme's color
  min?: number; max?: number; step?: number; unit?: string; // number
}
```

Settings appear in the Customize panel under your module's `name`, and are
saved with looks (presets). Each value reaches the page in two ways:

- the attribute `data-<module>-<id>` on `<html>`, for every type;
- the CSS variable `--<module>-<id>`, for colors and numbers, with the unit.

So the example's setting can be styled without any JavaScript:

```css
:root[data-kbd-style='filled'] kbd { background: var(--wash); }
```

Theme colors are CSS variables: `--paper`, `--ink`, `--muted`, `--line`,
`--wash`, `--accent` and `--font-text`. Use them so your module follows
light, dark and the user's accent.

## Testing a module

- Unit tests in `tests/` can build an editor with your module:
  `editorState(text, true, [], [...builtinModules, yourModule])`, then read
  `findRendered(state)`. See `tests/modules.test.ts`.
- Browser tests in `e2e/` check what users see. See `e2e/app.spec.ts`.
- `tests/modules.test.ts` fails if a module imports editor internals.

## Not yet possible

- Loading third-party modules while Milo runs. Modules are built into the app.
- Side panels and toolbar buttons.
- Sandboxing: a module runs with the same access as the rest of Milo's page.
