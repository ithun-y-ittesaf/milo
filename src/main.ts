import { redo, undo } from '@codemirror/commands';
import { EditorView } from '@codemirror/view';
import './style.css';
import { MiloDocument } from './document';
import { livePreview } from './editor/live-preview';
import { bindKeys, editKeys, editorState, formattingKeys, previewMode, shortcutKeys } from './editor/setup';
import { createOutline } from './outline/outline';
import { formatKey } from './shortcuts/keys';
import { createShortcutsPanel, type ShortcutGroup } from './shortcuts/panel';
import { ShortcutStore } from './shortcuts/store';
import { builtinModules } from './modules';
import type { ModuleKey } from './modules/api';
import { combine } from './modules/registry';
import { createSettingsPanel } from './settings/panel';
import { builtinPresets } from './settings/presets';
import { applySettings, SettingsStore } from './settings/store';
import { embedHost, type EmbedHost, settingsChanged, settingsReader } from './editor/rendered';
import { loadPlatform } from './platform';

function localStorageOrNull(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

const modules = combine(builtinModules);
const settings = new SettingsStore(modules.settings, builtinPresets, localStorageOrNull());
applySettings(settings, document.documentElement);
settings.subscribe(() => applySettings(settings, document.documentElement));

const nameLabel = document.getElementById('name')!;
const message = document.getElementById('message')!;
const modeButton = document.getElementById('mode')!;

let preview = true;
let busy = false;
let file: MiloDocument | undefined;

const actions: Record<string, () => unknown> = {
  new: () => file!.create(),
  open: () => file!.open(),
  save: () => file!.save(),
  'save-as': () => file!.save(true),
};

/** One file operation at a time, with failures shown to the user. */
function perform(id: string): boolean {
  if (file && id in actions) attempt(actions[id]);
  return true;
}

function attempt(task: () => unknown) {
  if (busy) return;
  busy = true;
  message.textContent = '';
  Promise.resolve()
    .then(task)
    .catch((error) => {
      message.textContent = error instanceof Error ? error.message : String(error);
    })
    .finally(() => {
      busy = false;
      refresh();
      view.focus();
    });
  return true;
}

function toggleSource(): boolean {
  preview = !preview;
  view.dispatch({ effects: previewMode.reconfigure(preview ? livePreview : []) });
  modeButton.textContent = preview ? 'Live' : 'Source';
  return true;
}

/** Embedded files, kept for the open note so redrawing does not read them again. */
const embedCache = new Map<string, Promise<Blob>>();
const host: EmbedHost = {
  readFile(src) {
    if (!platform) return Promise.reject(new Error('Still starting.'));
    const document = file?.path ?? null;
    const key = `${document}\0${src}`;
    let blob = embedCache.get(key);
    if (!blob) {
      blob = platform.readEmbed(document, src);
      embedCache.set(key, blob);
      blob.catch(() => embedCache.delete(key));
      if (embedCache.size > 100) embedCache.delete(embedCache.keys().next().value!);
    }
    return blob;
  },
  openFile(src) {
    attempt(() => platform?.openEmbed(file?.path ?? null, src));
  },
  openNote(src) {
    attempt(async () => file?.openPath(await platform!.resolveEmbed(file.path, src)));
  },
};

const fileKeys: ModuleKey[] = [
  { id: 'app.new', key: 'Mod-n', run: () => perform('new'), label: 'New' },
  { id: 'app.open', key: 'Mod-o', run: () => perform('open'), label: 'Open' },
  { id: 'app.save', key: 'Mod-s', run: () => perform('save'), label: 'Save' },
  { id: 'app.save-as', key: 'Mod-Shift-s', run: () => perform('save-as'), label: 'Save as' },
];
const viewKeys: ModuleKey[] = [
  { id: 'app.shortcuts', key: 'Mod-/', run: () => (shortcuts.toggle(), true), label: 'Keyboard shortcuts' },
  { id: 'app.source', key: 'Mod-Alt-/', run: toggleSource, label: 'Source view' },
  { id: 'app.settings', key: 'Mod-,', run: () => (panel.open(), true), label: 'Customize' },
];
const allKeys = [...fileKeys, ...viewKeys, ...formattingKeys, ...editKeys, ...modules.keys];
const keys = new ShortcutStore(
  allKeys.flatMap(({ id, key, label }) => (id && key && label ? [{ id, key, label }] : [])),
  localStorageOrNull(),
);
const boundKeys = () => bindKeys(allKeys, keys.get);

const extensions = [
  settingsReader.of(settings.get),
  embedHost.of(host),
  EditorView.updateListener.of((update) => {
    if (update.docChanged) refresh();
    outline.update(update);
  }),
];

const view = new EditorView({
  state: editorState('', preview, extensions, builtinModules, boundKeys()),
  parent: document.getElementById('editor')!,
});
view.focus();
const outline = createOutline(view);

settings.subscribe(() => view.dispatch({ effects: settingsChanged.of(null) }));

const panel = createSettingsPanel(settings, () => view.focus());

/** What Keyboard Shortcuts lists: the app's own keys, then each module's labelled ones. */
function shortcutGroups(): ShortcutGroup[] {
  const group = (name: string, list: readonly ModuleKey[]): ShortcutGroup => ({
    name,
    shortcuts: list.flatMap(({ id, label }) => (id && label ? [{ id, label, key: keys.get(id) }] : [])),
  });
  return [
    group('File', fileKeys),
    group('View', viewKeys),
    group('Edit', editKeys),
    group('Formatting', formattingKeys),
    {
      name: 'Blocks',
      shortcuts: [
        { key: '/', label: 'Insert a block (at line start or after a space)' },
        { key: 'Enter', label: 'After ``` or $$: close the block' },
      ],
    },
    ...[...new Set(modules.shortcuts.map((s) => s.module))].map((name) =>
      group(name, modules.shortcuts.filter((s) => s.module === name)),
    ),
  ];
}
const shortcuts = createShortcutsPanel(shortcutGroups, keys, {
  onClose: () => view.focus(),
  // The menu would act on the keys being pressed instead of letting them be recorded.
  onRecord: (recording) => platform?.setMenuKeys(menuKeys(recording)),
});

/** Menu items are called like the app's shortcuts, without "app.". */
function menuKeys(off = false) {
  return Object.fromEntries(
    [...fileKeys, ...viewKeys].map(({ id }) => [id!.slice('app.'.length), (!off && keys.get(id!)) || null]),
  );
}

/** Puts the current keys in the menu and on the buttons of the bottom bar. */
function showKeys() {
  platform?.setMenuKeys(menuKeys());
  const hint = (button: string, text: string, id: string) => {
    const key = keys.get(id);
    document.getElementById(button)!.title = key ? `${text} (${formatKey(key)})` : text;
  };
  hint('shortcuts', 'Keyboard shortcuts', 'app.shortcuts');
  hint('customize', 'Customize', 'app.settings');
  hint('mode', 'Toggle source view', 'app.source');
}
keys.subscribe(() => {
  view.dispatch({ effects: shortcutKeys.reconfigure(boundKeys()) });
  showKeys();
});
document.getElementById('customize')!.addEventListener('click', () => panel.open());
document.getElementById('shortcuts')!.addEventListener('click', () => shortcuts.toggle());

let title = '';
let platform: Awaited<ReturnType<typeof loadPlatform>> | undefined;

function refresh() {
  if (!file || !platform) return;
  const label = (file.dirty ? '• ' : '') + file.name;
  nameLabel.textContent = (file.dirty ? '• ' : '') + file.location;
  nameLabel.title = file.path ?? '';
  if (title !== label) platform.setTitle(`${(title = label)} · Milo`);
}

modeButton.addEventListener('click', () => {
  toggleSource();
  view.focus();
});

platform = await loadPlatform();
file = new MiloDocument(
  {
    state: () => view.state,
    load: (text) => {
      embedCache.clear();
      view.setState(editorState(text, preview, extensions, builtinModules, boundKeys()));
      outline.refresh();
    },
  },
  platform,
);
// Anything typed before the platform loaded counts as unsaved.
platform.guardClose(() => file!.dirty);
platform.onMenu((id) => {
  if (id === 'undo') undo(view);
  else if (id === 'redo') redo(view);
  else if (id === 'settings') panel.open();
  else if (id === 'shortcuts') shortcuts.toggle();
  else if (id === 'source') toggleSource();
  else perform(id);
});
showKeys();
refresh();
