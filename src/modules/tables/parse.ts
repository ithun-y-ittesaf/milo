/** Reading GitHub-style Markdown tables: rows, cells and column alignment. */

export type Align = 'left' | 'center' | 'right' | null;

export interface Cell {
  /** The cell's Markdown, without the spaces around it. */
  text: string;
  /** Where the text starts, and where the cell's space between the pipes starts and ends, in the line. */
  from: number;
  start: number;
  end: number;
}

export interface Table {
  header: Cell[];
  align: Align[];
  rows: Cell[][];
  /** Where each line (header, delimiter, rows) starts in the source. */
  lineStarts: number[];
}

/** The quote markers and indentation before a row, which are not part of it. */
const lead = (line: string) => /^[ \t]*(?:>[ \t]?)*[ \t]*/.exec(line)![0].length;

/** Splits a row on its unescaped pipes. Offsets count from the start of the line. */
export function cellsOf(line: string): Cell[] {
  const cells: Cell[] = [];
  let pos = lead(line);
  let end = line.length;
  while (end > pos && /\s/.test(line[end - 1])) end--;
  if (line[pos] === '|') pos++;
  if (end > pos && line[end - 1] === '|' && line[end - 2] !== '\\') end--;
  let start = pos;
  const push = (to: number) => {
    const raw = line.slice(start, to);
    const text = raw.trim();
    const from = text ? start + raw.indexOf(text) : Math.min(start + 1, to);
    cells.push({ text, from, start, end: to });
  };
  for (let i = pos; i < end; i++) {
    if (line[i] === '\\') i++;
    else if (line[i] === '|') {
      push(i);
      start = i + 1;
    }
  }
  push(end);
  return cells;
}

function alignOf(cell: string): Align {
  const left = cell.startsWith(':');
  const right = cell.endsWith(':');
  return left && right ? 'center' : right ? 'right' : left ? 'left' : null;
}

export function parseTable(source: string): Table | null {
  const lines = source.split('\n');
  if (lines.length < 2) return null;
  const lineStarts: number[] = [];
  let offset = 0;
  for (const line of lines) {
    lineStarts.push(offset);
    offset += line.length + 1;
  }
  const header = cellsOf(lines[0]);
  const align = cellsOf(lines[1]).map((c) => alignOf(c.text));
  const columns = header.length;
  const fit = (cells: Cell[]) => {
    const row = cells.slice(0, columns);
    while (row.length < columns) row.push({ text: '', from: -1, start: -1, end: -1 });
    return row;
  };
  const rows = lines.slice(2).map((l) => fit(cellsOf(l)));
  while (align.length < columns) align.push(null);
  return { header, align: align.slice(0, columns), rows, lineStarts };
}
