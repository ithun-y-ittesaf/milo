import { ensureSyntaxTree } from '@codemirror/language';
import { describe, expect, it } from 'vitest';
import { editorState } from '../src/editor/setup';
import { barsFor, headingsIn } from '../src/outline/headings';

function headings(doc: string) {
  const state = editorState(doc, true, []);
  ensureSyntaxTree(state, doc.length, 5000);
  return headingsIn(state.update({}).state);
}

describe('outline', () => {
  it('nests headings and shows them as plain text', () => {
    const found = headings(
      'Top\n===\n\n### Deep **bold** ##\n\n## Two [link](http://x.y)\n\n```\n# not one\n```\n\n# Last `code`[^1]\n\n#\n\n[^1]: n',
    );
    expect(found.map((h) => [h.depth, h.text])).toEqual([
      [0, 'Top'],
      [1, 'Deep bold'],
      [1, 'Two link'],
      [0, 'Last code'],
      [0, 'Untitled'],
    ]);
  });
  it('drops deep levels, then thins out, when there are too many bars', () => {
    const some = headings('# a\n\n## b\n\n### c\n\n## d\n');
    expect(barsFor(some, 10)).toEqual([0, 1, 2, 3]);
    expect(barsFor(some, 3)).toEqual([0, 1, 3]);
    expect(barsFor(headings('# a\n\n'.repeat(100)), 10)).toHaveLength(10);
  });
});
