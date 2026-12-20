import { syntaxTree } from '@codemirror/language';
import { type EditorState, Prec, type Extension, type Range } from '@codemirror/state';
import {
  Decoration,
  type DecorationSet,
  EditorView,
  keymap,
  ViewPlugin,
  type ViewUpdate,
  WidgetType,
} from '@codemirror/view';
import { enterRendered, renderedField, touches } from './rendered';

/*
 * The Markdown text is always the document. Everything here only changes how it
 * is drawn, and shows the source again wherever the cursor is.
 */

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

/** Stands in for a code block's opening fence: its language and a Copy button. */
class CodeHeaderWidget extends WidgetType {
  constructor(
    readonly language: string,
    readonly code: string,
  ) {
    super();
  }
  eq(other: CodeHeaderWidget) {
    return other.language === this.language && other.code === this.code;
  }
  toDOM() {
    const el = document.createElement('span');
    el.className = 'cm-codeblock-header';
    const label = document.createElement('span');
    label.className = 'cm-codeblock-language';
    label.textContent = this.language;
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.className = 'cm-codeblock-copy';
    copy.textContent = 'Copy';
    copy.addEventListener('mousedown', (event) => event.preventDefault());
    copy.addEventListener('click', () => {
      navigator.clipboard?.writeText(this.code).then(
        () => (copy.textContent = 'Copied'),
        () => (copy.textContent = 'Copy failed'),
      );
      setTimeout(() => (copy.textContent = 'Copy'), 1500);
    });
    el.append(label, copy);
    return el;
  }
  ignoreEvent(event: Event) {
    return event.type !== 'mousedown';
  }
}

const hide = Decoration.replace({});
const mark = (cls: string) => Decoration.mark({ class: cls });
const line = (cls: string) => Decoration.line({ class: cls });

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

        if (name === 'FencedCode') {
          const first = state.doc.lineAt(from);
          const last = state.doc.lineAt(to);
          const marks = node.node.getChildren('CodeMark');
          const closed = marks.length > 1 && last.number > first.number;
          if (first.from >= visible.from) out.push(line('cm-codeblock-first').range(first.from));
          if (closed && last.from <= visible.to) out.push(line('cm-codeblock-last').range(last.from));
          if (!onLines(state, from, to)) {
            // Fences give way to a label while the cursor is elsewhere.
            const info = node.node.getChild('CodeInfo');
            const text = node.node.getChild('CodeText');
            const code = text ? state.sliceDoc(text.from, text.to) : '';
            const language = info ? state.sliceDoc(info.from, info.to) : '';
            out.push(Decoration.replace({ widget: new CodeHeaderWidget(language, code) }).range(marks[0].from, first.to));
            if (closed) {
              out.push(hide.range(marks[marks.length - 1].from, last.to));
              out.push(line('cm-codeblock-tail').range(last.from));
            }
          }
        }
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

export const livePreview: Extension = [
  renderedField,
  inlinePreview,
  Prec.high(
    keymap.of([
      { key: 'ArrowDown', run: enterRendered(1) },
      { key: 'ArrowUp', run: enterRendered(-1) },
    ]),
  ),
];
