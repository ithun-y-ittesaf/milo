import { redo, undo } from '@codemirror/commands';
import { EditorView, keymap } from '@codemirror/view';
import { Prec } from '@codemirror/state';
import './style.css';
import { MiloDocument } from './document';
import { livePreview } from './editor/live-preview';
import { editorState, formattingKeys, previewMode } from './editor/setup';
import { createShortcutsPanel, type ShortcutGroup } from './shortcuts/panel';
import { builtinModules } from './modules';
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

const extensions = [
  Prec.high(
    keymap.of([
      { key: 'Mod-n', run: () => perform('new') },
      { key: 'Mod-o', run: () => perform('open') },
      { key: 'Mod-s', run: () => perform('save') },
      { key: 'Mod-Shift-s', run: () => perform('save-as') },
      { key: 'Mod-/', run: () => (shortcuts.toggle(), true) },
      { key: 'Mod-Alt-/', run: toggleSource },
      { key: 'Mod-,', run: () => (panel.open(), true) },
    ]),
  ),
  settingsReader.of(settings.get),
  embedHost.of(host),
  EditorView.updateListener.of((update) => {
    if (update.docChanged) refresh();
  }),
];

const view = new EditorView({
  state: editorState('', preview, extensions),
  parent: document.getElementById('editor')!,
});
view.focus();

settings.subscribe(() => view.dispatch({ effects: settingsChanged.of(null) }));

const panel = createSettingsPanel(settings, () => view.focus());

/** What Keyboard Shortcuts lists: the app's own keys, then each module's labelled ones. */
function shortcutGroups(): ShortcutGroup[] {
  const byModule = new Map<string, ShortcutGroup>();
  for (const { module, key, label } of modules.shortcuts) {
    if (!byModule.has(module)) byModule.set(module, { name: module, shortcuts: [] });
    byModule.get(module)!.shortcuts.push({ key, label });
  }
  const formatting = formattingKeys.flatMap((k) =>
    !k.label || !k.key || /^Mod-[2-6]$/.test(k.key)
      ? []
      : [k.key === 'Mod-1' ? { key: k.key, to: 'Mod-6', label: 'Heading 1 to 6' } : { key: k.key, label: k.label }],
  );
  return [
    {
      name: 'File',
      shortcuts: [
        { key: 'Mod-n', label: 'New' },
        { key: 'Mod-o', label: 'Open' },
        { key: 'Mod-s', label: 'Save' },
        { key: 'Mod-Shift-s', label: 'Save as' },
      ],
    },
    {
      name: 'View',
      shortcuts: [
        { key: 'Mod-/', label: 'Keyboard shortcuts' },
        { key: 'Mod-Alt-/', label: 'Source view' },
        { key: 'Mod-,', label: 'Customize' },
      ],
    },
    {
      name: 'Edit',
      shortcuts: [
        { key: 'Mod-z', label: 'Undo' },
        { key: 'Mod-Shift-z', label: 'Redo' },
        { key: 'Mod-f', label: 'Find' },
      ],
    },
    { name: 'Formatting', shortcuts: formatting },
    {
      name: 'Blocks',
      shortcuts: [
        { key: '/', label: 'Insert a block (at line start or after a space)' },
        { key: 'Enter', label: 'After ``` or $$: close the block' },
      ],
    },
    ...byModule.values(),
  ];
}
const shortcuts = createShortcutsPanel(shortcutGroups, () => view.focus());
document.getElementById('customize')!.addEventListener('click', () => panel.open());
document.getElementById('shortcuts')!.addEventListener('click', () => shortcuts.toggle());

let title = '';
let platform: Awaited<ReturnType<typeof loadPlatform>> | undefined;

function refresh() {
  if (!file || !platform) return;
  const label = (file.dirty ? '• ' : '') + file.name;
  nameLabel.textContent = label;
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
      view.setState(editorState(text, preview, extensions));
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
refresh();
