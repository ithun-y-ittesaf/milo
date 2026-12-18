import type { RenderContext } from '../api';
import { fileName, isUrl, type Kind, kindOf } from './kinds';

const labels: Record<Kind, string> = { image: 'Image', audio: 'Audio', note: 'Note', code: 'Code', pdf: 'PDF', file: 'File' };

function make<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

/** Draws an embedded image, note, code file, PDF or audio file. */
export function renderEmbed(content: string, element: HTMLElement, context: RenderContext): () => void {
  const newline = content.indexOf('\n');
  const src = content.slice(0, newline);
  const alt = content.slice(newline + 1);
  const kind = kindOf(src);
  element.classList.add('milo-embed', `milo-embed-${kind}`);

  let cancelled = false;
  const urls: string[] = [];
  let stopMarkdown: (() => void) | undefined;
  const cleanup = () => {
    cancelled = true;
    urls.forEach((url) => URL.revokeObjectURL(url));
    stopMarkdown?.();
  };

  const missing = (error: unknown) => {
    if (cancelled) return;
    element.replaceChildren(
      make('span', 'milo-embed-missing', error instanceof Error ? error.message : `Can't load ${fileName(src)}.`),
    );
    context.layoutChanged();
  };

  /** A local file as a URL the page can show, or the web address itself. */
  const source = async () => {
    if (isUrl(src)) return src;
    const url = URL.createObjectURL(await context.readFile(src));
    if (cancelled) URL.revokeObjectURL(url);
    else urls.push(url);
    return url;
  };

  if (kind === 'image' || kind === 'audio') {
    const media = kind === 'image' ? make('img') : make('audio');
    if (media instanceof HTMLImageElement) media.alt = alt;
    else media.controls = true;
    media.addEventListener(kind === 'image' ? 'load' : 'loadedmetadata', () => context.layoutChanged());
    media.addEventListener('error', () => missing(new Error(`Can't show ${fileName(src)}.`)));
    source().then((url) => {
      if (cancelled) return;
      media.src = url;
      element.replaceChildren(media);
    }, missing);
    return cleanup;
  }

  // Everything else is a card: a header with the name, and for notes and code, the contents.
  const card = make('div', 'milo-embed-card');
  const header = make('header');
  const open = make('button', 'milo-embed-open', 'Open');
  open.type = 'button';
  open.addEventListener('click', () => (kind === 'note' ? context.openNote(src) : context.openFile(src)));
  header.append(make('span', 'milo-embed-kind', labels[kind]), make('span', 'milo-embed-name', alt || fileName(src)), open);
  card.append(header);
  element.replaceChildren(card);

  // A note inside an embedded note shows only its card, so notes cannot embed each other forever.
  const nested = !!element.parentElement?.closest('.milo-embed-note');
  if ((kind !== 'note' && kind !== 'code') || nested || isUrl(src)) return cleanup;

  const body = make('div', 'milo-embed-body');
  card.append(body);
  context
    .readFile(src)
    .then((blob) => blob.text())
    .then((text) => {
      if (cancelled) return;
      if (kind === 'code') body.append(make('pre', '', text));
      else stopMarkdown = context.renderMarkdown(text, body);
      context.layoutChanged();
    })
    .catch((error) => {
      if (cancelled) return;
      body.replaceChildren(make('span', 'milo-embed-missing', error instanceof Error ? error.message : String(error)));
      context.layoutChanged();
    });
  return cleanup;
}
