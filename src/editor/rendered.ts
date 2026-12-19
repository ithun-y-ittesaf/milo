/** Draws whatever the modules' renderers describe. Knows nothing about any one of them. */
import { syntaxTree } from '@codemirror/language';
import {
  EditorSelection,
  EditorState,
  Facet,
  type Range,
  RangeSet,
  RangeValue,
  StateEffect,
  StateField,
} from '@codemirror/state';
import { Decoration, type DecorationSet, EditorView, WidgetType } from '@codemirror/view';
import type { DocumentContext, DocumentNode, RenderContext, Renderer, SettingValue } from '../modules/api';
import { renderMarkdown, safeContent, safeRender } from './markdown-dom';
import { collectNodes, nodesIn } from './nodes';

export const renderers = Facet.define<Renderer>();

type ReadSetting = (key: string) => SettingValue | undefined;
/** What the app offers renderers for files. Provided by main.ts. */
export interface EmbedHost {
  readFile(src: string): Promise<Blob>;
  openFile(src: string): void;
  openNote(src: string): void;
}

const noHost: EmbedHost = {
  readFile: () => Promise.reject(new Error('Files are not available here.')),
  openFile: () => {},
  openNote: () => {},
};

export const embedHost = Facet.define<EmbedHost, EmbedHost>({ combine: (all) => all[0] ?? noHost });

/** Where renderers read settings from. */
export const settingsReader = Facet.define<ReadSetting, ReadSetting>({ combine: (all) => all[0] ?? (() => undefined) });

/** Dispatched when settings change, so what depends on them is drawn again. */
export const settingsChanged = StateEffect.define<null>();

export const touches = (state: EditorState, from: number, to: number) =>
  state.selection.ranges.some((r) => r.from <= to && r.to >= from);

interface Rendered {
  from: number;
  to: number;
  content: string;
  renderer: Renderer;
  /** Covers whole lines, so it can be replaced by a block. */
  block: boolean;
  /**
   * For hidden blocks, the lines the cursor must stay off when the block is
   * kept hidden: the block, the blank line on either side of it, and any blank
   * lines up to the end of the document. Typing there would join the block.
   */
  guard?: { from: number; to: number };
}

interface Span {
  from: number;
  to: number;
}

function renderContext(view: EditorView, element?: HTMLElement): RenderContext {
  const context: RenderContext = {
    nodes: (name) => nodesIn(view.state, name),
    slice: (from, to) => view.state.sliceDoc(Math.max(0, from), Math.min(to, view.state.doc.length)),
    edit(changes, cursor) {
      const set = view.state.changes(changes);
      view.dispatch({
        changes: set,
        selection: cursor === undefined ? undefined : { anchor: set.mapPos(cursor, 1) },
        scrollIntoView: cursor !== undefined,
        userEvent: 'input',
      });
      if (cursor !== undefined) view.focus();
    },
    position() {
      if (!element?.isConnected) return null;
      try {
        return view.posAtDOM(element);
      } catch {
        return null;
      }
    },
    setting: (key) => view.state.facet(settingsReader)(key),
    renderMarkdown: (markdown, element) =>
      renderMarkdown(view.state, markdown, element, view.state.facet(renderers), context),
    readFile: (src) => view.state.facet(embedHost).readFile(src),
    openFile: (src) => view.state.facet(embedHost).openFile(src),
    openNote: (src) => view.state.facet(embedHost).openNote(src),
    layoutChanged: () => view.requestMeasure(),
    moveCursor(pos) {
      view.dispatch({ selection: { anchor: Math.min(pos, view.state.doc.length) }, scrollIntoView: true });
      view.focus();
    },
  };
  return context;
}

const cleanups = new WeakMap<HTMLElement, () => void>();

class RenderedWidget extends WidgetType {
  constructor(readonly item: Pick<Rendered, 'content' | 'renderer' | 'block'>) {
    super();
  }
  eq(other: RenderedWidget) {
    const a = this.item;
    const b = other.item;
    return a.renderer === b.renderer && a.content === b.content && a.block === b.block;
  }
  toDOM(view: EditorView) {
    const { content, renderer, block } = this.item;
    const el = document.createElement(block ? 'div' : 'span');
    const cleanup = safeRender(renderer, content, el, renderContext(view, el));
    if (cleanup) cleanups.set(el, cleanup);
    el.addEventListener('mousedown', (event) => {
      // Buttons, players and fields inside a rendering work as usual.
      if ((event.target as Element).closest('button, a, input, audio, video, select, textarea')) return;
      if (renderer.atomic) return;
      event.preventDefault();
      const anchor = Math.min(view.posAtDOM(el) + renderer.cursorOffset, view.state.doc.length);
      view.dispatch({ selection: { anchor } });
      view.focus();
    });
    return el;
  }
  destroy(dom: HTMLElement) {
    cleanups.get(dom)?.();
  }
  ignoreEvent() {
    return true;
  }
}

export function findRendered(state: EditorState): Rendered[] {
  const byNode = new Map(state.facet(renderers).map((r) => [r.node, r]));
  const found: Rendered[] = [];
  if (!byNode.size) return found;
  const tree = syntaxTree(state);
  const index = new Map<string, DocumentNode[]>();
  const context: DocumentContext = {
    slice: (from, to) => state.sliceDoc(Math.max(0, from), Math.min(to, state.doc.length)),
    nodes(name) {
      if (!index.has(name)) index.set(name, collectNodes(state, tree, name));
      return index.get(name)!;
    },
  };

  tree.iterate({
    enter({ name, from, to: end, node }) {
      let to = end;
      const renderer = byNode.get(name);
      if (!renderer) return;
      let source = state.sliceDoc(from, to);
      let quoted = false;
      for (let p = node.parent; p; p = p.parent) quoted ||= p.name === 'Blockquote';
      if (quoted) source = source.replace(/\n[ \t]*>[ \t]?/g, '\n');
      const content = safeContent(renderer, source, context);
      if (content === null) return;
      const first = state.doc.lineAt(from);
      const last = state.doc.lineAt(to);
      // Whole lines, give or take spaces at either end.
      const block =
        renderer.display !== 'inline' &&
        first.text.slice(0, from - first.from).trim() === '' &&
        last.text.slice(to - last.from).trim() === '';
      if (block) to = last.to;
      let start = block ? first.from : from;
      // Hidden lines take the blank lines above them along, so no gap is left.
      if (block && renderer.display === 'hidden') {
        while (start > 0) {
          const above = state.doc.lineAt(start - 1);
          if (above.text.trim() !== '') break;
          start = above.from;
        }
      }
      let guard: Span | undefined;
      if (block && renderer.display === 'hidden') {
        const gFrom = start < first.from ? state.doc.lineAt(first.from - 1).from : first.from;
        let gTo = to;
        for (let n = last.number + 1; n <= state.doc.lines; n++) {
          const below = state.doc.line(n);
          if (below.text.trim() !== '') break;
          if (n === last.number + 1 || below.to === state.doc.length) gTo = below.to;
        }
        // Blank lines below run to the end only if every one of them is blank.
        if (gTo < state.doc.length && state.sliceDoc(gTo).trim() === '') gTo = state.doc.length;
        guard = { from: gFrom, to: gTo };
      }
      found.push({ from: start, to, content, renderer, block, guard });
    },
  });
  return found;
}

class Atom extends RangeValue {}
const atom = new Atom();

interface RenderedState {
  ranges: Rendered[];
  decorations: DecorationSet;
  /** Renderings the cursor steps over and deletion removes whole. */
  atoms: RangeSet<Atom>;
  /** Lines the cursor stays off, in order and merged. */
  guards: Span[];
}

function keptHidden(state: EditorState, item: Rendered) {
  return !!item.guard && item.renderer.keepHidden?.(state.facet(settingsReader)) === true;
}

function decorate(state: EditorState, ranges: Rendered[]): RenderedState {
  const out: Range<Decoration>[] = [];
  const atoms: Range<Atom>[] = [];
  const guards: Span[] = [];
  let coveredUntil = -1;
  const head = state.selection.main.head;
  for (const item of ranges) {
    // Nodes inside one that is already drawn or hidden are skipped.
    if (item.from < coveredUntil) continue;
    const hidden = item.renderer.display === 'hidden';
    if (hidden && keptHidden(state, item)) {
      const guard = item.guard!;
      const last = guards[guards.length - 1];
      if (last && guard.from <= last.to + 1) last.to = Math.max(last.to, guard.to);
      else guards.push({ ...guard });
      // A blank line the cursor is on, above the note, stays on screen to write in.
      const from = head >= item.from && head < guard.from ? state.doc.lineAt(head).to + 1 : item.from;
      out.push(Decoration.replace({ block: true }).range(Math.min(from, item.to), item.to));
      coveredUntil = item.to;
      continue;
    }
    if (item.renderer.atomic || !touches(state, item.from, item.to)) {
      // Only a block may replace across lines.
      const multiline = state.doc.lineAt(item.from).number !== state.doc.lineAt(item.to).number;
      if (hidden && !item.block) continue;
      if (multiline && !item.block) continue;
      const widget = hidden ? undefined : new RenderedWidget(item);
      out.push(Decoration.replace({ widget, block: item.block }).range(item.from, item.to));
      if (item.renderer.atomic) atoms.push(atom.range(item.from, item.to));
      coveredUntil = item.to;
    } else if (item.block && !hidden) {
      // While editing a block, keep a rendered preview under the source.
      out.push(Decoration.widget({ widget: new RenderedWidget(item), block: true, side: 1 }).range(item.to));
    }
  }
  return { ranges, decorations: Decoration.set(out, true), atoms: RangeSet.of(atoms, true), guards };
}

/**
 * Keeps the cursor off blocks kept hidden: moving onto one steps past it, or
 * back to the text above it when nothing follows. Backspace or Delete of the
 * one character that would join text to one is ignored.
 */
const keepCursorOut = EditorState.transactionFilter.of((tr) => {
  if (!tr.selection && !tr.docChanged) return tr;
  if (tr.docChanged && tr.isUserEvent('delete') && tr.startState.selection.ranges.every((r) => r.empty)) {
    const before = tr.startState.field(renderedField, false)?.guards ?? [];
    let joins = false;
    tr.changes.iterChangedRanges((from, to) => {
      joins ||= to - from === 1 && before.some((g) => from <= g.to && to >= g.from);
    });



    if (joins) return [];
  }
  if (!tr.selection) return tr;
  const guards = tr.state.field(renderedField, false)?.guards ?? [];
  if (!guards.length) return tr;
  const was = tr.startState.selection.main.head;
  const length = tr.state.doc.length;
  let moved = false;
  const ranges = tr.selection.ranges.map((range) => {
    const guard = range.empty && guards.find((g) => range.head >= g.from && range.head <= g.to);
    if (!guard) return range;
    moved = true;
    const forward = !tr.docChanged && range.head > was && guard.to < length;
    return EditorSelection.cursor(forward ? guard.to + 1 : Math.max(0, guard.from - 1));
  });
  if (!moved) return tr;
  return [tr, { selection: EditorSelection.create(ranges, tr.selection.mainIndex), sequential: true }];
});

export const renderedField = StateField.define<RenderedState>({
  create: (state) => decorate(state, findRendered(state)),
  update(value, tr) {
    if (tr.docChanged || syntaxTree(tr.startState) !== syntaxTree(tr.state))
      return decorate(tr.state, findRendered(tr.state));
    const settings = tr.effects.some((e) => e.is(settingsChanged));
    return tr.selection || settings ? decorate(tr.state, value.ranges) : value;
  },
  provide: (field) => [
    EditorView.decorations.from(field, (v) => v.decorations),
    EditorView.atomicRanges.of((view) => view.state.field(field).atoms),
    keepCursorOut,
  ],
});

/** Arrow keys step into a rendered or hidden block instead of jumping over it. */
export function enterRendered(direction: 1 | -1) {
  return (view: EditorView) => {
    const { state } = view;
    const head = state.selection.main;
    if (!head.empty) return false;
    const target = state.doc.lineAt(head.head).number + direction;
    if (target < 1 || target > state.doc.lines) return false;
    const next = state.doc.line(target);
    const item = state
      .field(renderedField)
      .ranges.find((r) => r.block && r.from <= next.from && r.to >= next.to && !touches(state, r.from, r.to));
    if (!item) return false;
    view.dispatch({ selection: EditorSelection.cursor(next.from), scrollIntoView: true });
    return true;
  };
}
