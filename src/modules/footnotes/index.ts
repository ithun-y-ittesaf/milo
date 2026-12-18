import type { MiloModule } from '../api';
import { renderICard } from './icard';
import { backToText, findByLabel, insertNote, labelOf, numberOf } from './notes';
import './style.css';
import { footnoteSyntax } from './syntax';

/**
 * Notes attached to words, stored as standard Markdown footnotes so other apps
 * show them too. In Milo a note is a superscript number, counted in reading
 * order, that opens a card on hover, and the
 * note's own text stays out of the way until you edit it.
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
      render: renderICard,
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
    { id: 'delay', label: 'Hover delay', type: 'number', default: 0, min: 0, max: 1000, step: 50, unit: 'ms' },
  ],
  keys: [
    { key: 'Mod-Alt-f', run: insertNote },
    { key: 'Escape', run: backToText },
  ],
};
