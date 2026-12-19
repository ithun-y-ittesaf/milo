# Changelog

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
