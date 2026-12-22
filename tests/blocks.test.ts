import { ensureSyntaxTree } from '@codemirror/language';
import { EditorSelection, EditorState, type StateCommand } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import { closeFence } from '../src/editor/commands';
import { findRendered } from '../src/editor/rendered';
import { editorState, markdownWith } from '../src/editor/setup';
import { coreCommands, matchScore } from '../src/editor/slash';
import { parseCallout } from '../src/modules/callouts';
import { closeMathBlock } from '../src/modules/math';
import { mathSyntax } from '../src/modules/math/syntax';
import { columnAt, type ColumnEdit, editColumn } from '../src/modules/tables/columns';
import { cellsOf, parseTable } from '../src/modules/tables/parse';
import { formatKey } from '../src/shortcuts/keys';

describe('tables', () => {
  it('splits rows on unescaped pipes', () => {
    expect(cellsOf('| a | b \\| c |  |').map((c) => c.text)).toEqual(['a', 'b \\| c', '']);
    expect(cellsOf('a|b').map((c) => c.text)).toEqual(['a', 'b']);
    expect(cellsOf('> | x | y |').map((c) => c.text)).toEqual(['x', 'y']);
  });
  it('reads alignment and fits rows to the header', () => {
    const table = parseTable('| a | b | c | d |\n| --- | :-- | :-: | --: |\n| 1 |\n| 1 | 2 | 3 | 4 | 5 |')!;
    expect(table.align).toEqual([null, 'left', 'center', 'right']);
    expect(table.rows.map((r) => r.map((c) => c.text))).toEqual([
      ['1', '', '', ''],
      ['1', '2', '3', '4'],
    ]);
  });
});

/** `^` marks the cursor, before and after. */
function column(marked: string, edit: ColumnEdit) {
  const at = marked.indexOf('^');
  const source = marked.replace('^', '');
  const result = editColumn(source, columnAt(source, at), edit);
  if (!result) return null;
  let text = source;
  for (const { from, to = from, insert = '' } of [...result.changes].reverse()) text = text.slice(0, from) + insert + text.slice(to);
  return text.slice(0, result.cursor) + '^' + text.slice(result.cursor);
}

describe('table columns', () => {
  const table = '| a | b |\n| :-- | --- |\n| 1^ | 2 |';
  it('adds one beside the cursor and leaves the rest alone', () => {
    expect(column(table, 'right')).toBe('| a | ^ | b |\n| :-- | --- | --- |\n| 1 |  | 2 |');
    expect(column(table, 'left')).toBe('| ^ | a | b |\n| --- | :-- | --- |\n|  | 1 | 2 |');
  });
  it('deletes the one at the cursor, but not the last one', () => {
    expect(column(table, 'delete')).toBe('| b^ |\n| --- |\n| 2 |');
    expect(column('| a | b^ |\n| - | - |\n| 1 | 2 |', 'delete')).toBe('| a^ |\n| - |\n| 1 |');
    expect(column('| a^ |\n| - |', 'delete')).toBeNull();
  });
  it('handles missing outer pipes, short rows and quotes', () => {
    const sources = ['a | b^\n--- | ---\n1 | 2\nx', '> | a | b^ |\n> | - | - |\n> | 1 |', '^a | b\n--- | ---\n1 | 2\nx'];
    for (const source of sources)
      for (const edit of ['left', 'right', 'delete'] as const) {
        const text = column(source, edit)!.replace('^', '');
        const lines = text.split('\n');
        const width = edit === 'delete' ? 1 : 3;
        expect(cellsOf(lines[0]), text).toHaveLength(width);
        expect(cellsOf(lines[1]), text).toHaveLength(width);
        expect(drawn(text.replace(/^> /gm, '')), text).toEqual(['Table']);
      }
  });
});

describe('callouts', () => {
  it('reads GitHub and Obsidian callouts, and leaves other quotes alone', () => {
    expect(parseCallout('> [!NOTE]\n> body')).toEqual({ type: 'note', fold: '', title: '', body: 'body' });
    expect(parseCallout('> [!tip]- Fold me\n> a\n>\n> b')).toEqual({ type: 'tip', fold: '-', title: 'Fold me', body: 'a\n\nb' });
    expect(parseCallout('> just a quote')).toBeNull();
  });
});

function drawn(doc: string) {
  const state = editorState(doc, true, []);
  ensureSyntaxTree(state, doc.length, 5000);
  return findRendered(state.update({}).state).map((r) => r.renderer.node);
}

describe('block renderers', () => {
  it('draws tables, and only quotes that are callouts', () => {
    expect(drawn('| a |\n| - |\n| 1 |')).toEqual(['Table']);
    expect(drawn('> [!note]\n> hi\n\n> plain')).toEqual(['Blockquote']);
  });
});

/** `|` marks the cursor. */
function run(command: StateCommand, marked: string, extensions = [markdownWith([mathSyntax])]) {
  const at = marked.indexOf('|');
  let state = EditorState.create({ doc: marked.replace('|', ''), selection: EditorSelection.cursor(at), extensions });
  ensureSyntaxTree(state, state.doc.length, 5000);
  const handled = command({ state, dispatch: (tr) => (state = tr.state) });
  const text = state.doc.toString();
  const head = state.selection.main.head;
  return handled ? text.slice(0, head) + '|' + text.slice(head) : null;
}

describe('closing blocks on Enter', () => {
  it('closes a new fence or $$, with the cursor inside', () => {
    expect(run(closeFence, 'a\n\n```ts|')).toBe('a\n\n```ts\n|\n```');
    expect(run(closeMathBlock, '$$|')).toBe('$$\n|\n$$');
    expect(run(closeMathBlock, 'text\n$$|\nmore')).toBe('text\n$$\n|\n$$\nmore');
  });
  it('leaves closed blocks and closing marks alone', () => {
    expect(run(closeFence, '```|\ncode\n```')).toBeNull();
    expect(run(closeFence, '```\ncode\n```|')).toBeNull();
    expect(run(closeMathBlock, '$$\nx\n$$|')).toBeNull();
    expect(run(closeMathBlock, '$$|\nx\n$$')).toBeNull();
  });
});

describe('slash commands', () => {
  const table = { label: 'Table', keywords: 'grid columns' };
  it('matches the label first, then keywords, by the start of a word', () => {
    expect(matchScore(table, 'tab')).toBeGreaterThan(matchScore(table, 'grid'));
    expect(matchScore(table, 'grid')).toBeGreaterThan(0);
    expect(matchScore(table, 'able')).toBe(0);
    expect(matchScore({ label: 'Callout: Warning' }, 'warn')).toBeGreaterThan(0);
  });
  it('has a command for each common Markdown block', () => {
    const labels = coreCommands.map((c) => c.label);
    for (const block of ['Heading 1', 'Bullet list', 'Numbered list', 'Task list', 'Quote', 'Code block', 'Divider'])
      expect(labels).toContain(block);
  });
});

describe('keyboard shortcuts', () => {
  it('shows keys the way each system writes them', () => {
    expect(formatKey('Mod-Shift-s', true)).toBe('⇧⌘S');
    expect(formatKey('Mod-Alt-/', true)).toBe('⌥⌘/');
    expect(formatKey('Mod-Shift-s', false)).toBe('Ctrl+Shift+S');
    expect(formatKey('Shift-Tab', false)).toBe('Shift+Tab');
  });
});
