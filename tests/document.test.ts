import { EditorState } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import { MiloDocument } from '../src/document';
import type { Platform } from '../src/platform';

function setup(contents = 'a\r\nb\r\n') {
  let state = EditorState.create();
  const writes: { path: string; contents: string; expected: string | null }[] = [];
  const answers: boolean[] = [];
  const disk = { conflict: false };
  const platform: Platform = {
    open: async () => ({ path: '/notes/x.md', contents }),
    choosePath: async () => '/notes/new.md',
    write: async (path, text, expected) => {
      if (disk.conflict && expected !== null) return 'conflict';
      writes.push({ path, contents: text, expected });
      return 'saved';
    },
    read: async () => contents,
    readEmbed: async () => new Blob(),
    resolveEmbed: async (_d, src) => src,
    openEmbed: async () => {},
    confirm: async () => answers.shift() ?? false,
    setTitle: () => {},
    guardClose: () => {},
    onMenu: () => {},
    setMenuKeys: () => {},
  };
  const doc = new MiloDocument(
    { state: () => state, load: (text) => (state = EditorState.create({ doc: text })) },
    platform,
  );
  const type = (insert: string) => (state = state.update({ changes: { from: state.doc.length, insert } }).state);
  return { doc, type, writes, answers, disk, text: () => state.doc.toString() };
}

describe('MiloDocument', () => {
  it('tracks unsaved changes', async () => {
    const { doc, type, writes } = setup();
    await doc.open();
    expect(doc.dirty).toBe(false);
    type('c');
    expect(doc.dirty).toBe(true);
    await doc.save();
    expect(doc.dirty).toBe(false);
    expect(writes).toEqual([{ path: '/notes/x.md', contents: 'a\r\nb\r\nc', expected: 'a\r\nb\r\n' }]);
  });

  it('names the file with its folder', async () => {
    const { doc } = setup();
    expect(doc.location).toBe('Untitled');
    await doc.open();
    expect(doc.location).toBe('notes/x.md');
    for (const [path, location] of [
      ['/Users/me/Desktop/note.md', 'Desktop/note.md'],
      ['C:\\Users\\me\\Desktop\\note.md', 'Desktop\\note.md'],
      ['/note.md', 'note.md'],
      ['note.md', 'note.md'],
    ]) {
      doc.path = path;
      expect(doc.location).toBe(location);
    }
  });

  it('keeps unsaved text unless the user agrees to discard it', async () => {
    const { doc, type, answers, text } = setup();
    type('draft');
    await doc.open();
    expect(text()).toBe('draft');
    answers.push(true);
    await doc.create();
    expect(text()).toBe('');
  });

  it('does not overwrite a file changed elsewhere without permission', async () => {
    const { doc, type, writes, answers, disk } = setup();
    await doc.open();
    type('mine');
    disk.conflict = true;
    expect(await doc.save()).toBe(false);
    expect(writes).toEqual([]);
    expect(doc.dirty).toBe(true);
    answers.push(true);
    expect(await doc.save()).toBe(true);
    expect(writes).toHaveLength(1);
  });
});
