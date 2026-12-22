import { syntaxTree } from '@codemirror/language';
import { EditorView, type ViewUpdate } from '@codemirror/view';
import { barsFor, type Heading, headingsIn } from './headings';
import './outline.css';

/** The last index that passes, or -1. */
function lastIndex<T>(items: readonly T[], test: (item: T) => boolean): number {
  let i = items.length - 1;
  while (i >= 0 && !test(items[i])) i--;
  return i;
}

const MAX_BARS = 36;

/**
 * The outline at the right edge: a bar for each heading, shorter the deeper it
 * is, with the current section marked. Pointing at it, or pressing it, opens
 * the list of headings; picking one goes there.
 */
export function createOutline(view: EditorView) {
  const nav = document.createElement('nav');
  nav.className = 'milo-outline';
  nav.setAttribute('aria-label', 'Outline');
  nav.hidden = true;
  const rail = document.createElement('button');
  rail.type = 'button';
  rail.className = 'milo-outline-rail';
  rail.setAttribute('aria-label', 'Show the outline');
  rail.setAttribute('aria-expanded', 'false');
  const list = document.createElement('div');
  list.className = 'milo-outline-list';
  list.hidden = true;
  nav.append(rail, list);
  view.dom.parentElement!.append(nav);

  let headings: Heading[] = [];
  let bars: number[] = [];
  let current = -1;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let frame = 0;
  let closing: ReturnType<typeof setTimeout> | undefined;

  /** The section being written in, or the one at the top once the cursor is scrolled away. */
  function findCurrent(): number {
    const page = view.scrollDOM.getBoundingClientRect();
    const { head } = view.state.selection.main;
    const y = view.lineBlockAt(head).top + view.documentTop;
    const onScreen = y >= page.top && y <= page.bottom;
    const pos = onScreen ? head : view.lineBlockAtHeight(page.top + 80 - view.documentTop).from;
    return lastIndex(headings, (h) => h.from <= pos);
  }

  function mark() {
    // Clear of the scrollbar, where the system gives it room of its own.
    nav.style.right = `${8 + view.scrollDOM.offsetWidth - view.scrollDOM.clientWidth}px`;
    current = headings.length ? findCurrent() : -1;
    const bar = lastIndex(bars, (i) => i <= current);
    [...rail.children].forEach((el, i) => el.classList.toggle('milo-outline-current', i === bar));
    [...list.children].forEach((el, i) => {
      if (i === current) el.setAttribute('aria-current', 'location');
      else el.removeAttribute('aria-current');
    });
  }

  function drawList() {
    list.replaceChildren(
      ...headings.map((heading, i) => {
        const item = document.createElement('button');
        item.type = 'button';
        item.textContent = heading.text;
        item.title = heading.text;
        item.style.setProperty('--depth', String(heading.depth));
        item.addEventListener('click', () => go(i));
        return item;
      }),
    );
  }

  function refresh() {
    clearTimeout(timer);
    timer = undefined;
    const next = headingsIn(view.state);
    const same = next.length === headings.length && next.every((h, i) => h.text === headings[i].text && h.depth === headings[i].depth);
    headings = next;
    nav.hidden = !headings.length;
    if (!headings.length) close();
    if (!same) {
      bars = barsFor(headings, MAX_BARS);
      rail.replaceChildren(
        ...bars.map((i) => {
          const bar = document.createElement('span');
          bar.style.setProperty('--depth', String(headings[i].depth));
          return bar;
        }),
      );
      if (!list.hidden) drawList();
    }
    mark();
  }

  function open() {
    clearTimeout(closing);
    if (!list.hidden) return;
    if (timer) refresh();
    if (!headings.length) return;
    drawList();
    list.hidden = false;
    rail.setAttribute('aria-expanded', 'true');
    mark();
    (list.children[current] as HTMLElement | undefined)?.scrollIntoView({ block: 'center' });
  }

  function close() {
    clearTimeout(closing);
    list.hidden = true;
    rail.setAttribute('aria-expanded', 'false');
  }

  function go(index: number) {
    // Typing may have moved it since the list was drawn.
    if (timer) refresh();
    const heading = headings[index];
    if (!heading) return;
    view.dispatch({
      selection: { anchor: heading.to },
      effects: EditorView.scrollIntoView(heading.from, { y: 'start', yMargin: 32 }),
    });
    close();
    view.focus();
  }

  nav.addEventListener('mouseenter', open);
  nav.addEventListener('mouseleave', () => {
    if (!list.contains(document.activeElement)) closing = setTimeout(close, 180);
  });
  rail.addEventListener('click', () => {
    open();
    (list.children[Math.max(current, 0)] as HTMLElement | undefined)?.focus();
  });
  nav.addEventListener('focusout', (event) => {
    if (!nav.contains(event.relatedTarget as Node | null) && !nav.matches(':hover')) close();
  });
  nav.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      close();
      view.focus();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const at = [...list.children].indexOf(document.activeElement!);
      if (at < 0) return;
      event.preventDefault();
      (list.children[at + (event.key === 'ArrowDown' ? 1 : -1)] as HTMLElement | undefined)?.focus();
    }
  });

  const markSoon = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(mark);
  };
  view.scrollDOM.addEventListener('scroll', markSoon, { passive: true });

  return {
    /** For when the whole document is replaced. */
    refresh,
    /** Follows the editor, a moment behind so typing stays quick. */
    update(update: ViewUpdate) {
      if (update.docChanged || syntaxTree(update.startState) !== syntaxTree(update.state)) {
        clearTimeout(timer);
        timer = setTimeout(refresh, 150);
      } else if (update.selectionSet || update.geometryChanged) markSoon();
    },
  };
}
