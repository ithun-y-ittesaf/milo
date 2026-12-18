/**
 * The editor works on text with "\n" line breaks. This module remembers how the
 * file was written on disk so that saving never changes bytes you did not edit.
 */
export interface FileFormat {
  bom: boolean;
  lines: string[];
  /** endings[i] follows lines[i]; the last one is always "". */
  endings: string[];
}

export const NEW_FILE: FileFormat = { bom: false, lines: [''], endings: [''] };

const BOM = '\uFEFF';

export function decode(raw: string): { text: string; format: FileFormat } {
  const bom = raw.startsWith(BOM);
  const parts = (bom ? raw.slice(1) : raw).split(/(\r\n|\r|\n)/);
  const lines: string[] = [];
  const endings: string[] = [];
  for (let i = 0; i < parts.length; i += 2) {
    lines.push(parts[i]);
    endings.push(parts[i + 1] ?? '');
  }
  return { text: lines.join('\n'), format: { bom, lines, endings } };
}

function dominantEnding(endings: string[]): string {
  const counts = new Map<string, number>();
  for (const e of endings) if (e) counts.set(e, (counts.get(e) ?? 0) + 1);
  let best = '\n';
  let max = 0;
  for (const [ending, count] of counts) if (count > max) [best, max] = [ending, count];
  return best;
}

export function encode(text: string, format: FileFormat): string {
  const next = text.split('\n');
  const old = format.lines;
  const shortest = Math.min(next.length, old.length);

  // Unchanged lines at the start and end keep their own line endings.
  let head = 0;
  while (head < shortest && next[head] === old[head]) head++;
  let tail = 0;
  while (tail < shortest - head && next[next.length - 1 - tail] === old[old.length - 1 - tail]) tail++;

  const fallback = dominantEnding(format.endings);
  let out = format.bom ? BOM : '';
  for (let i = 0; i < next.length; i++) {
    out += next[i];
    if (i === next.length - 1) break;
    let ending = '';
    if (i < head) ending = format.endings[i];
    else if (i >= next.length - tail) ending = format.endings[old.length - (next.length - i)];
    else if (i < old.length - tail) ending = format.endings[i];
    out += ending || fallback;
  }
  return out;
}
