import type { MiloModule } from '../api';
import { renderICard } from './icard';
import { backToText, findByLabel, insertNote, labelOf } from './notes';
import './style.css';
import { footnoteSyntax } from './syntax';

/**
 * Notes attached to words, stored as standard Markdown footnotes so other apps
 * show them too. In Milo a note is an "i" that opens a card on hover, and the
 * note's own text stays out of the way until you edit it.
 */
export const footnotes: MiloModule = {
  id: 'footnotes',
  name: 'Notes',
  syntax: [footnoteSyntax],
  renderers: [
    {
      node: 'FootnoteReference',
      display: 'inline',
      cursorOffset: 2,
      content(source, context) {
        const label = labelOf(source);
        return findByLabel(context.nodes('FootnoteDefinition'), label) ? label : null;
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
  keys: [
    { key: 'Mod-Alt-f', run: insertNote },
    { key: 'Escape', run: backToText },
  ],
};
