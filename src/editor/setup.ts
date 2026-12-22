import { defaultKeymap, history, historyKeymap, indentWithTab, redo, undo } from '@codemirror/commands';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { syntaxHighlighting, HighlightStyle } from '@codemirror/language';
import { languages } from '@codemirror/language-data';
import { highlightSelectionMatches, openSearchPanel, searchKeymap } from '@codemirror/search';
import { Compartment, EditorState, type Extension, Prec } from '@codemirror/state';
import { drawSelection, EditorView, keymap, placeholder } from '@codemirror/view';
import { classHighlighter, tags } from '@lezer/highlight';
import type { MarkdownConfig } from '@lezer/markdown';
import { closeFence, insertLink, toggleHeading, toggleWrap } from './commands';
import { livePreview } from './live-preview';
import { renderers } from './rendered';
import { coreCommands, slashCommands } from './slash';
import type { MiloModule, ModuleKey } from '../modules/api';
import { builtinModules } from '../modules';
import { combine } from '../modules/registry';
import { isMac } from '../shortcuts/keys';

export const previewMode = new Compartment();
/** The configurable keys, replaced when the user changes a shortcut. */
export const shortcutKeys = new Compartment();

const highlight = HighlightStyle.define([
  { tag: [tags.processingInstruction, tags.url, tags.meta], color: 'var(--muted)' },
]);

export const markdownWith = (syntax: MarkdownConfig[]) => markdown({ base: markdownLanguage, extensions: syntax, codeLanguages: languages });

/** Formatting keys; the labelled ones are listed in Keyboard Shortcuts and can be changed there. */
export const formattingKeys: ModuleKey[] = [
  { id: 'format.bold', key: 'Mod-b', run: toggleWrap('**'), label: 'Bold' },
  { id: 'format.italic', key: 'Mod-i', run: toggleWrap('*'), label: 'Italic' },
  { id: 'format.code', key: 'Mod-e', run: toggleWrap('`'), label: 'Inline code' },
  { id: 'format.strikethrough', key: 'Mod-Shift-x', run: toggleWrap('~~'), label: 'Strikethrough' },
  { id: 'format.link', key: 'Mod-k', run: insertLink, label: 'Link' },
  ...[1, 2, 3, 4, 5, 6].map((level) => ({
    id: `format.heading-${level}`,
    key: `Mod-${level}`,
    run: toggleHeading(level),
    label: `Heading ${level}`,
  })),
  { key: 'Enter', run: closeFence },
];

export const editKeys: ModuleKey[] = [
  { id: 'edit.undo', key: 'Mod-z', run: undo, preventDefault: true, label: 'Undo' },
  { id: 'edit.redo', key: isMac ? 'Mod-Shift-z' : 'Mod-y', run: redo, preventDefault: true, label: 'Redo' },
  { id: 'edit.find', key: 'Mod-f', run: openSearchPanel, scope: 'editor search-panel', label: 'Find' },
];
const own = new Set(editKeys.map((k) => k.run));
/** CodeMirror's own keys, without the ones above: those must stop working once changed. */
const standardKeys = [...searchKeymap, ...historyKeymap, ...defaultKeymap].filter((k) => !k.key || !own.has(k.run));

/** The browser undoes on ⌘Z by itself, so keys taken off Undo have to be stopped. */
const silence = ({ key }: ModuleKey): ModuleKey => ({ key, run: () => true });

/** Binds keys, each on the keys the user chose. An empty choice leaves it off. */
export function bindKeys(keys: readonly ModuleKey[], keyFor?: (id: string) => string): Extension {
  return Prec.high(
    keymap.of(
      keys.flatMap((binding) => {
        if (!binding.id || !keyFor) return [binding];
        const key = keyFor(binding.id);
        return key ? [{ ...binding, key }] : [];
      }).concat(keyFor ? keys.filter((k) => k.id && k.preventDefault && keyFor(k.id) !== k.key).map(silence) : []),
    ),
  );
}

export function editorState(
  doc: string,
  preview: boolean,
  extra: Extension[],
  modules: readonly MiloModule[] = builtinModules,
  bound?: Extension,
): EditorState {
  const { syntax, renderers: drawn, keys, commands } = combine(modules);
  return EditorState.create({
    doc,
    extensions: [
      history(),
      drawSelection(),
      EditorState.allowMultipleSelections.of(true),
      EditorView.lineWrapping,
      EditorView.contentAttributes.of({ spellcheck: 'true', 'aria-label': 'Document' }),
      placeholder('Start writing…'),
      highlightSelectionMatches(),
      markdownWith(syntax),
      drawn.map((r) => renderers.of(r)),
      syntaxHighlighting(highlight),
      syntaxHighlighting(classHighlighter),
      shortcutKeys.of(bound ?? bindKeys([...formattingKeys, ...editKeys, ...keys])),
      slashCommands([...coreCommands, ...commands]),
      keymap.of([indentWithTab, ...standardKeys]),
      previewMode.of(preview ? livePreview : []),
      ...extra,
    ],
  });
}
