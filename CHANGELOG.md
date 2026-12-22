# Changelog

## 0.3.0 (2026-12-22)

- Table columns: ⌘⌥→ and ⌘⌥← add one beside the cursor, ⌘⌥⌫ deletes it, and a + strip beside the table adds one at its end.
- Every shortcut can be changed: open Keyboard Shortcuts (⌘/), click a shortcut and press the new keys. Keys already in use are only taken over if you say so.
- Outline: bars at the right edge show the note's headings and where you are. Point at them for the list, click to jump. Customize → Outline hides it.
- The bottom bar shows the folder the note is in, such as `Desktop/note.md`; point at it for the whole path.

## 0.2.0 (2026-12-20)

- Tables are drawn as tables, LaTeX-style by default: centered, centered columns, rules above, below and under the header. Colons in the Markdown (`:--`, `:-:`, `--:`) set a column's alignment; Customize → Tables changes the default alignment, placement and lines. Click a cell to edit it; Tab and Shift+Tab move between cells, and Tab in the last cell adds a row.
- Callouts: `> [!note]`, `> [!warning] Title`, `> [!tip]-` (folded) and the rest of GitHub's and Obsidian's types, drawn as colored boxes.
- Code blocks are drawn as boxes with their language and a Copy button; the fences show while the cursor is inside.
- Friendlier math: inline math shows its result under the TeX while you type it; block math is edited in a box with the result right under it; Enter after `$$` (or a code fence) adds the closing line.
- Slash menu: type `/` at the start of a line or after a space to insert headings, lists, tasks, quotes, code, tables, math, callouts, notes, images and more.
- Keyboard shortcuts: ⌘/ lists every shortcut, with a filter. Source view moves to ⌘⌥/.
- Lists, quotes, headings and code now show inside Notecards, callouts and embedded notes.

## 0.1.2 (2026-12-19)

- A note's text at the end of the file stays hidden while you write below your notes; the cursor steps around it. Customize → Note text → "Shown at the cursor" brings back the old behaviour.

## 0.1.1 (2026-12-19)

- Notes are written in their Notecard, right where you are: ⌘⌥F, type, Enter, keep writing. Click a note in its Notecard to change it.
- A note's number acts as one unit: arrows step over it and Backspace removes the note with its text.
- New notes keep the file's notes in the order they appear.

## 0.1.0 (2026-12-19)

The first version.

- Markdown with live preview: the source shows wherever the cursor is.
- Inline `$math$` and block `$$math$$`, rendered with KaTeX.
- Notes on any word as standard footnotes, shown as numbers that open a card.
- Embeds with `![](file)`: images, audio, other notes, code files and PDFs.
- Highlighted code in fenced blocks.
- Customize panel: theme, accent, font, sizes, note style, and saved looks.
- A module API, used by every feature above.
- Saving keeps every byte you did not edit, and never overwrites outside changes silently.
