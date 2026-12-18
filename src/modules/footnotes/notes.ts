import { type DocumentNode, nodesIn, type StateCommand } from '../api';

/** Footnote labels match regardless of case, as in GitHub. */
export function labelOf(source: string): string {
  return (/^\[\^([^\]]+)\]/.exec(source)?.[1] ?? '').toLowerCase();
}

/** The note's text, without its label and indentation. */
export function noteText(source: string): string {
  const [first, ...rest] = source.replace(/^\[\^[^\]]+\]:/, '').split('\n');
  return [first.trim(), ...rest.map((line) => line.replace(/^(?: {1,4}|\t)/, ''))].join('\n').trim();
}

/** Notes are numbered in the order they are first referenced, as GitHub does. */
export function numberOf(label: string, references: DocumentNode[]): number {
  const seen: string[] = [];
  for (const reference of references) {
    const current = labelOf(reference.source);
    if (!seen.includes(current)) seen.push(current);
    if (current === label) return seen.length;
  }
  return seen.length + 1;
}

export const findByLabel = (nodes: DocumentNode[], label: string) => nodes.find((n) => labelOf(n.source) === label);

/** Adds `[^n]` after the cursor and an empty note at the end, then puts the cursor in it. */
export const insertNote: StateCommand = ({ state, dispatch }) => {
  const used = new Set(
    [...nodesIn(state, 'FootnoteReference'), ...nodesIn(state, 'FootnoteDefinition')].map((n) => labelOf(n.source)),
  );
  let n = 1;
  while (used.has(String(n))) n++;
  const reference = `[^${n}]`;
  const at = state.selection.main.to;
  const end = state.doc.length;
  const tail = state.sliceDoc(Math.max(0, end - 2), end);
  const gap = end === 0 ? '' : tail.endsWith('\n\n') ? '' : tail.endsWith('\n') ? '\n' : '\n\n';
  const definition = `${gap}[^${n}]: `;
  dispatch(
    state.update({
      changes: [
        { from: at, insert: reference },
        { from: end, insert: definition },
      ],
      selection: { anchor: end + reference.length + definition.length },
      scrollIntoView: true,
      userEvent: 'input',
    }),
  );
  return true;
};

/** From inside a note, goes back to where it is referenced. */
export const backToText: StateCommand = ({ state, dispatch }) => {
  const head = state.selection.main.head;
  const note = nodesIn(state, 'FootnoteDefinition').find((d) => d.from <= head && head <= d.to);
  if (!note) return false;
  const reference = findByLabel(nodesIn(state, 'FootnoteReference'), labelOf(note.source));
  if (!reference) return false;
  dispatch(state.update({ selection: { anchor: reference.to }, scrollIntoView: true }));
  return true;
};
