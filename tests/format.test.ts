import { describe, expect, it } from 'vitest';
import { decode, encode, NEW_FILE } from '../src/files/format';

const roundTrip = (raw: string) => {
  const { text, format } = decode(raw);
  return encode(text, format);
};

const edit = (raw: string, change: (text: string) => string) => {
  const { text, format } = decode(raw);
  return encode(change(text), format);
};

describe('saving without edits keeps every byte', () => {
  it.each([
    '',
    'one',
    'one\n',
    'one\r\ntwo\r\n',
    'one\rtwo',
    'mixed\r\nendings\nhere\r\r\n',
    '\uFEFFwith bom\r\n',
    'trailing spaces  \n\ttabs\t\n\n\n',
    'unicode é 漢 🙂 \u2028 end',
  ])('%j', (raw) => expect(roundTrip(raw)).toBe(raw));
});

describe('editing changes only what was edited', () => {
  it('keeps CRLF on new lines', () => {
    expect(edit('a\r\nb\r\n', (t) => t.replace('a\n', 'a\nnew\n'))).toBe('a\r\nnew\r\nb\r\n');
  });
  it('keeps mixed endings around the edit', () => {
    expect(edit('a\nb\r\nc\rd', (t) => t.replace('b', 'B'))).toBe('a\nB\r\nc\rd');
  });
  it('keeps endings after a deleted line', () => {
    expect(edit('a\nb\nc\r\nd', (t) => t.replace('b\n', ''))).toBe('a\nc\r\nd');
  });
  it('appends after a file with no final newline', () => {
    expect(edit('a\r\nb', (t) => t + '\nc')).toBe('a\r\nb\r\nc');
  });
  it('keeps the BOM', () => {
    expect(edit('\uFEFFa', (t) => t + 'b')).toBe('\uFEFFab');
  });
  it('writes new files with LF', () => {
    expect(encode('a\nb', NEW_FILE)).toBe('a\nb');
  });
});
