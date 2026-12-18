import type { MarkdownConfig } from '../api';

const OPEN = 91; // [
const CARET = 94; // ^
const CLOSE = 93; // ]

const definitionStart = /^\[\^([^\]\s]+)\]:/;
/** A line that starts a new block ends a footnote, as in GitHub. */
const newBlock = /^(?:\[\^[^\]\s]+\]:|#{1,6}(?:\s|$)|>|[-*+](?:\s|$)|\d{1,9}[.)](?:\s|$)|```|~~~|\$\$)/;
const indented = /^(?: {4}|\t)/;

/** `word[^label]` and `[^label]: the note`, as GitHub writes footnotes. */
export const footnoteSyntax: MarkdownConfig = {
  defineNodes: ['FootnoteReference', 'FootnoteDefinition'],
  parseInline: [
    {
      name: 'FootnoteReference',
      before: 'Link',
      parse(cx, next, pos) {
        if (next !== OPEN || cx.char(pos + 1) !== CARET) return -1;
        let end = pos + 2;
        for (; end < cx.end; end++) {
          const c = cx.char(end);
          if (c === CLOSE) break;
          if (c === OPEN || c <= 32) return -1;
        }
        if (end === pos + 2 || end >= cx.end || cx.char(end + 1) === 40 /* ( */) return -1;
        return cx.addElement(cx.elt('FootnoteReference', pos, end + 1));
      },
    },
  ],
  parseBlock: [
    {
      name: 'FootnoteDefinition',
      before: 'LinkReference',
      parse(cx, line) {
        if (line.indent >= 4) return false;
        const marker = definitionStart.exec(line.text.slice(line.pos));
        if (!marker) return false;
        const from = cx.lineStart + line.pos;
        const noteStart = from + marker[0].length;
        let note = line.text.slice(line.pos + marker[0].length);
        let to = cx.lineStart + line.text.trimEnd().length;
        let afterBlank = false;

        while (cx.nextLine()) {
          if ((line as unknown as { depth: number }).depth < cx.depth) break;
          const rest = line.text.slice(line.pos);
          if (rest.trim() === '') {
            // A blank line continues the note only if an indented line follows.
            if (!indented.test(cx.peekLine())) break;
            afterBlank = true;
          } else if (!indented.test(line.text) && (afterBlank || newBlock.test(rest))) {
            break;
          }
          note += '\n' + line.text;
          if (rest.trim() !== '') to = cx.lineStart + line.text.trimEnd().length;
        }
        note = note.slice(0, to - noteStart);
        cx.addElement(cx.elt('FootnoteDefinition', from, to, cx.parser.parseInline(note, noteStart)));
        return true;
      },
    },
  ],
};
