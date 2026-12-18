import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { ask, open, save } from '@tauri-apps/plugin-dialog';
import type { Platform } from './platform';

const filters = [{ name: 'Markdown', extensions: ['md', 'markdown', 'txt'] }];
const confirm = (message: string) => ask(message, { title: 'Milo', kind: 'warning' });

export const tauri: Platform = {
  async open() {
    const path = await open({ filters, multiple: false, directory: false });
    if (!path) return null;
    return { path, contents: await invoke<string>('read_document', { path }) };
  },
  choosePath: (suggested) => save({ filters, defaultPath: suggested }),
  write: (path, contents, expected) => invoke('write_document', { path, contents, expected }),
  confirm,
  setTitle(title) {
    void getCurrentWindow().setTitle(title);
  },
  guardClose(isDirty) {
    void getCurrentWindow().onCloseRequested(async (event) => {
      if (isDirty() && !(await confirm('Close without saving your changes?'))) event.preventDefault();
    });
  },
  onMenu(handler) {
    void listen<string>('menu', (event) => handler(event.payload));
  },
};
