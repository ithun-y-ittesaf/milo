/** Draws whatever the modules' renderers describe. Knows nothing about any one of them. */
import { syntaxTree } from '@codemirror/language';
import { EditorSelection, type EditorState, Facet, type Range, StateField } from '@codemirror/state';
import { Decoration, type DecorationSet, EditorView, WidgetType } from '@codemirror/view';
import type { Renderer } from '../modules/api';

export const renderers = Facet.define<Renderer>();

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

/** A broken module must not take the editor down with it. */
function contentOf(renderer: Renderer, source: string): string | null {
  try {
    return renderer.content(source);
  } catch (error) {
    console.error(`Renderer for ${renderer.node} failed`, error);
    return null;
  }
}

class RenderedWidget extends WidgetType {
  constructor(
    readonly item: Pick<Rendered, 'content' | 'renderer' | 'block'>,
  ) {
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
    try {
      renderer.render(content, el);
    } catch (error) {
      console.error(`Renderer for ${renderer.node} failed`, error);
      el.textContent = content;
      el.classList.add('cm-render-error');
    }
    el.addEventListener('mousedown', (event) => {
      event.preventDefault();
      const anchor = Math.min(view.posAtDOM(el) + renderer.cursorOffset, view.state.doc.length);
      view.dispatch({ selection: { anchor } });
      view.focus();
    });
    return el;
  }
  ignoreEvent() {
    return true;
  }
}

export function findRendered(state: EditorState): Rendered[] {
  const byNode = new Map(state.facet(renderers).map((r) => [r.node, r]));
  const found: Rendered[] = [];
  if (!byNode.size) return found;
  syntaxTree(state).iterate({
    enter({ name, from, to, node }) {
      const renderer = byNode.get(name);
      if (!renderer) return;
      let source = state.sliceDoc(from, to);
      let quoted = false;
      for (let p = node.parent; p; p = p.parent) quoted ||= p.name === 'Blockquote';
      if (quoted) source = source.replace(/\n[ \t]*>[ \t]?/g, '\n');
      const content = contentOf(renderer, source);
      if (content === null) return;
      const first = state.doc.lineAt(from);
      const block =
        renderer.display === 'block' &&
        first.text.slice(0, from - first.from).trim() === '' &&
        to === state.doc.lineAt(to).to;
      found.push({ from: block ? first.from : from, to, content, renderer, block });
    },
  });
  return found;
}

interface RenderedState {
  ranges: Rendered[];
  decorations: DecorationSet;
}

function decorate(state: EditorState, ranges: Rendered[]): RenderedState {
  const out: Range<Decoration>[] = [];
  for (const item of ranges) {
    const widget = new RenderedWidget(item);
    if (!touches(state, item.from, item.to)) {
      // Only a block may replace across lines.
      const multiline = state.doc.lineAt(item.from).number !== state.doc.lineAt(item.to).number;
      if (!multiline || item.block)
        out.push(Decoration.replace({ widget, block: item.block }).range(item.from, item.to));
    } else if (item.block) {
      // While editing a block, keep a rendered preview under the source.
      out.push(Decoration.widget({ widget, block: true, side: 1 }).range(item.to));
    }
  }
  return { ranges, decorations: Decoration.set(out, true) };
}

export const renderedField = StateField.define<RenderedState>({
  create: (state) => decorate(state, findRendered(state)),
  update(value, tr) {
    if (tr.docChanged || syntaxTree(tr.startState) !== syntaxTree(tr.state))
      return decorate(tr.state, findRendered(tr.state));
    return tr.selection ? decorate(tr.state, value.ranges) : value;
  },
  provide: (field) => EditorView.decorations.from(field, (v) => v.decorations),
});

/** Arrow keys step into a rendered block instead of jumping over it. */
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
