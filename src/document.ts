import type { EditorState, Text } from '@codemirror/state';
import { decode, encode, NEW_FILE, type FileFormat } from './files/format';
import type { Platform } from './platform';

export interface EditorHost {
  state(): EditorState;
  /** Replaces the whole editor content and clears undo history. */
  load(text: string): void;
}

/** The open file: where it lives, how it was encoded, and whether it changed. */
export class MiloDocument {
  path: string | null = null;
  private format: FileFormat = NEW_FILE;
  private onDisk: string | null = null;
  private saved: Text;

  constructor(
    private editor: EditorHost,
    private platform: Platform,
  ) {
    this.saved = editor.state().doc;
  }

  get name(): string {
    return this.path?.split(/[\\/]/).pop() ?? 'Untitled';
  }

  /** The file with the folder it is in, such as "Desktop/note.md". */
  get location(): string {
    return this.path && (/[^\\/]+[\\/][^\\/]+$/.exec(this.path)?.[0] ?? this.name) || this.name;
  }

  get dirty(): boolean {
    return !this.editor.state().doc.eq(this.saved);
  }

  private async mayDiscard(): Promise<boolean> {
    return !this.dirty || this.platform.confirm('Discard your unsaved changes?');
  }

  async create(): Promise<void> {
    if (!(await this.mayDiscard())) return;
    this.path = null;
    this.onDisk = null;
    this.format = NEW_FILE;
    this.editor.load('');
    this.saved = this.editor.state().doc;
  }

  async open(): Promise<void> {
    if (!(await this.mayDiscard())) return;
    const file = await this.platform.open();
    if (file) this.load(file.path, file.contents);
  }

  /** Opens a document at a known path, such as a linked note. */
  async openPath(path: string): Promise<void> {
    if (!(await this.mayDiscard())) return;
    this.load(path, await this.platform.read(path));
  }

  private load(path: string, contents: string) {
    const { text, format } = decode(contents);
    this.path = path;
    this.onDisk = contents;
    this.format = format;
    this.editor.load(text);
    this.saved = this.editor.state().doc;
  }

  /** Returns true if something was written. */
  async save(as = false): Promise<boolean> {
    let path = this.path;
    let expected = this.onDisk;
    if (as || !path) {
      path = await this.platform.choosePath(this.path ?? 'Untitled.md');
      if (!path) return false;
      if (path !== this.path) expected = null;
    }

    // Snapshot now: typing may continue while the write is in progress.
    const doc = this.editor.state().doc;
    const contents = encode(doc.toString(), this.format);

    if ((await this.platform.write(path, contents, expected)) === 'conflict') {
      const overwrite = await this.platform.confirm(
        'This file changed on disk since you opened it. Overwrite it with your version?',
      );
      if (!overwrite) return false;
      await this.platform.write(path, contents, null);
    }

    this.path = path;
    this.onDisk = contents;
    this.format = decode(contents).format;
    this.saved = doc;
    return true;
  }
}
