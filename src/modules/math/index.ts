import katex from 'katex';
import 'katex/dist/katex.min.css';
import { type MiloModule, type Renderer, toggleWrap } from '../api';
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
    render(tex, element) {
      element.classList.add(block ? 'cm-math-block' : 'cm-math');
      katex.render(tex, element, { displayMode: block, throwOnError: false });
    },
  };
}

export const math: MiloModule = {
  id: 'math',
  name: 'Math',
  syntax: [mathSyntax],
  renderers: [typeset('InlineMath', 'inline'), typeset('BlockMath', 'block')],
  keys: [{ key: 'Mod-Shift-m', run: toggleWrap('$') }],
};
