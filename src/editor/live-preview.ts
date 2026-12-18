import { syntaxTree } from '@codemirror/language';
import { EditorSelection, Prec, StateField, type EditorState, type Extension, type Range } from '@codemirror/state';
import {
  Decoration,
  type DecorationSet,
  EditorView,
  keymap,
  ViewPlugin,
  type ViewUpdate,
  WidgetType,
} from '@codemirror/view';
import katex from 'katex';

/*
 * The Markdown text is always the document. Everything here only changes how it
 * is drawn, and shows the source again wherever the cursor is.
 */

class MathWidget extends WidgetType {
  constructor(
    readonly tex: string,
    readonly display: boolean,
  ) {
    super();
  }
  eq(other: MathWidget) {
    return other.tex === this.tex && other.display === this.display;
  }
  toDOM(view: EditorView) {
    const el = document.createElement(this.display ? 'div' : 'span');
    el.className = this.display ? 'cm-math-block' : 'cm-math';
    katex.render(this.tex, el, { displayMode: this.display, throwOnError: false });
    el.addEventListener('mousedown', (event) => {
      event.preventDefault();
      const pos = view.posAtDOM(el);
      view.dispatch({ selection: { anchor: Math.min(pos + (this.display ? 2 : 1), view.state.doc.length) } });
      view.focus();
    });
    return el;
  }
  ignoreEvent() {
    return true;
  }
}

class BulletWidget extends WidgetType {
  eq() {
    return true;
  }
  toDOM() {
    const el = document.createElement('span');
    el.className = 'cm-bullet';
    el.textContent = '•';
    return el;
  }
}

class RuleWidget extends WidgetType {
  eq() {
    return true;
  }
  toDOM() {
    const el = document.createElement('span');
    el.className = 'cm-rule';
    return el;
  }
}

class TaskWidget extends WidgetType {
  constructor(readonly checked: boolean) {
    super();
  }
  eq(other: TaskWidget) {
    return other.checked === this.checked;
  }
  toDOM(view: EditorView) {
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.className = 'cm-task';
    box.checked = this.checked;
    box.setAttribute('aria-label', 'Task done');
    box.addEventListener('mousedown', (event) => {
      event.preventDefault();
      const from = view.posAtDOM(box) + 1;
      view.dispatch({ changes: { from, to: from + 1, insert: this.checked ? ' ' : 'x' } });
    });
    return box;
  }
  ignoreEvent() {
    return true;
  }
}

const hide = Decoration.replace({});
const mark = (cls: string) => Decoration.mark({ class: cls });
const line = (cls: string) => Decoration.line({ class: cls });

const touches = (state: EditorState, from: number, to: number) =>
  state.selection.ranges.some((r) => r.from <= to && r.to >= from);

const onLines = (state: EditorState, from: number, to: number) =>
  touches(state, state.doc.lineAt(from).from, state.doc.lineAt(to).to);

const inlineStyles: Record<string, string> = {
  Emphasis: 'cm-em',
  StrongEmphasis: 'cm-strong',
  Strikethrough: 'cm-strike',
  InlineCode: 'cm-code',
  Link: 'cm-link',
};

function inlineDecorations(view: EditorView): DecorationSet {
  const { state } = view;
  const out: Range<Decoration>[] = [];

  /** Hides a marker and the single space after it. */
  const hideWithSpace = (from: number, to: number) =>
    out.push(hide.range(from, state.sliceDoc(to, to + 1) === ' ' ? to + 1 : to));

  for (const visible of view.visibleRanges) {
    const eachLine = (from: number, to: number, cls: string) => {
      const last = Math.min(to, visible.to);
      for (let pos = Math.max(from, visible.from); pos <= last; ) {
        const l = state.doc.lineAt(pos);
        out.push(line(cls).range(l.from));
        pos = l.to + 1;
      }
    };

    syntaxTree(state).iterate({
      from: visible.from,
      to: visible.to,
      enter(node) {
        const { name, from, to } = node;
        const parent = node.node.parent;

        const heading = /^(?:ATX|Setext)Heading(\d)$/.exec(name);
        if (heading) eachLine(from, to, `cm-h cm-h${heading[1]}`);
        else if (name in inlineStyles && to > from) out.push(mark(inlineStyles[name]).range(from, to));
        else if (name === 'Blockquote') eachLine(from, to, 'cm-quote');
        else if (name === 'FencedCode' || name === 'CodeBlock') eachLine(from, to, 'cm-codeblock');
        else if (name === 'Table') eachLine(from, to, 'cm-table');

        if (name === 'HeaderMark' && parent?.name.startsWith('ATX')) {
          if (from === parent.from && !onLines(state, from, to)) hideWithSpace(from, to);
        } else if (name === 'QuoteMark') {
          if (!onLines(state, from, to)) hideWithSpace(from, to);
        } else if (
          (name === 'EmphasisMark' || name === 'StrikethroughMark' || (name === 'CodeMark' && parent?.name === 'InlineCode')) &&
          parent &&
          !touches(state, parent.from, parent.to)
        ) {
          out.push(hide.range(from, to));
        } else if (name === 'Link' && !touches(state, from, to)) {
          // [label](url "title") shows only the label.
          const marks = node.node.getChildren('LinkMark');
          if (marks.length >= 4) {
            out.push(hide.range(marks[0].from, marks[0].to));
            if (state.doc.lineAt(marks[1].from).number === state.doc.lineAt(to).number)
              out.push(hide.range(marks[1].from, to));
          }
        } else if (name === 'ListMark' && parent?.parent?.name === 'BulletList' && !onLines(state, from, to)) {
          if (parent.getChild('Task')) hideWithSpace(from, to);
          else out.push(Decoration.replace({ widget: new BulletWidget() }).range(from, to));
        } else if (name === 'TaskMarker' && !onLines(state, from, to)) {
          const checked = state.sliceDoc(from, to).toLowerCase() === '[x]';
          out.push(Decoration.replace({ widget: new TaskWidget(checked) }).range(from, to));
        } else if (name === 'HorizontalRule' && !onLines(state, from, to)) {
          out.push(Decoration.replace({ widget: new RuleWidget() }).range(from, to));
        }
      },
    });
  }
  return Decoration.set(out, true);
}

const inlinePreview = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) {
      this.decorations = inlineDecorations(view);
    }
    update(u: ViewUpdate) {
      if (u.docChanged || u.selectionSet || u.viewportChanged || syntaxTree(u.startState) !== syntaxTree(u.state))
        this.decorations = inlineDecorations(u.view);
    }
  },
  { decorations: (v) => v.decorations },
);

interface MathRange {
  from: number;
  to: number;
  tex: string;
  display: boolean;
  /** Covers whole lines, so it can be replaced by a block. */
  block: boolean;
}

function findMath(state: EditorState): MathRange[] {
  const found: MathRange[] = [];
  syntaxTree(state).iterate({
    enter({ name, from, to, node }) {
      if (name !== 'InlineMath' && name !== 'BlockMath') return;
      const display = name === 'BlockMath';
      const marks = display ? 2 : 1;
      const source = state.sliceDoc(from, to);
      if (source.length <= marks * 2 || !source.endsWith('$'.repeat(marks))) return;
      let tex = source.slice(marks, -marks);
      let quoted = false;
      for (let p = node.parent; p; p = p.parent) quoted ||= p.name === 'Blockquote';
      if (quoted) tex = tex.replace(/^[ \t]*>[ \t]?/gm, '');
      const first = state.doc.lineAt(from);
      const block = display && first.text.slice(0, from - first.from).trim() === '' && to === state.doc.lineAt(to).to;
      found.push({ from: block ? first.from : from, to, tex, display, block });
    },
  });
  return found;
}

interface MathState {
  ranges: MathRange[];
  decorations: DecorationSet;
}

function decorateMath(state: EditorState, ranges: MathRange[]): MathState {
  const out: Range<Decoration>[] = [];
  for (const m of ranges) {
    const widget = new MathWidget(m.tex, m.display);
    if (!touches(state, m.from, m.to)) {
      // A view plugin or field may only replace across lines with a block.
      const multiline = state.doc.lineAt(m.from).number !== state.doc.lineAt(m.to).number;
      if (!multiline || m.block) out.push(Decoration.replace({ widget, block: m.block }).range(m.from, m.to));
    } else if (m.block) {
      // While editing block math, keep a rendered preview under the source.
      out.push(Decoration.widget({ widget, block: true, side: 1 }).range(m.to));
    }
  }
  return { ranges, decorations: Decoration.set(out, true) };
}

const mathField = StateField.define<MathState>({
  create: (state) => decorateMath(state, findMath(state)),
  update(value, tr) {
    if (tr.docChanged || syntaxTree(tr.startState) !== syntaxTree(tr.state))
      return decorateMath(tr.state, findMath(tr.state));
    return tr.selection ? decorateMath(tr.state, value.ranges) : value;
  },
  provide: (field) => EditorView.decorations.from(field, (v) => v.decorations),
});

/** Arrow keys step into rendered block math instead of jumping over it. */
function enterMath(direction: 1 | -1) {
  return (view: EditorView) => {
    const { state } = view;
    const head = state.selection.main;
    if (!head.empty) return false;
    const current = state.doc.lineAt(head.head);
    const target = current.number + direction;
    if (target < 1 || target > state.doc.lines) return false;
    const next = state.doc.line(target);
    const math = state.field(mathField).ranges.find(
      (m) => m.block && m.from <= next.from && m.to >= next.to && !touches(state, m.from, m.to),
    );
    if (!math) return false;
    view.dispatch({ selection: EditorSelection.cursor(next.from), scrollIntoView: true });
    return true;
  };
}

export const livePreview: Extension = [
  mathField,
  inlinePreview,
  Prec.high(
    keymap.of([
      { key: 'ArrowDown', run: enterMath(1) },
      { key: 'ArrowUp', run: enterMath(-1) },
    ]),
  ),
];
