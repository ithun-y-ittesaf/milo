import type { MarkdownConfig } from '@lezer/markdown';

const DOLLAR = 36;
const BACKSLASH = 92;
const isSpace = (c: number) => c === 32 || c === 9 || c === 10 || c === 13;

/** Teaches the Markdown parser `$inline$` and `$$block$$` math. */
export const mathSyntax: MarkdownConfig = {
  defineNodes: ['InlineMath', 'BlockMath'],
  parseInline: [
    {
      name: 'InlineMath',
      after: 'Escape',
      parse(cx, next, pos) {
        if (next !== DOLLAR || cx.char(pos + 1) === DOLLAR || cx.char(pos - 1) === DOLLAR) return -1;
        if (isSpace(cx.char(pos + 1))) return -1;
        for (let i = pos + 1; i < cx.end; i++) {
          const c = cx.char(i);
          if (c === BACKSLASH) i++;
          else if (c === DOLLAR) {
            // "$5 and $10" is money, not math.
            const after = cx.char(i + 1);
            if (isSpace(cx.char(i - 1)) || (after >= 48 && after <= 57)) return -1;
            return cx.addElement(cx.elt('InlineMath', pos, i + 1));
          }
        }
        return -1;
      },
    },
  ],
  parseBlock: [
    {
      name: 'BlockMath',
      before: 'FencedCode',
      endLeaf: (_cx, line) => line.text.startsWith('$$', line.pos),
      parse(cx, line) {
        if (!line.text.startsWith('$$', line.pos)) return false;
        const from = cx.lineStart + line.pos;
        const rest = line.text.slice(line.pos + 2).trimEnd();
        let to = from + 2 + rest.length;

        if (rest.endsWith('$$')) {
          cx.nextLine();
        } else if (rest.includes('$$')) {
          return false; // text follows the closing marks: leave it as a paragraph
        } else {
          while (cx.nextLine()) {
            if ((line as unknown as { depth: number }).depth < cx.depth) break;
            const text = line.text.trimEnd();
            to = cx.lineStart + text.length;
            if (text.endsWith('$$')) {
              cx.nextLine();
              break;
            }
          }
        }
        cx.addElement(cx.elt('BlockMath', from, to));
        return true;
      },
    },
  ],
};
