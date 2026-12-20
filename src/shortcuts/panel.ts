import './panel.css';

export interface Shortcut {
  /** In CodeMirror's notation, such as "Mod-Shift-s". */
  key: string;
  label: string;
  /** The last of a run of keys, shown as "⌘1 … ⌘6". */
  to?: string;
}

export interface ShortcutGroup {
  name: string;
  shortcuts: Shortcut[];
}

const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

const macSymbols: Record<string, string> = { Mod: '⌘', Cmd: '⌘', Meta: '⌘', Ctrl: '⌃', Alt: '⌥', Shift: '⇧' };
const otherNames: Record<string, string> = { Mod: 'Ctrl', Cmd: 'Ctrl', Meta: 'Win', Ctrl: 'Ctrl', Alt: 'Alt', Shift: 'Shift' };
const keyNames: Record<string, string> = { Enter: '↵', Escape: 'Esc', ArrowUp: '↑', ArrowDown: '↓', Backspace: '⌫', Tab: 'Tab' };
const macOrder = ['Ctrl', 'Alt', 'Shift', 'Mod', 'Cmd', 'Meta'];

/** "Mod-Shift-s" as the keys to press on this system: "⌘⇧S" or "Ctrl+Shift+S". */
export function formatKey(key: string, onMac = mac): string {
  const parts = key.split(/-(?!$)/);
  const base = parts.pop()!;
  const name = keyNames[base] ?? (base.length === 1 ? base.toUpperCase() : base);
  if (onMac) {
    parts.sort((a, b) => macOrder.indexOf(a) - macOrder.indexOf(b));
    return parts.map((p) => macSymbols[p] ?? p).join('') + name;
  }
  return [...parts.map((p) => otherNames[p] ?? p), name].join('+');
}

/** Keyboard Shortcuts, opened with ⌘/. Lists every labelled shortcut, grouped. */
export function createShortcutsPanel(groups: () => ShortcutGroup[], onClose: () => void) {
  const dialog = document.createElement('dialog');
  dialog.className = 'milo-shortcuts';
  dialog.setAttribute('aria-label', 'Keyboard shortcuts');

  const header = document.createElement('header');
  const title = document.createElement('h2');
  title.textContent = 'Keyboard shortcuts';
  const search = document.createElement('input');
  search.type = 'search';
  search.placeholder = 'Filter';
  search.setAttribute('aria-label', 'Filter shortcuts');
  const done = document.createElement('button');
  done.type = 'button';
  done.className = 'milo-button';
  done.textContent = 'Done';
  done.addEventListener('click', () => dialog.close());
  header.append(title, search, done);

  const list = document.createElement('div');
  list.className = 'milo-shortcuts-list';
  dialog.append(header, list);

  const draw = () => {
    const query = search.value.trim().toLowerCase();
    list.replaceChildren();
    for (const group of groups()) {
      const shown = group.shortcuts.filter(
        (s) => !query || `${group.name} ${s.label} ${formatKey(s.key)}`.toLowerCase().includes(query),
      );
      if (!shown.length) continue;
      const section = document.createElement('section');
      const name = document.createElement('h3');
      name.textContent = group.name;
      const table = document.createElement('dl');
      for (const shortcut of shown) {
        const label = document.createElement('dt');
        label.textContent = shortcut.label;
        const keys = document.createElement('dd');
        const kbd = (key: string) => Object.assign(document.createElement('kbd'), { textContent: formatKey(key) });
        keys.append(kbd(shortcut.key));
        if (shortcut.to) keys.append(' … ', kbd(shortcut.to));
        table.append(label, keys);
      }
      section.append(name, table);
      list.append(section);
    }
    if (!list.childElementCount) list.textContent = 'No shortcut matches.';
  };
  search.addEventListener('input', draw);

  dialog.addEventListener('keydown', (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key === '/') {
      event.preventDefault();
      dialog.close();
    }
  });
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', onClose);
  document.body.append(dialog);

  return {
    toggle() {
      if (dialog.open) return dialog.close();
      search.value = '';
      draw();
      dialog.showModal();
      search.focus();
    },
  };
}
