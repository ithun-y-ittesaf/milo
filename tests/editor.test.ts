import { ensureSyntaxTree } from '@codemirror/language';
import { EditorSelection, EditorState, type StateCommand } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import { insertLink, toggleHeading, toggleWrap } from '../src/editor/commands';
import { markdownWith } from '../src/editor/setup';
import { mathSyntax } from '../src/modules/math/syntax';

/** `|` marks the selection ends (or the cursor, when there is only one). */
function apply(command: StateCommand, marked: string): string {
  const [a, b = '', c] = marked.split('|');
  const doc = a + b + (c ?? '');
  const head = c === undefined ? a.length : a.length + b.length;
  let state = EditorState.create({ doc, selection: EditorSelection.range(a.length, head) });
  command({ state, dispatch: (tr) => (state = tr.state) });
  const { from, to } = state.selection.main;
  const text = state.doc.toString();
  return from === to
    ? text.slice(0, from) + '|' + text.slice(from)
    : text.slice(0, from) + '|' + text.slice(from, to) + '|' + text.slice(to);
}

describe('formatting shortcuts', () => {
  it('wraps and unwraps', () => {
    expect(apply(toggleWrap('**'), 'a |word| b')).toBe('a **|word|** b');
    expect(apply(toggleWrap('**'), 'a **|word|** b')).toBe('a |word| b');
  });
  it('adds italic to bold without breaking it', () => {
    expect(apply(toggleWrap('*'), '**|word|**')).toBe('***|word|***');
    expect(apply(toggleWrap('*'), '***|word|***')).toBe('**|word|**');
  });
  it('places the cursor inside an empty pair', () => {
    expect(apply(toggleWrap('$'), 'x |')).toBe('x $|$');
  });
  it('makes links and headings', () => {
    expect(apply(insertLink, '|Milo|')).toBe('[Milo](|url|)');
    expect(apply(toggleHeading(2), '# Title|')).toBe('## Title|');
    expect(apply(toggleHeading(2), '## Title|')).toBe('Title|');
  });
});

function nodes(doc: string): string[] {
  const state = EditorState.create({ doc, extensions: [markdownWith([mathSyntax])] });
  const found: string[] = [];
  ensureSyntaxTree(state, doc.length, 5000)!.iterate({
    enter: ({ name, from, to }) => {
      if (name.endsWith('Math') || name === 'Emphasis') found.push(`${name}:${doc.slice(from, to)}`);
    },
  });
  return found;
}

describe('math syntax', () => {
  it('reads inline math without treating underscores as emphasis', () => {
    expect(nodes('see $a_1 + b_2$ here')).toEqual(['InlineMath:$a_1 + b_2$']);
  });
  it('leaves prices and escaped dollars alone', () => {
    expect(nodes('from $5 to $10')).toEqual([]);
    expect(nodes('\\$x$')).toEqual([]);
    expect(nodes('`$x$`')).toEqual([]);
  });
  it('reads block math on one line or several', () => {
    expect(nodes('$$x^2$$')).toEqual(['BlockMath:$$x^2$$']);
    expect(nodes('text\n$$\na\n\nb\n$$\n*after*')).toEqual(['BlockMath:$$\na\n\nb\n$$', 'Emphasis:*after*']);
  });
  it('ends block math with its quote', () => {
    expect(nodes('> $$\n> x\n\n*after*')).toEqual(['BlockMath:$$\n> x', 'Emphasis:*after*']);
  });
});
