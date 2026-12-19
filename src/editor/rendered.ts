/** Draws whatever the modules' renderers describe. Knows nothing about any one of them. */
import { syntaxTree } from '@codemirror/language';
import { EditorSelection, type EditorState, Facet, type Range, RangeSet, RangeValue, StateField } from '@codemirror/state';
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

export const touches = (state: EditorState, from: number, to: number) =>
  state.selection.ranges.some((r) => r.from <= to && r.to >= from);

interface Rendered {
  from: number;
  to: number;
  content: string;
  renderer: Renderer;
  /** Covers whole lines, so it can be replaced by a block. */
  block: boolean;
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
      found.push({ from: start, to, content, renderer, block });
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
}

function decorate(state: EditorState, ranges: Rendered[]): RenderedState {
  const out: Range<Decoration>[] = [];
  const atoms: Range<Atom>[] = [];
  let coveredUntil = -1;
  for (const item of ranges) {
    // Nodes inside one that is already drawn or hidden are skipped.
    if (item.from < coveredUntil) continue;
    const hidden = item.renderer.display === 'hidden';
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
  return { ranges, decorations: Decoration.set(out, true), atoms: RangeSet.of(atoms, true) };
}

export const renderedField = StateField.define<RenderedState>({
  create: (state) => decorate(state, findRendered(state)),
  update(value, tr) {
    if (tr.docChanged || syntaxTree(tr.startState) !== syntaxTree(tr.state))
      return decorate(tr.state, findRendered(tr.state));
    return tr.selection ? decorate(tr.state, value.ranges) : value;
  },
  provide: (field) => [
    EditorView.decorations.from(field, (v) => v.decorations),
    EditorView.atomicRanges.of((view) => view.state.field(field).atoms),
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
