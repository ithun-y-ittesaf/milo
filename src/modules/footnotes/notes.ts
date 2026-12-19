import { type Change, type DocumentNode, nodesIn, type StateCommand } from '../api';

export { nodesIn };

/** Footnote labels match regardless of case, as in GitHub. */
export function labelOf(source: string): string {
  return rawLabelOf(source).toLowerCase();
}

/** The label as written, so rewriting a note keeps its case. */
export const rawLabelOf = (source: string) => /^\[\^([^\]]+)\]/.exec(source)?.[1] ?? '';

/** The note's text, without its label and indentation. */
export function noteText(source: string): string {
  const [first, ...rest] = source.replace(/^\[\^[^\]]+\]:/, '').split('\n');
  return [first.trim(), ...rest.map((line) => line.replace(/^(?: {1,4}|\t)/, ''))].join('\n').trim();
}

/** A note's Markdown: later lines are indented so they stay part of the note. */
export function formatNote(label: string, text: string): string {
  const lines = text.replace(/\r\n?/g, '\n').trim().split('\n');
  return `[^${label}]: ${lines.map((line, i) => (i === 0 || line.trim() === '' ? line.trimEnd() : `    ${line}`)).join('\n')}`;
}

export const findByLabel = (nodes: DocumentNode[], label: string) => nodes.find((n) => labelOf(n.source) === label);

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

type Read = (from: number, to: number) => string;

/** Removes a marker, and its note's text unless another marker still uses it. */
export function noteRemoval(reference: DocumentNode, references: DocumentNode[], notes: DocumentNode[], read: Read): Change[] {
  const label = labelOf(reference.source);
  const changes: Change[] = [{ from: reference.from, to: reference.to }];
  const shared = references.some((r) => r.from !== reference.from && labelOf(r.source) === label);
  const note = findByLabel(notes, label);
  if (note && !shared) {
    // Take the blank lines above along, so no gap is left behind.
    let from = note.from - /\s*$/.exec(read(note.from - 200, note.from))![0].length;
    let to = note.to;
    if (from === 0) to += /^\s*/.exec(read(to, to + 200))![0].length;
    changes.push({ from, to });
  }
  return changes;
}

/** The note just added, so its marker can open the Notecard for writing. */
let pending: string | null = null;

export function takePending(label: string): boolean {
  if (pending !== label) return false;
  pending = null;
  return true;
}

export const pendingLabel = () => pending;

/**
 * Adds `[^n]` after the cursor and an empty note, leaving the cursor after the
 * marker. The note's text goes with the others at the end, in the order the
 * markers appear, so the file reads well in other apps.
 */
export const insertNote: StateCommand = ({ state, dispatch }) => {
  const references = nodesIn(state, 'FootnoteReference');
  const notes = nodesIn(state, 'FootnoteDefinition');
  const used = new Set([...references, ...notes].map((n) => labelOf(n.source)));
  let n = 1;
  while (used.has(String(n))) n++;
  const marker = `[^${n}]`;
  const at = state.selection.main.to;

  const next = references.find((r) => r.from >= at && findByLabel(notes, labelOf(r.source)));
  const nextNote = next && findByLabel(notes, labelOf(next.source));
  let note: Change;
  if (nextNote && nextNote.from > at) {
    note = { from: state.doc.lineAt(nextNote.from).from, insert: `[^${n}]: \n\n` };
  } else {
    const end = state.doc.length;
    const tail = state.sliceDoc(Math.max(0, end - 2), end);
    const gap = end === 0 ? '' : tail.endsWith('\n\n') ? '' : tail.endsWith('\n') ? '\n' : '\n\n';
    note = { from: end, insert: `${gap}[^${n}]: ` };
  }
  pending = String(n);
  dispatch(
    state.update({
      changes: [{ from: at, insert: marker }, note],
      selection: { anchor: at + marker.length },
      scrollIntoView: true,
      userEvent: 'input',
    }),
  );
  return true;
};

/** From inside a note's text, goes back to just after its marker. */
export const backToText: StateCommand = ({ state, dispatch }) => {
  const head = state.selection.main.head;
  const note = nodesIn(state, 'FootnoteDefinition').find((d) => d.from <= head && head <= d.to);
  if (!note) return false;
  const reference = findByLabel(nodesIn(state, 'FootnoteReference'), labelOf(note.source));
  if (!reference) return false;
  dispatch(state.update({ selection: { anchor: reference.to }, scrollIntoView: true }));
  return true;
};

/** Enter at the end of a note's text goes back to the text, as in the Notecard. */
export const enterLeavesNote: StateCommand = (target) => {
  const head = target.state.selection.main;
  if (!head.empty) return false;
  const note = nodesIn(target.state, 'FootnoteDefinition').find((d) => d.to === head.head);
  return note ? backToText(target) : false;
};

/** Backspace after a marker, or Delete before one, removes the whole note. */
export function deleteNote(direction: 'backward' | 'forward'): StateCommand {
  return ({ state, dispatch }) => {
    const cursor = state.selection.main;
    if (!cursor.empty) return false;
    const references = nodesIn(state, 'FootnoteReference');
    const notes = nodesIn(state, 'FootnoteDefinition');
    const reference = references.find((r) => (direction === 'backward' ? r.to : r.from) === cursor.head);
    if (!reference || !findByLabel(notes, labelOf(reference.source))) return false;
    const changes = noteRemoval(reference, references, notes, (a, b) => state.sliceDoc(Math.max(0, a), b));
    dispatch(state.update({ changes, scrollIntoView: true, userEvent: 'delete' }));
    return true;
  };
}
