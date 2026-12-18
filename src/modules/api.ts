/**
 * Everything a Milo module needs. A module imports from here and from its own
 * folder, never from the editor's internals.
 */
import type { StateCommand } from '@codemirror/state';
import type { KeyBinding } from '@codemirror/view';
import type { MarkdownConfig } from '@lezer/markdown';

export type { KeyBinding, MarkdownConfig, StateCommand };
export { toggleWrap } from '../editor/commands';
export { nodesIn } from '../editor/nodes';

/** One piece of syntax in the document. */
export interface DocumentNode {
  from: number;
  to: number;
  source: string;
}

export interface DocumentContext {
  /** Every node with this name in the document, in order. */
  nodes(name: string): DocumentNode[];
}

export interface RenderContext extends DocumentContext {
  /** Draws Markdown, with every module's renderers, into the element. Returns a cleanup. */
  renderMarkdown(markdown: string, element: HTMLElement): () => void;
  /** Moves the cursor, which shows the source there. */
  moveCursor(pos: number): void;
}

/** Draws one kind of syntax in place of its source while the cursor is elsewhere. */
export interface Renderer {
  /** Name of a node defined by the module's syntax. */
  node: string;
  /**
   * "inline" sits in the text. "block" takes over whole lines and stays visible
   * under the source while editing. "hidden" removes whole lines from view
   * until the cursor goes there.
   */
  display: 'inline' | 'block' | 'hidden';
  /** What to draw, taken from the node's source. Null leaves the source as it is. */
  content(source: string, context: DocumentContext): string | null;
  /** Where a click puts the cursor, counted from the start of the node. */
  cursorOffset: number;
  /**
   * Fills the element. This is presentation only: the document is never changed.
   * May return a function that runs when the element is removed.
   */
  render(content: string, element: HTMLElement, context: RenderContext): void | (() => void);
}

export interface MiloModule {
  id: string;
  name: string;
  /** Teaches the Markdown parser new syntax. */
  syntax?: MarkdownConfig[];
  renderers?: Renderer[];
  keys?: KeyBinding[];
}
