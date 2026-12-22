/** Everything that differs between the desktop app and a plain browser tab. */
export interface OpenedFile {
  path: string;
  contents: string;
}

export interface Platform {
  open(): Promise<OpenedFile | null>;
  /** Asks where to save. Returns null if cancelled. */
  choosePath(suggested: string): Promise<string | null>;
  /**
   * Writes the file. When `expected` is given and the file on disk no longer
   * matches it, nothing is written and the result is "conflict".
   */
  write(path: string, contents: string, expected: string | null): Promise<'saved' | 'conflict'>;
  /** Reads a document by path. */
  read(path: string): Promise<string>;
  /** Reads a file a note embeds, relative to the note at `document`. */
  readEmbed(document: string | null, src: string): Promise<Blob>;
  /** Where an embedded file is, as a path `read` accepts. */
  resolveEmbed(document: string | null, src: string): Promise<string>;
  /** Opens an embedded file in its default app. */
  openEmbed(document: string | null, src: string): Promise<void>;
  confirm(message: string): Promise<boolean>;
  setTitle(title: string): void;
  guardClose(isDirty: () => boolean): void;
  onMenu(handler: (id: string) => void): void;
  /** Shows these keys in the app menu, by menu item id. Null takes an item's keys away. */
  setMenuKeys(keys: Record<string, string | null>): void;
}

const types: Record<string, string> = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp',
  avif: 'image/avif', bmp: 'image/bmp', svg: 'image/svg+xml', pdf: 'application/pdf',
  mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', ogg: 'audio/ogg', flac: 'audio/flac', aac: 'audio/aac',
};

/** The media type for a file name, so images and audio play from a Blob. */
export const typeOf = (name: string) => types[name.split('.').pop()?.toLowerCase() ?? ''] ?? '';

const baseName = (path: string) => {
  let name = path.split(/[\\/]/).pop() ?? path;
  try {
    name = decodeURIComponent(name);
  } catch {
    // Keep the name as written.
  }
  return name;
};

export async function loadPlatform(): Promise<Platform> {
  return '__TAURI_INTERNALS__' in window ? (await import('./platform-tauri')).tauri : browser;
}

/** Files picked in the browser, by name, so a note can embed the others picked with it. */
const picked = new Map<string, File>();

async function readText(file: File): Promise<string> {
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(await file.arrayBuffer());
  } catch {
    throw new Error('This file is not UTF-8 text.');
  }
}

function pickedFile(src: string): File {
  const file = picked.get(baseName(src));
  if (!file) throw new Error(`Can't find ${src}.`);
  return file;
}

/**
 * Used for development and tests. Opening uploads files: the first note is
 * opened, and the rest are available to embed. Saving downloads the note.
 */
const browser: Platform = {
  open: () =>
    new Promise((resolve, reject) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.multiple = true;
      input.onchange = async () => {
        const files = [...(input.files ?? [])];
        for (const file of files) picked.set(file.name, file);
        const note = files.find((f) => /\.(md|markdown|txt)$/i.test(f.name)) ?? files[0];
        if (!note) return resolve(null);
        readText(note).then((contents) => resolve({ path: note.name, contents }), reject);
      };
      input.oncancel = () => resolve(null);
      input.click();
    }),
  read: async (path) => readText(pickedFile(path)),
  readEmbed: async (_document, src) => {
    const file = pickedFile(src);
    return new Blob([file], { type: typeOf(file.name) || file.type });
  },
  resolveEmbed: async (_document, src) => pickedFile(src).name,
  openEmbed: async () => {
    throw new Error('Opening files in other apps needs the desktop app.');
  },
  choosePath: async (suggested) => suggested,
  write: async (path, contents) => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([contents], { type: 'text/markdown' }));
    link.download = path;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    return 'saved';
  },
  confirm: async (message) => window.confirm(message),
  setTitle: (title) => {
    document.title = title;
  },
  guardClose: (isDirty) =>
    window.addEventListener('beforeunload', (event) => {
      if (isDirty()) event.preventDefault();
    }),
  onMenu: () => {},
  setMenuKeys: () => {},
};
