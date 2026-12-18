/**
 * Everything a Milo module needs. A module imports from here and from its own
 * folder, never from the editor's internals.
 */
import type { KeyBinding } from '@codemirror/view';
import type { MarkdownConfig } from '@lezer/markdown';

export type { KeyBinding, MarkdownConfig };
export { toggleWrap } from '../editor/commands';

/** Draws one kind of syntax in place of its source while the cursor is elsewhere. */
export interface Renderer {
  /** Name of a node defined by the module's syntax. */
  node: string;
  /** "block" takes over whole lines and stays visible under the source while editing. */
  display: 'inline' | 'block';
  /** What to draw, taken from the node's source. Null leaves the source as it is. */
  content(source: string): string | null;
  /** Where a click puts the cursor, counted from the start of the node. */
  cursorOffset: number;
  /** Fills the element. This is presentation only: the document is never changed. */
  render(content: string, element: HTMLElement): void;
}

export interface MiloModule {
  id: string;
  name: string;
  /** Teaches the Markdown parser new syntax. */
  syntax?: MarkdownConfig[];
  renderers?: Renderer[];
  keys?: KeyBinding[];
}
