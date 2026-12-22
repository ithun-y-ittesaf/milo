import { formatKey, isKey, keyOf, refusal } from './keys';
import './panel.css';
import type { ShortcutStore } from './store';

export interface Shortcut {
  /** Set if the user can change it. */
  id?: string;
  /** In CodeMirror's notation, such as "Mod-Shift-s". Empty if it has none. */
  key: string;
  label: string;
}

export interface ShortcutGroup {
  name: string;
  shortcuts: Shortcut[];
}

interface Handlers {
  onClose(): void;
  /** Called when the panel starts and stops listening for new keys. */
  onRecord(recording: boolean): void;
}

const HINT = 'Click a shortcut to change it.';

function button(text: string, className: string, onClick: () => void) {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = className;
  el.textContent = text;
  el.addEventListener('click', onClick);
  return el;
}

/** Keyboard Shortcuts, opened with ⌘/. Lists every labelled shortcut, grouped, and changes them. */
export function createShortcutsPanel(groups: () => ShortcutGroup[], store: ShortcutStore, handlers: Handlers) {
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
  header.append(title, search, button('Done', 'milo-button', () => dialog.close()));

  const list = document.createElement('div');
  list.className = 'milo-shortcuts-list';

  const footer = document.createElement('footer');
  const status = document.createElement('span');
  status.setAttribute('role', 'status');
  const takeOver = button('', 'milo-button', () => {});
  const resetAll = button('Reset all', 'milo-button', () => {
    store.resetAll();
    say();
    draw();
  });
  footer.append(status, takeOver, resetAll);
  dialog.append(header, list, footer);

  let recording: string | null = null;

  /** Shows a message, with a button that acts on it if there is something to do. */
  function say(text = HINT, action?: { label: string; run(): void }) {
    status.textContent = text;
    takeOver.hidden = !action;
    takeOver.textContent = action?.label ?? '';
    takeOver.onclick = action?.run ?? null;
  }

  function record(id: string | null) {
    const was = recording;
    recording = id;
    if (!!was !== !!id) handlers.onRecord(!!id);
    if (id) say('Press the new keys. Esc cancels, ⌫ removes the shortcut.');
    draw();
    // Drawing replaced the button that had the focus.
    const row = id ?? was;
    if (row) list.querySelector<HTMLElement>(`[data-shortcut="${row}"]`)?.focus();
  }

  function assign(id: string, key: string) {
    store.set(id, key);
    say();
    record(null);
  }

  function pressed(event: KeyboardEvent) {
    const id = recording!;
    event.preventDefault();
    event.stopPropagation();
    if (event.repeat) return;
    const key = keyOf(event);
    if (!key) return;
    if (key === 'Escape') {
      say();
      return record(null);
    }
    if (key === 'Backspace' || key === 'Delete') return assign(id, '');
    const problem = refusal(key);
    if (problem) return say(problem);
    const other = store.usedBy(key, id);
    if (!other) return assign(id, key);
    record(null);
    say(`${formatKey(key)} is used by “${other.label}”.`, { label: 'Use it here', run: () => assign(id, key) });
  }

  function draw() {
    const query = search.value.trim().toLowerCase();
    list.replaceChildren();
    resetAll.hidden = !store.anyChanged;
    for (const group of groups()) {
      const shown = group.shortcuts.filter(
        (s) => !query || `${group.name} ${s.label} ${s.key && formatKey(s.key)}`.toLowerCase().includes(query),
      );
      if (!shown.length) continue;
      const section = document.createElement('section');
      const name = document.createElement('h3');
      name.textContent = group.name;
      const table = document.createElement('dl');
      for (const { id, key, label: text } of shown) {
        const label = document.createElement('dt');
        label.textContent = text;
        const keys = document.createElement('dd');
        if (id) {
          if (store.isChanged(id)) {
            const reset = button('Reset', 'milo-shortcuts-reset', () => {
              store.reset(id);
              say();
              draw();
            });
            reset.setAttribute('aria-label', `Reset ${text}`);
            keys.append(reset);
          }
          const listening = recording === id;
          const change = button(listening ? 'Press keys…' : key ? formatKey(key) : 'None', 'milo-key', () => record(id));
          change.dataset.shortcut = id;
          change.classList.toggle('milo-key-listening', listening);
          change.classList.toggle('milo-key-none', !key && !listening);
          change.setAttribute('aria-label', `${text}: ${listening ? 'press the new keys' : key ? formatKey(key) : 'no shortcut'}`);
          keys.append(change);
        } else {
          keys.append(Object.assign(document.createElement('kbd'), { className: 'milo-key', textContent: formatKey(key) }));
        }
        table.append(label, keys);
      }
      section.append(name, table);
      list.append(section);
    }
    if (!list.childElementCount) list.textContent = 'No shortcut matches.';
  }
  search.addEventListener('input', draw);

  dialog.addEventListener(
    'keydown',
    (event) => {
      if (recording) return pressed(event);
      if (isKey(event, store.get('app.shortcuts'))) {
        event.preventDefault();
        dialog.close();
      }
    },
    true,
  );
  // Escape while recording cancels that, not the panel.
  dialog.addEventListener('cancel', (event) => {
    if (recording) event.preventDefault();
  });
  dialog.addEventListener(
    'mousedown',
    (event) => {
      if (!recording || (event.target as HTMLElement).dataset?.shortcut === recording) return;
      // Redraw after the click, so it still lands on what was pressed.
      const id = recording;
      setTimeout(() => {
        if (recording !== id) return;
        say();
        record(null);
      });
    },
    true,
  );
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => {
    if (recording) record(null);
    handlers.onClose();
  });
  document.body.append(dialog);

  return {
    toggle() {
      if (dialog.open) return dialog.close();
      search.value = '';
      say();
      draw();
      dialog.showModal();
      search.focus();
    },
  };
}
