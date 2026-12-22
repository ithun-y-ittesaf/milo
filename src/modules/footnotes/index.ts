import type { EditorView, MiloModule } from '../api';
import { renderNotecard } from './notecard';
import {
  backToText,
  deleteNote,
  enterLeavesNote,
  findByLabel,
  insertNote,
  labelOf,
  nodesIn,
  numberOf,
  pendingLabel,
} from './notes';
import './style.css';
import { footnoteSyntax } from './syntax';

/** Adds a note at the cursor and opens its Notecard. */
function addNote(view: EditorView) {
  insertNote(view);
  const label = pendingLabel();
  // Without the live view (source view), there is no Notecard: write the note in the text instead.
  setTimeout(() => {
    if (!label || pendingLabel() !== label) return;
    const note = findByLabel(nodesIn(view.state, 'FootnoteDefinition'), label);
    if (note) view.dispatch({ selection: { anchor: note.to }, scrollIntoView: true });
  }, 400);
  return true;
}

/**
 * Notes attached to words, stored as standard Markdown footnotes so other apps
 * show them too. In Milo a note is a superscript number, counted in reading
 * order, that opens its Notecard, and the
 * note's own text, at the end of the file, stays hidden: the cursor steps
 * around it. A setting shows it where the cursor goes instead.
 */
export const footnotes: MiloModule = {
  id: 'notes',
  name: 'Notes',
  syntax: [footnoteSyntax],
  renderers: [
    {
      node: 'FootnoteReference',
      display: 'inline',
      cursorOffset: 2,
      content(source, context) {
        const label = labelOf(source);
        if (!findByLabel(context.nodes('FootnoteDefinition'), label)) return null;
        // The number is part of the content, so it redraws when notes are reordered.
        return `${numberOf(label, context.nodes('FootnoteReference'))} ${label}`;
      },
      atomic: true,
      render: renderNotecard,
    },
    {
      // Hidden only while something refers to it; a note nobody uses stays visible.
      node: 'FootnoteDefinition',
      display: 'hidden',
      cursorOffset: 0,
      content(source, context) {
        const label = labelOf(source);
        return findByLabel(context.nodes('FootnoteReference'), label) ? label : null;
      },
      keepHidden: (setting) => setting('notes.text') !== 'cursor',
      render: () => {},
    },
  ],
  settings: [
    {
      id: 'marker',
      label: 'Marker',
      type: 'choice',
      default: 'number',
      options: [
        { value: 'number', label: '1 2 3' },
        { value: 'icon', label: 'ⓘ' },
        { value: 'dot', label: '•' },
      ],
    },
    {
      id: 'open',
      label: 'Open note',
      type: 'choice',
      default: 'hover',
      options: [
        { value: 'hover', label: 'On hover' },
        { value: 'click', label: 'On click' },
      ],
    },
    {
      id: 'text',
      label: 'Note text',
      type: 'choice',
      default: 'hidden',
      options: [
        { value: 'hidden', label: 'Hidden' },
        { value: 'cursor', label: 'Shown at the cursor' },
      ],
    },
    { id: 'delay', label: 'Hover delay', type: 'number', default: 0, min: 0, max: 1000, step: 50, unit: 'ms' },
  ],
  keys: [
    { id: 'add', key: 'Mod-Alt-f', run: addNote, label: 'Add a note (Enter saves, Esc cancels)' },
    { key: 'Escape', run: backToText },
    { key: 'Enter', run: enterLeavesNote },
    { key: 'Backspace', run: deleteNote('backward') },
    { key: 'Delete', run: deleteNote('forward') },
  ],
  commands: [{ label: 'Note', detail: '[^1]', keywords: 'footnote annotation comment', run: addNote }],
};
