import { ensureSyntaxTree, syntaxTree } from '@codemirror/language';
import type { EditorState } from '@codemirror/state';
import type { Tree } from '@lezer/common';
import type { DocumentNode } from '../modules/api';

export function collectNodes(state: EditorState, tree: Tree, name: string): DocumentNode[] {
  const found: DocumentNode[] = [];
  tree.iterate({
    enter(node) {
      if (node.name === name) found.push({ from: node.from, to: node.to, source: state.sliceDoc(node.from, node.to) });
    },
  });
  return found;
}

/** Every node with this name, parsing the whole document first if that is quick. */
export function nodesIn(state: EditorState, name: string): DocumentNode[] {
  return collectNodes(state, ensureSyntaxTree(state, state.doc.length, 200) ?? syntaxTree(state), name);
}
