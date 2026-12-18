import type { RenderContext } from '../api';
import { findByLabel, noteText } from './notes';

const CLOSE_DELAY = 200;

/** The superscript number that stands for a footnote, and the card it opens. */
export function renderICard(content: string, icon: HTMLElement, context: RenderContext): () => void {
  const [number, label] = content.split(' ');
  icon.className = 'milo-note';
  icon.setAttribute('aria-label', `Note ${number}`);
  const digits = document.createElement('span');
  digits.className = 'milo-note-number';
  digits.textContent = number;
  icon.append(digits);

  let card: HTMLElement | null = null;
  let stopContent: (() => void) | null = null;
  let closeTimer: ReturnType<typeof setTimeout> | undefined;
  let openTimer: ReturnType<typeof setTimeout> | undefined;
  const byClick = () => context.setting('notes.open') === 'click';

  const outside = (event: MouseEvent) => {
    const target = event.target as Node;
    if (!card?.contains(target) && !icon.contains(target)) close();
  };
  const close = () => {
    clearTimeout(closeTimer);
    clearTimeout(openTimer);
    stopContent?.();
    card?.remove();
    card = stopContent = null;
    document.removeEventListener('scroll', close, true);
    document.removeEventListener('mousedown', outside, true);
  };
  const closeSoon = () => {
    clearTimeout(openTimer);
    if (byClick()) return;
    clearTimeout(closeTimer);
    closeTimer = setTimeout(close, CLOSE_DELAY);
  };

  const open = () => {
    clearTimeout(closeTimer);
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
    card.addEventListener('mouseenter', () => clearTimeout(closeTimer));
    card.addEventListener('mouseleave', closeSoon);
    document.body.append(card);
    place(card, icon.getBoundingClientRect());
    document.addEventListener('scroll', close, true);
    document.addEventListener('mousedown', outside, true);
  };

  icon.addEventListener('mouseenter', () => {
    if (byClick()) return;
    clearTimeout(closeTimer);
    if (card) return;
    clearTimeout(openTimer);
    openTimer = setTimeout(open, Number(context.setting('notes.delay')) || 0);
  });
  icon.addEventListener('mouseleave', closeSoon);
  icon.addEventListener('mousedown', (event) => {
    if (!byClick()) return close();
    // In click mode a click opens the card instead of showing the source.
    event.preventDefault();
    event.stopImmediatePropagation();
    if (card) close();
    else open();
  });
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
