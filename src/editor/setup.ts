import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { syntaxHighlighting, HighlightStyle } from '@codemirror/language';
import { highlightSelectionMatches, searchKeymap } from '@codemirror/search';
import { Compartment, EditorState, type Extension, Prec } from '@codemirror/state';
import { drawSelection, EditorView, keymap, placeholder } from '@codemirror/view';
import { tags } from '@lezer/highlight';
import type { MarkdownConfig } from '@lezer/markdown';
import { insertLink, toggleHeading, toggleWrap } from './commands';
import { livePreview } from './live-preview';
import { renderers } from './rendered';
import type { MiloModule } from '../modules/api';
import { builtinModules } from '../modules';
import { combine } from '../modules/registry';

export const previewMode = new Compartment();

const highlight = HighlightStyle.define([
  { tag: [tags.processingInstruction, tags.url, tags.meta], color: 'var(--muted)' },
]);

export const markdownWith = (syntax: MarkdownConfig[]) => markdown({ base: markdownLanguage, extensions: syntax });

const formatting = keymap.of([
  { key: 'Mod-b', run: toggleWrap('**') },
  { key: 'Mod-i', run: toggleWrap('*') },
  { key: 'Mod-e', run: toggleWrap('`') },
  { key: 'Mod-Shift-x', run: toggleWrap('~~') },
  { key: 'Mod-k', run: insertLink },
  ...[1, 2, 3, 4, 5, 6].map((level) => ({ key: `Mod-${level}`, run: toggleHeading(level) })),
]);

export function editorState(
  doc: string,
  preview: boolean,
  extra: Extension[],
  modules: readonly MiloModule[] = builtinModules,
): EditorState {
  const { syntax, renderers: drawn, keys } = combine(modules);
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
      Prec.high([formatting, keymap.of(keys)]),
      keymap.of([indentWithTab, ...searchKeymap, ...historyKeymap, ...defaultKeymap]),
      previewMode.of(preview ? livePreview : []),
      ...extra,
    ],
  });
}
