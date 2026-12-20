/** Turns a piece of Markdown into DOM, for cards and other places outside the editor. */
import { language } from '@codemirror/language';
import type { EditorState } from '@codemirror/state';
import type { SyntaxNode } from '@lezer/common';
import type { DocumentContext, RenderContext, Renderer } from '../modules/api';

/** A broken module must not take the editor down with it. */
export function safeContent(renderer: Renderer, source: string, context: DocumentContext): string | null {
  try {
    return renderer.content(source, context);
  } catch (error) {
    console.error(`Renderer for ${renderer.node} failed`, error);
    return null;
  }
}

export function safeRender(renderer: Renderer, content: string, element: HTMLElement, context: RenderContext) {
  try {
    return renderer.render(content, element, context) ?? undefined;
  } catch (error) {
    console.error(`Renderer for ${renderer.node} failed`, error);
    element.textContent = content;
    element.classList.add('cm-render-error');
    return undefined;
  }
}

const tags: Record<string, string> = {
  Paragraph: 'p',
  Emphasis: 'em',
  StrongEmphasis: 'strong',
  Strikethrough: 's',
  InlineCode: 'code',
  BulletList: 'ul',
  OrderedList: 'ol',
  ListItem: 'li',
  Blockquote: 'blockquote',
  FencedCode: 'pre',
  CodeBlock: 'pre',
  ATXHeading1: 'h1',
  ATXHeading2: 'h2',
  ATXHeading3: 'h3',
  ATXHeading4: 'h4',
  ATXHeading5: 'h5',
  ATXHeading6: 'h6',
};

const skipped = new Set([
  'EmphasisMark',
  'CodeMark',
  'CodeInfo',
  'LinkMark',
  'URL',
  'LinkTitle',
  'StrikethroughMark',
  'HeaderMark',
  'QuoteMark',
  'ListMark',
  'TaskMarker',
]);

/** Inside these, the source's own line breaks and quote markers are not text. */
const blockish = new Set(['BulletList', 'OrderedList', 'ListItem', 'Blockquote']);

export function renderMarkdown(
  state: EditorState,
  markdown: string,
  element: HTMLElement,
  renderers: readonly Renderer[],
  context: RenderContext,
): () => void {
  const parser = state.facet(language)?.parser;
  if (!parser) {
    element.textContent = markdown;
    return () => {};
  }
  const byNode = new Map(renderers.map((r) => [r.node, r]));
  const cleanups: (() => void)[] = [];
  const text = (parent: HTMLElement, from: number, to: number) => {
    if (to > from) parent.append(markdown.slice(from, to));
  };

  const walk = (node: SyntaxNode, parent: HTMLElement) => {
    let pos = node.from;
    for (let child = node.firstChild; child; child = child.nextSibling) {
      text(parent, pos, child.from);
      add(child, parent);
      pos = child.to;
    }
    text(parent, pos, node.to);
  };

  const add = (node: SyntaxNode, parent: HTMLElement) => {
    if (skipped.has(node.name)) return;
    const renderer = byNode.get(node.name);
    if (renderer) {
      const content = safeContent(renderer, markdown.slice(node.from, node.to), context);
      if (content !== null) {
        const el = document.createElement(renderer.display === 'inline' ? 'span' : 'div');
        parent.append(el);
        const cleanup = safeRender(renderer, content, el, context);
        if (cleanup) cleanups.push(cleanup);
        return;
      }
    }
    if (node.name === 'Escape') return parent.append(markdown.slice(node.from + 1, node.to));
    const tag = tags[node.name] ?? (node.name === 'Link' ? 'span' : null);
    if (!tag) return walk(node, parent);
    const el = document.createElement(tag);
    // Links are shown, not followed: the app window must stay on Milo.
    if (node.name === 'Link') el.className = 'cm-link';
    if (node.name === 'FencedCode' || node.name === 'CodeBlock') {
      const code = node.getChild('CodeText');
      el.textContent = code ? markdown.slice(code.from, code.to) : '';
    } else if (blockish.has(node.name)) {
      for (let child = node.firstChild; child; child = child.nextSibling) add(child, el);
    } else {
      walk(node, el);
    }
    if (node.name === 'ListItem') {
      const task = node.getChild('Task')?.getChild('TaskMarker');
      if (task) {
        const box = document.createElement('input');
        box.type = 'checkbox';
        box.disabled = true;
        box.checked = /x/i.test(markdown.slice(task.from, task.to));
        el.prepend(box);
      }
    }
    parent.append(el);
  };

  walk(parser.parse(markdown).topNode, element);
  return () => cleanups.forEach((cleanup) => cleanup());
}
