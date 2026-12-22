import { syntaxTree } from '@codemirror/language';
import type { EditorState } from '@codemirror/state';
import type { SyntaxNode } from '@lezer/common';

export interface Heading {
  from: number;
  /** The end of the heading's text, where a jump puts the cursor. */
  to: number;
  text: string;
  /** How many headings it sits under. */
  depth: number;
}

/** Marks, addresses and notes, which are not part of what a heading says. */
const silent = /Mark$|^(URL|LinkTitle|FootnoteReference)$/;

function textOf(state: EditorState, node: SyntaxNode): string {
  let text = '';
  let pos = node.from;
  node.cursor().iterate((n) => {
    if (!silent.test(n.name)) return;
    text += state.sliceDoc(pos, Math.max(pos, n.from));
    pos = Math.max(pos, n.to);
    return false;
  });
  text += state.sliceDoc(pos, node.to);
  return text.replace(/\s+/g, ' ').trim() || state.sliceDoc(node.from, node.to).replace(/^#+/, '').trim() || 'Untitled';
}

/** The document's headings, nested by level: a ### right under a # is one step in. */
export function headingsIn(state: EditorState): Heading[] {
  const headings: Heading[] = [];
  const open: number[] = [];
  for (let node = syntaxTree(state).topNode.firstChild; node; node = node.nextSibling) {
    const level = /^(?:ATX|Setext)Heading(\d)$/.exec(node.name)?.[1];
    if (!level) continue;
    while (open.length && open[open.length - 1] >= +level) open.pop();
    const to = Math.min(state.doc.lineAt(node.from).to, node.to);
    headings.push({ from: node.from, to, text: textOf(state, node), depth: open.length });
    open.push(+level);
  }
  return headings;
}

/**
 * Which headings the rail draws a bar for, as indexes. A long document drops
 * its deepest levels first, then thins out evenly.
 */
export function barsFor(headings: readonly Heading[], max: number): number[] {
  let shown = headings.map((_, i) => i);
  for (let depth = 5; depth > 0 && shown.length > max; depth--) shown = shown.filter((i) => headings[i].depth < depth);
  if (shown.length <= max) return shown;
  return Array.from({ length: max }, (_, i) => shown[Math.floor((i * shown.length) / max)]);
}
