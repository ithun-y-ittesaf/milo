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
  confirm(message: string): Promise<boolean>;
  setTitle(title: string): void;
  guardClose(isDirty: () => boolean): void;
  onMenu(handler: (id: string) => void): void;
}

export async function loadPlatform(): Promise<Platform> {
  return '__TAURI_INTERNALS__' in window ? (await import('./platform-tauri')).tauri : browser;
}

/** Used for development and tests: opening uploads a file, saving downloads one. */
const browser: Platform = {
  open: () =>
    new Promise((resolve, reject) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.md,.markdown,.txt';
      input.onchange = async () => {
        const file = input.files?.[0];
        if (!file) return resolve(null);
        try {
          const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
          resolve({ path: file.name, contents: decoder.decode(await file.arrayBuffer()) });
        } catch {
          reject(new Error('This file is not UTF-8 text.'));
        }
      };
      input.oncancel = () => resolve(null);
      input.click();
    }),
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
};
