import katex from 'katex';
import 'katex/dist/katex.min.css';
import { type MiloModule, type Renderer, type StateCommand, nodesIn, toggleWrap } from '../api';
import './style.css';
import { mathSyntax } from './syntax';

/** The TeX between the dollar signs, or null if it is empty or not closed yet. */
const between = (marks: number) => (source: string) =>
  source.length > marks * 2 && source.endsWith('$'.repeat(marks)) ? source.slice(marks, -marks) : null;

function typeset(node: string, display: Renderer['display']): Renderer {
  const block = display === 'block';
  const marks = block ? 2 : 1;
  return {
    node,
    display,
    content: between(marks),
    cursorOffset: marks,
    // Inline math floats its result under the TeX while you type it.
    preview: true,
    render(tex, element) {
      element.classList.add(block ? 'cm-math-block' : 'cm-math');
      katex.render(tex, element, { displayMode: block, throwOnError: false });
    },
  };
}

/** Enter at the end of a lone opening `$$` adds the closing `$$` below, with the cursor between. */
export const closeMathBlock: StateCommand = ({ state, dispatch }) => {
  const range = state.selection.main;
  if (state.selection.ranges.length > 1 || !range.empty) return false;
  const line = state.doc.lineAt(range.head);
  if (line.text.trim() !== '$$' || range.head !== line.to) return false;
  const opened = nodesIn(state, 'BlockMath').find((n) => n.from >= line.from && n.from < line.to);
  // A closing `$$`, or an opening one already closed further down: an ordinary Enter.
  if (!opened || (opened.to > line.to && opened.source.trimEnd().endsWith('$$'))) return false;
  const indent = /^\s*/.exec(line.text)![0];
  dispatch(
    state.update({
      changes: { from: range.head, insert: `\n${indent}\n${indent}$$` },
      selection: { anchor: range.head + 1 + indent.length },
      scrollIntoView: true,
      userEvent: 'input',
    }),
  );
  return true;
};

export const math: MiloModule = {
  id: 'math',
  name: 'Math',
  syntax: [mathSyntax],
  renderers: [typeset('InlineMath', 'inline'), typeset('BlockMath', 'block')],
  keys: [
    { id: 'inline', key: 'Mod-Shift-m', run: toggleWrap('$'), label: 'Inline math' },
    { key: 'Enter', run: closeMathBlock },
  ],
  commands: [
    { label: 'Math block', detail: '$$ … $$', keywords: 'equation latex tex formula display', block: true, before: '$$\n', after: '\n$$' },
    { label: 'Inline math', detail: '$ … $', keywords: 'equation latex tex formula', before: '$', after: '$' },
    { label: 'Fraction', detail: '\\frac{a}{b}', keywords: 'math divide', before: '$\\frac{', after: '}{}$' },
    { label: 'Matrix', detail: 'pmatrix', keywords: 'math array', block: true, before: '$$\n\\begin{pmatrix}\n', after: ' & \\\\\n & \n\\end{pmatrix}\n$$' },
    { label: 'Aligned equations', detail: 'aligned', keywords: 'math align system', block: true, before: '$$\n\\begin{aligned}\n', after: ' &= \\\\\n &= \n\\end{aligned}\n$$' },
  ],
};
