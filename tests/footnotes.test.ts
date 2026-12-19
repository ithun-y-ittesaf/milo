import { ensureSyntaxTree } from '@codemirror/language';
import { EditorSelection, type EditorState, type StateCommand } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import { findRendered } from '../src/editor/rendered';
import { editorState } from '../src/editor/setup';
import { backToText, deleteNote, enterLeavesNote, formatNote, insertNote, noteText } from '../src/modules/footnotes/notes';

function parsed(doc: string, cursor = 0, live = true): EditorState {
  const state = editorState(doc, live, []);
  ensureSyntaxTree(state, doc.length, 5000);
  return state.update({ selection: EditorSelection.cursor(cursor) }).state;
}

const drawn = (doc: string) => findRendered(parsed(doc)).map((r) => `${r.renderer.node}:${r.content}`);

function nodes(doc: string, name: string): string[] {
  const out: string[] = [];
  ensureSyntaxTree(parsed(doc), doc.length, 5000)!.iterate({
    enter: (n) => {
      if (n.name === name) out.push(doc.slice(n.from, n.to));
    },
  });
  return out;
}

/** Runs a command in the live view, or in source view, where the note's text can be reached. */
function run(command: StateCommand, doc: string, cursor: number, live = true) {
  let state = parsed(doc, cursor, live);
  const handled = command({ state, dispatch: (tr) => (state = tr.state) });
  const text = state.doc.toString();
  const at = state.selection.main.head;
  return { handled, result: text.slice(0, at) + '|' + text.slice(at) };
}

describe('footnote syntax', () => {
  it('finds references and their notes', () => {
    expect(drawn('Word[^1] and $x$.\n\n[^1]: The note, with $y$.')).toEqual([
      'FootnoteReference:1 1',
      'InlineMath:x',
      'FootnoteDefinition:1',
      'InlineMath:y',
    ]);
  });

  it('leaves unmatched ones as plain text', () => {
    expect(drawn('Word[^1].')).toEqual([]);
    expect(drawn('[^1]: A note nothing refers to.')).toEqual([]);
  });

  it('matches labels regardless of case', () => {
    expect(drawn('a[^Note]\n\n[^note]: n')).toEqual(['FootnoteReference:1 note', 'FootnoteDefinition:note']);
  });

  it('numbers notes in reading order, reusing the number for a repeat', () => {
    expect(drawn('a[^b] c[^a] d[^b]\n\n[^a]: x\n[^b]: y').filter((d) => d.startsWith('FootnoteReference'))).toEqual([
      'FootnoteReference:1 b',
      'FootnoteReference:2 a',
      'FootnoteReference:1 b',
    ]);
  });

  it('is not mistaken for a link', () => {
    expect(nodes('[^1]: https://example.org', 'LinkReference')).toEqual([]);
    expect(nodes('[^1](https://example.org)', 'FootnoteReference')).toEqual([]);
  });

  it('continues a note on following and indented lines only', () => {
    const doc = '[^1]: one\ntwo\n\n    three\n\n# Heading\n[^2]: next\n## Stop';
    expect(nodes(doc, 'FootnoteDefinition')).toEqual(['[^1]: one\ntwo\n\n    three', '[^2]: next']);
    expect(noteText('[^1]: one\ntwo\n\n    three')).toBe('one\ntwo\n\nthree');
  });
});

describe('hiding notes', () => {
  it('hides a note and the blank lines above it until the cursor goes there', () => {
    const doc = 'Text[^1]\n\n\n[^1]: note';
    const note = findRendered(parsed(doc)).find((r) => r.renderer.node === 'FootnoteDefinition')!;
    expect(doc.slice(note.from, note.to)).toBe('\n\n[^1]: note');
  });
});

describe('note commands', () => {
  it('adds a note and leaves the cursor after its marker', () => {
    expect(run(insertNote, 'Hello', 5).result).toBe('Hello[^1]|\n\n[^1]: ');
    expect(run(insertNote, 'A[^1] B\n\n[^1]: x\n', 7).result).toBe('A[^1] B[^2]|\n\n[^1]: x\n\n[^2]: ');
  });

  it('keeps notes at the end in the order their markers appear', () => {
    expect(run(insertNote, 'A B[^1]\n\n[^1]: x', 1).result).toBe('A[^2]| B[^1]\n\n[^2]: \n\n[^1]: x');
  });

  it('goes back to the marker from inside a note', () => {
    expect(run(backToText, 'A[^1] B\n\n[^1]: note', 18, false).result).toBe('A[^1]| B\n\n[^1]: note');
    expect(run(backToText, 'A[^1] B\n\n[^1]: note', 3, false).handled).toBe(false);
    expect(run(enterLeavesNote, 'A[^1] B\n\n[^1]: note', 19, false).result).toBe('A[^1]| B\n\n[^1]: note');
    expect(run(enterLeavesNote, 'A[^1] B\n\n[^1]: note', 16, false).handled).toBe(false);
  });

  it('deletes a note whole, keeping text another marker still uses', () => {
    expect(run(deleteNote('backward'), 'A[^1] B\n\n[^1]: note', 5).result).toBe('A| B');
    expect(run(deleteNote('forward'), 'A[^1] B\n\n[^1]: note', 1).result).toBe('A| B');
    expect(run(deleteNote('backward'), 'A[^1] B[^1]\n\n[^1]: n', 5).result).toBe('A| B[^1]\n\n[^1]: n');
    expect(run(deleteNote('backward'), 'A[^1] B', 5).handled).toBe(false);
  });

  it('keeps the cursor off hidden note text, stepping past it, but not in source view', () => {
    const doc = 'A[^1] B\n\n[^1]: note';
    expect(run(() => false, doc, 18).result).toBe('A[^1] B|\n\n[^1]: note');
    expect(run(() => false, doc + '\n\nAfter', 18).result).toBe('A[^1] B\n\n[^1]: note\n\n|After');
    expect(run(() => false, doc, 18, false).result).toBe('A[^1] B\n\n[^1]: not|e');
  });

  it('writes notes back with continuation lines indented', () => {
    const written = formatNote('Ab', 'one\ntwo\n\nthree');
    expect(written).toBe('[^Ab]: one\n    two\n\n    three');
    expect(noteText(written)).toBe('one\ntwo\n\nthree');
    expect(nodes(`x[^ab]\n\n${written}\n\nAfter`, 'FootnoteDefinition')).toEqual([written]);
  });
});
