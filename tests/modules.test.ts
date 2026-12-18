import { ensureSyntaxTree } from '@codemirror/language';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { findRendered } from '../src/editor/rendered';
import { editorState } from '../src/editor/setup';
import { builtinModules } from '../src/modules';
import type { MiloModule } from '../src/modules/api';
import { combine } from '../src/modules/registry';

function drawn(doc: string, modules?: readonly MiloModule[]) {
  const state = editorState(doc, true, [], modules);
  ensureSyntaxTree(state, doc.length, 5000);
  // A transaction picks up the finished parse.
  return findRendered(state.update({}).state).map((r) => `${r.renderer.node}:${r.content}`);
}

/** The example in the README, kept here so it keeps working. */
function readmeExample(): MiloModule {
  return {
    id: 'kbd',
    name: 'Keyboard keys',
    syntax: [
      {
        defineNodes: ['Kbd'],
        parseInline: [
          {
            name: 'Kbd',
            parse(cx, next, pos) {
              if (next !== 43 || cx.char(pos + 1) !== 43) return -1;
              const length = cx.slice(pos + 2, cx.end).indexOf('++');
              return length < 1 ? -1 : cx.addElement(cx.elt('Kbd', pos, pos + length + 4));
            },
          },
        ],
      },
    ],
    renderers: [
      { node: 'Kbd', display: 'inline', cursorOffset: 2, content: (s) => s.slice(2, -2), render: () => {} },
    ],
  };
}

describe('modules', () => {
  it('math is only there when its module is', () => {
    expect(drawn('$x$\n\n$$\ny\n$$')).toEqual(['InlineMath:x', 'BlockMath:\ny\n']);
    expect(drawn('$x$\n\n$$\ny\n$$', [])).toEqual([]);
  });

  it('accepts a new module without changes to the editor', () => {
    expect(drawn('press ++Ctrl++ and $x$', [...builtinModules, readmeExample()])).toEqual([
      'Kbd:Ctrl',
      'InlineMath:x',
    ]);
  });

  it('removes quote markers before a renderer sees the source', () => {
    expect(drawn('> $$\n> a\n> $$')).toEqual(['BlockMath:\na\n']);
  });

  it('survives a module that throws', () => {
    const broken = readmeExample();
    broken.renderers![0].content = () => {
      throw new Error('boom');
    };
    expect(drawn('++a++ $x$', [...builtinModules, broken])).toEqual(['InlineMath:x']);
  });

  it('rejects clashes', () => {
    expect(() => combine([readmeExample(), readmeExample()])).toThrow('kbd');
    expect(() => combine([readmeExample(), { ...readmeExample(), id: 'other' }])).toThrow('Kbd');
  });

  it('keeps each module away from the editor internals', () => {
    const root = new URL('../src/modules/', import.meta.url);
    const folders = readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory());
    expect(folders.length).toBeGreaterThan(0);
    for (const folder of folders) {
      const dir = new URL(`${folder.name}/`, root);
      for (const file of readdirSync(dir).filter((f) => f.endsWith('.ts'))) {
        const imports = [...readFileSync(new URL(file, dir), 'utf8').matchAll(/(?:from|import) '(\.[^']*)'/g)];
        for (const [, path] of imports) expect(path, `${folder.name}/${file}`).toMatch(/^(\.\/|\.\.\/api$)/);
      }
    }
  });
});
