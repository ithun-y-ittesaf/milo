/**
 * Everything a Milo module needs. A module imports from here and from its own
 * folder, never from the editor's internals.
 */
import type { StateCommand } from '@codemirror/state';
import type { EditorView, KeyBinding } from '@codemirror/view';
import type { MarkdownConfig } from '@lezer/markdown';

export type { EditorView, KeyBinding, MarkdownConfig, StateCommand };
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
  /** The document's text between two positions. */
  slice(from: number, to: number): string;
}

export interface Change {
  from: number;
  to?: number;
  insert?: string;
}

export type SettingValue = string | number;

/**
 * An option users can change in the Customize panel, without code. Each value
 * is also set on the page as `data-<module>-<id>` and, for colors and numbers,
 * as the CSS variable `--<module>-<id>`, so a module's CSS can follow it.
 */
export interface Setting {
  id: string;
  label: string;
  type: 'choice' | 'color' | 'number';
  default: SettingValue;
  /** For "choice". */
  options?: { value: string; label: string }[];
  /** For "color": suggested colors. An empty value means the theme's own color. */
  swatches?: string[];
  /** For "number". */
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
}

export interface RenderContext extends DocumentContext {
  /** The current value of a setting, as "module.id". Read it when needed: it can change at any time. */
  setting(key: string): SettingValue | undefined;
  /** Draws Markdown, with every module's renderers, into the element. Returns a cleanup. */
  renderMarkdown(markdown: string, element: HTMLElement): () => void;
  /** Moves the cursor, which shows the source there. */
  moveCursor(pos: number): void;
  /**
   * Changes the document as one undoable step, in answer to something the user
   * did, never while drawing. `cursor`, in positions from before the change,
   * moves the cursor and focuses the editor.
   */
  edit(changes: Change[], cursor?: number): void;
  /** Where this rendering starts in the document, or null outside the editor. */
  position(): number | null;
  /** Reads a file the note embeds: a path relative to the note, or absolute. */
  readFile(src: string): Promise<Blob>;
  /** Opens an embedded file in its default app. */
  openFile(src: string): void;
  /** Opens an embedded note in Milo. */
  openNote(src: string): void;
  /** Call after content finishes loading and changes size. */
  layoutChanged(): void;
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
   * Edited through its rendering rather than as text: the source never shows
   * in the live view (use source view), arrow keys step over it, and deleting
   * removes it whole. Clicks go to the rendering.
   */
  atomic?: boolean;
  /**
   * While the cursor is inside: a block's rendering shows under its source
   * (true unless set to false); an inline rendering floats under its source
   * (false unless set to true).
   */
  preview?: boolean;
  /**
   * For hidden blocks: keep the source hidden even where the cursor goes. The
   * cursor then steps around it, and typing never runs into it. Asked again
   * whenever settings change.
   */
  keepHidden?(setting: (key: string) => SettingValue | undefined): boolean;
  /**
   * Fills the element. This is presentation only: the document is never changed.
   * May return a function that runs when the element is removed.
   */
  render(content: string, element: HTMLElement, context: RenderContext): void | (() => void);
}

/**
 * A key binding. With an `id` and a `label` it is listed in Keyboard Shortcuts
 * (⌘/), where users can change its keys; `key` is then only the default.
 */
export interface ModuleKey extends KeyBinding {
  /** Names the shortcut in saved choices, so it must not change. */
  id?: string;
  label?: string;
}

/**
 * An entry in the slash menu, opened by typing "/" at the start of a line or
 * after a space. Picking it replaces what was typed with `before` and `after`,
 * the cursor between them, or calls `run`.
 */
export interface SlashCommand {
  label: string;
  /** A hint shown beside the label, such as the syntax it writes. */
  detail?: string;
  /** Other words that find it. */
  keywords?: string;
  /** Starts on its own line, with a blank line between it and a paragraph above. */
  block?: boolean;
  before?: string;
  after?: string;
  run?(view: EditorView): void;
}

export interface MiloModule {
  id: string;
  name: string;
  /** Teaches the Markdown parser new syntax. */
  syntax?: MarkdownConfig[];
  renderers?: Renderer[];
  keys?: ModuleKey[];
  settings?: Setting[];
  commands?: SlashCommand[];
}
