import { type MiloModule, type RenderContext, type StateCommand, nodesIn } from '../api';
import { type Cell, cellsOf, parseTable } from './parse';
import './style.css';

/** A cell's Markdown, drawn inline: a lone paragraph is unwrapped. */
function fill(cell: HTMLElement, text: string, context: RenderContext) {
  const cleanup = context.renderMarkdown(text, cell);
  const only = cell.firstElementChild;
  if (cell.childNodes.length === 1 && only?.tagName === 'P') only.replaceWith(...only.childNodes);
  return cleanup;
}

function renderTable(source: string, element: HTMLElement, context: RenderContext) {
  const table = parseTable(source);
  if (!table) {
    element.textContent = source;
    return;
  }
  element.classList.add('milo-table-wrap');
  const cleanups: (() => void)[] = [];
  const el = document.createElement('table');
  el.className = 'milo-table';

  const row = (cells: Cell[], line: number, tag: 'th' | 'td') => {
    const tr = document.createElement('tr');
    cells.forEach((cell, column) => {
      const td = document.createElement(tag);
      const align = table.align[column];
      if (align) td.dataset.align = align;
      cleanups.push(fill(td, cell.text, context));
      // A click puts the cursor at the end of that cell's text.
      td.addEventListener('mousedown', (event) => {
        if ((event.target as Element).closest('a, button, input')) return;
        const at = context.position();
        if (at === null || cell.from < 0 || context.slice(at, at + source.length) !== source) return;
        event.preventDefault();
        event.stopPropagation();
        context.moveCursor(at + table.lineStarts[line] + cell.from + cell.text.length);
      });
      tr.append(td);
    });
    return tr;
  };

  const head = document.createElement('thead');
  head.append(row(table.header, 0, 'th'));
  el.append(head);
  if (table.rows.length) {
    const body = document.createElement('tbody');
    table.rows.forEach((cells, i) => body.append(row(cells, i + 2, 'td')));
    el.append(body);
  }
  element.append(el);
  return () => cleanups.forEach((cleanup) => cleanup());
}

/**
 * Tab and Shift+Tab move between cells while editing a table's source. Tab in
 * the last cell adds a row.
 */
function moveCell(direction: 1 | -1): StateCommand {
  return ({ state, dispatch }) => {
    const range = state.selection.main;
    if (state.selection.ranges.length > 1) return false;
    const table = nodesIn(state, 'Table').find((n) => n.from <= range.head && range.head <= n.to);
    if (!table) return false;
    const first = state.doc.lineAt(table.from).number;
    const last = state.doc.lineAt(table.to).number;
    const cells: { from: number; to: number; text: string; line: number }[] = [];
    for (let n = first; n <= last; n++) {
      if (n === first + 1) continue; // the alignment row
      const line = state.doc.line(n);
      for (const cell of cellsOf(line.text))
        cells.push({ from: line.from + cell.start, to: line.from + cell.end, text: cell.text, line: n });
    }
    let current = cells.findIndex((c) => range.head >= c.from && range.head <= c.to);
    if (current < 0) current = direction > 0 ? -1 : cells.length;
    const target = cells[current + direction];
    const go = (anchor: number, head = anchor, insert?: { from: number; insert: string }) =>
      dispatch(state.update({ changes: insert, selection: { anchor, head }, scrollIntoView: true, userEvent: 'select' }));
    if (target) {
      // Selects the cell's text, so typing replaces it.
      const raw = state.sliceDoc(target.from, target.to);
      const start = target.from + raw.indexOf(target.text);
      if (target.text) go(start, start + target.text.length);
      else go(Math.min(target.from + 1, target.to));
      return true;
    }
    if (direction < 0) return true;
    const columns = cellsOf(state.doc.line(first).text).length;
    const end = state.doc.line(last).to;
    const indent = /^[ \t]*(?:>[ \t]?)*/.exec(state.doc.line(last).text)![0];
    const insert = `\n${indent}|${'  |'.repeat(columns)}`;
    go(end + 1 + indent.length + 2, undefined, { from: end, insert });
    return true;
  };
}

/**
 * Tables drawn as tables, LaTeX-style by default: centered on the page, with
 * centered columns and rules above, below and under the header. A column's
 * colons in the Markdown (`:--`, `--:`, `:-:`) choose its alignment; the
 * settings choose the rest.
 */
export const tables: MiloModule = {
  id: 'tables',
  name: 'Tables',
  renderers: [{ node: 'Table', display: 'block', cursorOffset: 2, content: (source) => source, render: renderTable }],
  keys: [
    { key: 'Tab', run: moveCell(1), label: 'Next table cell' },
    { key: 'Shift-Tab', run: moveCell(-1), label: 'Previous table cell' },
  ],
  settings: [
    {
      id: 'align',
      label: 'Columns',
      type: 'choice',
      default: 'center',
      options: [
        { value: 'center', label: 'Centered' },
        { value: 'left', label: 'Left' },
        { value: 'right', label: 'Right' },
      ],
    },
    {
      id: 'position',
      label: 'Placement',
      type: 'choice',
      default: 'center',
      options: [
        { value: 'center', label: 'Centered' },
        { value: 'left', label: 'Left' },
        { value: 'full', label: 'Full width' },
      ],
    },
    {
      id: 'lines',
      label: 'Lines',
      type: 'choice',
      default: 'rules',
      options: [
        { value: 'rules', label: 'LaTeX rules' },
        { value: 'grid', label: 'Grid' },
        { value: 'none', label: 'Header only' },
      ],
    },
  ],
  commands: [
    {
      label: 'Table',
      detail: '| a | b |',
      keywords: 'grid columns rows tabular',
      block: true,
      before: '| ',
      after: ' |  |\n| --- | --- |\n|  |  |',
    },
  ],
};
