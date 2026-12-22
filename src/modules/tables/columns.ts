import type { Change } from '../api';
import { type Cell, cellsOf } from './parse';

export type ColumnEdit = 'left' | 'right' | 'delete';

interface Row {
  /** Where the line starts in the table's source. */
  start: number;
  text: string;
  cells: Cell[];
}

function rowsOf(source: string): Row[] {
  let start = 0;
  return source.split('\n').map((text) => {
    const row = { start, text, cells: cellsOf(text) };
    start += text.length + 1;
    return row;
  });
}

/** Which column a position in the table's source is in. */
export function columnAt(source: string, pos: number): number {
  const rows = rowsOf(source);
  const row = rows.find((r) => pos <= r.start + r.text.length) ?? rows[rows.length - 1];
  const past = row.cells.filter((c) => pos - row.start > c.end).length;
  return Math.min(past, row.cells.length - 1, rows[0].cells.length - 1);
}

/**
 * Adds a column beside another one, or deletes it, touching nothing else in
 * the table. `cursor` is where the cursor goes, counted after the change: the
 * new column's header, or the header beside the deleted one. Null if there is
 * nothing to do, such as deleting the only column.
 */
export function editColumn(source: string, column: number, edit: ColumnEdit): { changes: Change[]; cursor: number } | null {
  const rows = rowsOf(source);
  const header = rows[0];
  if (!header.cells[column] || (edit === 'delete' && header.cells.length < 2)) return null;
  const changes: Change[] = [];
  let cursor = 0;

  rows.forEach(({ start, text, cells }, line) => {
    const cell = cells[column];
    // A row may be shorter than the header; its missing cells stay missing.
    if (!cell) return;
    const opened = text[cell.start - 1] === '|';
    const closed = text[cell.end] === '|';
    const blank = line === 1 ? ' --- ' : '  ';

    if (edit === 'delete') {
      const to = closed && opened ? cell.end + 1 : cell.end;
      // What remains must still read as a table row: never blank, and a lone
      // column's dashes need a pipe after them.
      changes.push({ from: start + cell.start, to: start + to, insert: opened || closed ? '' : '|' });
      if (line === 1 && column === 0 && cells.length === 2 && text[cells[1].end] !== '|')
        changes.push({ from: start + cells[1].end, insert: ' |' });
      if (line === 0) {
        const next = cells[column + 1];
        const beside = next ?? cells[column - 1];
        const end = beside.from + beside.text.length;
        cursor = next ? end - (to - cell.start) : end;
      }
      return;
    }
    const right = edit === 'right';
    const at = right ? (closed ? cell.end + 1 : cell.end) : cell.start;
    // Without a pipe on that side, the new cell brings its own.
    const insert = `${(right ? closed : opened) ? '' : '|'}${blank}|`;
    changes.push({ from: start + at, insert });
    if (line === 0) cursor = at + insert.indexOf(' ') + 1;
  });
  return { changes, cursor };
}
