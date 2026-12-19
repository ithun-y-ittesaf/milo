import type { RenderContext } from '../api';
import { findByLabel, formatNote, noteRemoval, noteText, rawLabelOf, takePending } from './notes';

const CLOSE_DELAY = 200;

/**
 * A note's marker (its number) and its Notecard: the card that shows the note.
 * Clicking the note's text edits it in place. Enter saves and puts the cursor
 * back after the marker; Shift+Enter adds a line; Esc cancels.
 */
export function renderNotecard(content: string, marker: HTMLElement, context: RenderContext): () => void {
  const [number, label] = content.split(' ');
  marker.className = 'milo-note';
  marker.setAttribute('aria-label', `Note ${number}`);
  const digits = document.createElement('span');
  digits.className = 'milo-note-number';
  digits.textContent = number;
  marker.append(digits);

  let card: HTMLElement | null = null;
  let body: HTMLElement | null = null;
  let input: HTMLTextAreaElement | null = null;
  let isNew = false;
  let stopContent: (() => void) | null = null;
  let closeTimer: ReturnType<typeof setTimeout> | undefined;
  let openTimer: ReturnType<typeof setTimeout> | undefined;
  const byClick = () => context.setting('notes.open') === 'click';

  const references = () => context.nodes('FootnoteReference');
  const notes = () => context.nodes('FootnoteDefinition');
  const reference = () => {
    const at = context.position();
    return references().find((r) => r.from === at) ?? findByLabel(references(), label);
  };

  const outside = (event: MouseEvent) => {
    const target = event.target as Node;
    if (!card?.contains(target) && !marker.contains(target)) close();
  };

  /** Writes what was typed into the note. Leaving a note empty removes it. */
  function save(returnCursor: boolean) {
    if (!input) return;
    const text = input.value;
    input = null;
    const ref = reference();
    const note = findByLabel(notes(), label);
    if (!ref || !note) return;
    const cursor = returnCursor ? ref.to : undefined;
    if (!text.trim()) {
      context.edit(noteRemoval(ref, references(), notes(), context.slice), cursor);
    } else if (text.trim() !== noteText(note.source)) {
      const spaces = /^[ \t]*/.exec(context.slice(note.to, note.to + 200))![0].length;
      context.edit([{ from: note.from, to: note.to + spaces, insert: formatNote(rawLabelOf(note.source), text) }], cursor);
    } else if (cursor !== undefined) {
      context.moveCursor(cursor);
    }
  }

  let closing = false;
  function close(save_ = true) {
    if (closing) return;
    closing = true;
    if (save_) save(false);
    clearTimeout(closeTimer);
    clearTimeout(openTimer);
    stopContent?.();
    card?.remove();
    card = body = input = stopContent = null;
    isNew = false;
    document.removeEventListener('scroll', onScroll, true);
    document.removeEventListener('mousedown', outside, true);
    closing = false;
  }
  // Scrolling inside the card, such as a long note, keeps it open.
  const onScroll = (event: Event) => {
    if (!card?.contains(event.target as Node)) close();
  };

  const closeSoon = () => {
    clearTimeout(openTimer);
    if (byClick() || input) return;
    clearTimeout(closeTimer);
    closeTimer = setTimeout(() => close(), CLOSE_DELAY);
  };

  function showNote() {
    if (!body) return;
    stopContent?.();
    stopContent = null;
    body.replaceChildren();
    const note = findByLabel(notes(), label);
    const text = note ? noteText(note.source) : '';
    if (text) stopContent = context.renderMarkdown(text, body);
    else body.append(Object.assign(document.createElement('span'), { className: 'milo-notecard-empty', textContent: 'Empty note' }));
  }

  function open() {
    clearTimeout(closeTimer);
    if (card || !findByLabel(notes(), label)) return;
    card = document.createElement('div');
    card.className = 'milo-notecard';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-label', `Note ${number}`);
    body = document.createElement('div');
    body.className = 'milo-notecard-body';
    body.addEventListener('mousedown', (event) => {
      if (input || (event.target as Element).closest('a, button')) return;
      event.preventDefault();
      edit();
    });
    card.append(body);
    card.addEventListener('mouseenter', () => clearTimeout(closeTimer));
    card.addEventListener('mouseleave', closeSoon);
    document.body.append(card);
    showNote();
    place(card, marker.getBoundingClientRect());
    document.addEventListener('scroll', onScroll, true);
    document.addEventListener('mousedown', outside, true);
  }

  function edit() {
    open();
    if (!body || !card || input) return;
    const note = findByLabel(notes(), label);
    stopContent?.();
    stopContent = null;
    const field = document.createElement('textarea');
    field.className = 'milo-notecard-input';
    field.rows = 1;
    field.placeholder = 'Write a note';
    field.setAttribute('aria-label', `Note ${number}`);
    field.value = note ? noteText(note.source) : '';
    const fit = () => {
      field.style.height = 'auto';
      field.style.height = `${field.scrollHeight}px`;
    };
    field.addEventListener('input', fit);
    field.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
        event.preventDefault();
        save(true);
        close(false);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        const ref = reference();
        // Cancelling a note that was just added removes it.
        if (isNew && ref) context.edit(noteRemoval(ref, references(), notes(), context.slice), ref.from);
        else if (ref) context.moveCursor(ref.to);
        input = null;
        close(false);
      }
    });
    input = field;
    body.replaceChildren(field);
    fit();
    place(card, marker.getBoundingClientRect());
    field.focus();
    field.setSelectionRange(field.value.length, field.value.length);
  }

  marker.addEventListener('mouseenter', () => {
    if (byClick()) return;
    clearTimeout(closeTimer);
    if (card) return;
    clearTimeout(openTimer);
    openTimer = setTimeout(() => marker.isConnected && open(), Number(context.setting('notes.delay')) || 0);
  });
  marker.addEventListener('mouseleave', closeSoon);
  marker.addEventListener('mousedown', (event) => {
    event.preventDefault();
    event.stopImmediatePropagation();
    if (!card) open();
    else if (byClick() && !input) close();
  });

  // A note added a moment ago opens ready for writing at once, so no keystroke
  // goes astray; it moves next to its marker once the marker is on screen.
  if (takePending(label)) {
    isNew = true;
    edit();
    requestAnimationFrame(() => {
      if (card) place(card, marker.getBoundingClientRect());
    });
  }

  return () => close();
}

/** Below the marker, or above it when there is no room, and always on screen. */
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
