import type { RenderContext } from '../api';
import { findByLabel, noteText } from './notes';

const CLOSE_DELAY = 200;

/** The superscript number that stands for a footnote, and the card it opens on hover. */
export function renderICard(content: string, icon: HTMLElement, context: RenderContext): () => void {
  const [number, label] = content.split(' ');
  icon.className = 'milo-note';
  icon.textContent = number;
  icon.setAttribute('aria-label', `Note ${number}`);

  let card: HTMLElement | null = null;
  let stopContent: (() => void) | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const close = () => {
    clearTimeout(timer);
    stopContent?.();
    card?.remove();
    card = stopContent = null;
    document.removeEventListener('scroll', close, true);
  };
  const closeSoon = () => {
    clearTimeout(timer);
    timer = setTimeout(close, CLOSE_DELAY);
  };

  const open = () => {
    clearTimeout(timer);
    if (card || !icon.isConnected) return;
    const note = findByLabel(context.nodes('FootnoteDefinition'), label);
    if (!note) return;

    card = document.createElement('div');
    card.className = 'milo-icard';
    card.setAttribute('role', 'tooltip');
    const body = document.createElement('div');
    body.className = 'milo-icard-body';
    stopContent = context.renderMarkdown(noteText(note.source), body);
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'milo-icard-edit';
    edit.textContent = 'Edit note';
    edit.addEventListener('mousedown', (event) => {
      event.preventDefault();
      close();
      context.moveCursor(note.to);
    });
    card.append(body, edit);
    card.addEventListener('mouseenter', () => clearTimeout(timer));
    card.addEventListener('mouseleave', closeSoon);
    document.body.append(card);
    place(card, icon.getBoundingClientRect());
    document.addEventListener('scroll', close, true);
  };

  icon.addEventListener('mouseenter', open);
  icon.addEventListener('mouseleave', closeSoon);
  icon.addEventListener('mousedown', close);
  return close;
}

/** Below the icon, or above it when there is no room, and always on screen. */
function place(card: HTMLElement, anchor: DOMRect) {
  const margin = 8;
  const width = card.offsetWidth;
  const height = card.offsetHeight;
  const left = Math.min(Math.max(anchor.left + anchor.width / 2 - width / 2, margin), innerWidth - width - margin);
  let top = anchor.bottom + 6;
  if (top + height > innerHeight - margin) top = Math.max(margin, anchor.top - height - 6);
  card.style.left = `${left}px`;
  card.style.top = `${top}px`;
}
