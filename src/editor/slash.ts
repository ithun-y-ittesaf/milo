/**
 * The slash menu: "/" at the start of a line or after a space lists blocks to
 * insert. Typing filters it; Enter picks; Esc closes it and keeps the "/".
 */
import { autocompletion, type Completion, type CompletionContext, type CompletionResult } from '@codemirror/autocomplete';
import { syntaxTree } from '@codemirror/language';
import type { Extension } from '@codemirror/state';
import type { SyntaxNode } from '@lezer/common';
import type { EditorView } from '@codemirror/view';
import type { SlashCommand } from '../modules/api';

export type Command = SlashCommand & { module: string };

/** Plain Markdown, which every Markdown app reads. */
export const coreCommands: Command[] = [
  ...[1, 2, 3].map((level) => ({
    module: 'Text',
    label: `Heading ${level}`,
    detail: '#'.repeat(level),
    keywords: `title h${level}`,
    block: true,
    before: `${'#'.repeat(level)} `,
  })),
  { module: 'Text', label: 'Bullet list', detail: '-', keywords: 'unordered ul points', block: true, before: '- ' },
  { module: 'Text', label: 'Numbered list', detail: '1.', keywords: 'ordered ol', block: true, before: '1. ' },
  { module: 'Text', label: 'Task list', detail: '- [ ]', keywords: 'todo checkbox check', block: true, before: '- [ ] ' },
  { module: 'Text', label: 'Quote', detail: '>', keywords: 'blockquote citation', block: true, before: '> ' },
  { module: 'Text', label: 'Code block', detail: '```', keywords: 'fence snippet program', block: true, before: '```\n', after: '\n```' },
  { module: 'Text', label: 'Divider', detail: '---', keywords: 'rule horizontal line separator hr', block: true, before: '---\n' },
  { module: 'Text', label: 'Link', detail: '[text](url)', keywords: 'url href', before: '[', after: '](url)' },
  { module: 'Text', label: 'Bold', detail: '**text**', keywords: 'strong', before: '**', after: '**' },
  { module: 'Text', label: 'Italic', detail: '*text*', keywords: 'emphasis', before: '*', after: '*' },
  { module: 'Text', label: 'Inline code', detail: '`code`', keywords: 'monospace', before: '`', after: '`' },
];

/** Where a "/" is plain text: not in code, math or a link. */
const quiet = new Set(['FencedCode', 'CodeBlock', 'InlineCode', 'InlineMath', 'BlockMath', 'Link', 'URL', 'Autolink', 'HTMLBlock']);

/** Inserts a command in place of the typed "/word". */
export function applyCommand(view: EditorView, command: SlashCommand, from: number, to: number) {
  const { state } = view;
  if (command.run) {
    view.dispatch({ changes: { from, to }, userEvent: 'input' });
    command.run(view);
    return;
  }
  const before = command.before ?? '';
  const after = command.after ?? '';
  let prefix = '';
  if (command.block) {
    const line = state.doc.lineAt(from);
    const indent = /^[ \t]*(?:>[ \t]?)*[ \t]*(?:(?:[-+*]|\d+[.)])[ \t]+)?/.exec(line.text)![0];
    const textBefore = state.sliceDoc(line.from, from);
    if (textBefore.trim() && textBefore !== indent) {
      prefix = '\n\n';
    } else if (line.number > 1) {
      // A paragraph right above would swallow a table or take this as its own line.
      const above = state.doc.line(line.number - 1);
      const node = syntaxTree(state).resolveInner(above.to, -1);
      let paragraph = false;
      for (let n: typeof node | null = node; n; n = n.parent) if (n.name === 'Paragraph') paragraph = true;
      if (paragraph && above.text.trim()) prefix = '\n';
    }
  }
  const insert = prefix + before + after;
  view.dispatch({
    changes: { from, to, insert },
    selection: { anchor: from + prefix.length + before.length },
    scrollIntoView: true,
    userEvent: 'input.complete',
  });
}

/**
 * How well a query finds a command: higher is better, 0 is no match. Each
 * word typed must start a word of the label or its keywords.
 */
export function matchScore(command: SlashCommand, query: string): number {
  const label = command.label.toLowerCase();
  const labelWords = label.split(/[\s:]+/).filter(Boolean);
  const keywords = (command.keywords ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  const q = query.toLowerCase().replace(/[-_]/g, ' ').trim();
  if (!q) return 1;
  if (label.startsWith(q)) return 4;
  const words = q.split(/\s+/);
  if (words.every((w) => labelWords.some((l) => l.startsWith(w)))) return 3;
  if (words.every((w) => [...labelWords, ...keywords].some((l) => l.startsWith(w)))) return 2;
  return 0;
}

export function slashCommands(commands: readonly Command[]): Extension {
  const ranks = new Map<string, number>();
  for (const command of commands) if (!ranks.has(command.module)) ranks.set(command.module, ranks.size);
  const option = (command: Command, boost: number, grouped: boolean): Completion => ({
    label: command.label,
    detail: command.detail,
    section: grouped ? { name: command.module, rank: ranks.get(command.module) } : undefined,
    boost,
    // `start` is just after the "/", which goes too.
    apply: (view, _completion, start, end) => applyCommand(view, command, start - 1, end),
  });
  // Without a query: every command, in the order listed, under its module's name.
  const all = commands.map((command, i) => option(command, 99 - Math.min(i, 198), true));

  const source = (context: CompletionContext): CompletionResult | null => {
    const typed = context.matchBefore(/(?:^|\s)\/[\w-]*$/);
    if (!typed) return null;
    const slash = typed.text.startsWith('/') ? typed.from : typed.from + 1;
    for (let n: SyntaxNode | null = syntaxTree(context.state).resolveInner(slash, 1); n; n = n.parent)
      if (quiet.has(n.name)) return null;
    const query = context.state.sliceDoc(slash + 1, context.pos);
    if (!query) return { from: slash + 1, options: all, filter: false };
    const found = commands
      .map((command, i) => ({ command, i, score: matchScore(command, query) }))
      .filter((m) => m.score > 0)
      .sort((a, b) => b.score - a.score || a.i - b.i);
    if (!found.length) return null;
    return { from: slash + 1, options: found.map((m, n) => option(m.command, 99 - Math.min(n, 198), false)), filter: false };
  };

  return autocompletion({
    override: [source],
    icons: false,
    tooltipClass: () => 'milo-slash',
    maxRenderedOptions: 80,
  });
}
