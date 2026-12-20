import { EditorSelection, type StateCommand } from '@codemirror/state';
import { nodesIn } from './nodes';

/** How many copies of `char` sit directly before or after a position. */
function run(text: string, char: string, from: 'start' | 'end'): number {
  let n = 0;
  while (n < text.length && text[from === 'start' ? n : text.length - 1 - n] === char) n++;
  return n;
}

/** Adds the marker around each selection, or removes it if already there. */
export function toggleWrap(marker: string): StateCommand {
  return ({ state, dispatch }) => {
    const size = marker.length;
    const change = state.changeByRange((range) => {
      const before = state.sliceDoc(Math.max(0, range.from - 3), range.from);
      const after = state.sliceDoc(range.to, range.to + 3);
      const around = Math.min(run(before, marker[0], 'end'), run(after, marker[0], 'start'));
      // "**" is bold, so a single "*" only counts when the run is odd.
      const wrapped = marker === '*' ? around % 2 === 1 : around >= size;

      if (wrapped) {
        return {
          changes: [
            { from: range.from - size, to: range.from },
            { from: range.to, to: range.to + size },
          ],
          range: EditorSelection.range(range.from - size, range.to - size),
        };
      }
      return {
        changes: [
          { from: range.from, insert: marker },
          { from: range.to, insert: marker },
        ],
        range: EditorSelection.range(range.from + size, range.to + size),
      };
    });
    dispatch(state.update(change, { scrollIntoView: true, userEvent: 'input.format' }));
    return true;
  };
}

export const insertLink: StateCommand = ({ state, dispatch }) => {
  const change = state.changeByRange((range) => {
    const label = state.sliceDoc(range.from, range.to);
    const urlStart = range.from + label.length + 3;
    return {
      changes: { from: range.from, to: range.to, insert: `[${label}](url)` },
      range: label ? EditorSelection.range(urlStart, urlStart + 3) : EditorSelection.cursor(range.from + 1),
    };
  });
  dispatch(state.update(change, { scrollIntoView: true, userEvent: 'input.format' }));
  return true;
};

/** Sets the current lines to a heading level; repeating it removes the heading. */
export function toggleHeading(level: number): StateCommand {
  return ({ state, dispatch }) => {
    const prefix = '#'.repeat(level) + ' ';
    const lines = new Set<number>();
    for (const range of state.selection.ranges) {
      const last = state.doc.lineAt(range.to).number;
      for (let n = state.doc.lineAt(range.from).number; n <= last; n++) lines.add(n);
    }
    const changes = state.changes(
      [...lines].map((n) => {
        const line = state.doc.line(n);
        const existing = /^#{1,6}[ \t]+/.exec(line.text)?.[0] ?? '';
        return { from: line.from, to: line.from + existing.length, insert: existing === prefix ? '' : prefix };
      }),
    );
    dispatch(state.update({ changes, selection: state.selection.map(changes, 1), userEvent: 'input.format' }));
    return true;
  };
}

/** Enter at the end of a lone opening fence adds the closing fence below, with the cursor between. */
export const closeFence: StateCommand = ({ state, dispatch }) => {
  const range = state.selection.main;
  if (state.selection.ranges.length > 1 || !range.empty) return false;
  const line = state.doc.lineAt(range.head);
  const fence = /^([ \t]*(?:>[ \t]?)*[ \t]*)(`{3,}|~{3,})[^`]*$/.exec(line.text);
  if (!fence || range.head !== line.to) return false;
  const block = nodesIn(state, 'FencedCode').find((n) => n.from >= line.from && n.from <= line.to);
  // A closing fence, or an opening one already closed further down: an ordinary Enter.
  if (!block) return false;
  const lines = block.source.split('\n');
  if (lines.length > 1 && /^[ \t]*(?:>[ \t]?)*[ \t]*(`{3,}|~{3,})[ \t]*$/.test(lines[lines.length - 1])) return false;
  const [, indent, marks] = fence;
  dispatch(
    state.update({
      changes: { from: range.head, insert: `\n${indent}\n${indent}${marks}` },
      selection: { anchor: range.head + 1 + indent.length },
      scrollIntoView: true,
      userEvent: 'input',
    }),
  );
  return true;
};
