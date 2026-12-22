import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { ask, open, save } from '@tauri-apps/plugin-dialog';
import { type Platform, typeOf } from './platform';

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
  read: (path) => invoke<string>('read_document', { path }),
  async readEmbed(document, src) {
    const bytes = await invoke<ArrayBuffer>('read_embed', { document, src });
    return new Blob([bytes], { type: typeOf(src) });
  },
  resolveEmbed: (document, src) => invoke<string>('resolve_embed', { document, src }),
  openEmbed: (document, src) => invoke('open_embed', { document, src }),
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
  setMenuKeys(keys) {
    // "Mod-Shift-s" is "Cmd+Shift+S" to the menu, which only macOS has.
    const accelerator = (key: string | null) => key && key.replace(/-(?!$)/g, '+').replace('Mod+', 'Cmd+');
    void invoke('set_menu_keys', {
      keys: Object.fromEntries(Object.entries(keys).map(([id, key]) => [id, accelerator(key)])),
    }).catch((error) => console.error(error));
  },
};
