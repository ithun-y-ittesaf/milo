import type { MiloModule, RenderContext } from '../api';
import './style.css';

/** Callout types, by family. GitHub's five alerts and Obsidian's names all work. */
const families: Record<string, string[]> = {
  note: ['note', 'info', 'todo', 'abstract', 'summary', 'tldr'],
  tip: ['tip', 'hint', 'important'],
  success: ['success', 'check', 'done'],
  question: ['question', 'help', 'faq'],
  warning: ['warning', 'caution', 'attention'],
  danger: ['danger', 'error', 'failure', 'fail', 'missing', 'bug'],
  example: ['example'],
  quote: ['quote', 'cite'],
};
const familyOf = new Map(Object.entries(families).flatMap(([family, types]) => types.map((t) => [t, family])));
const glyphs: Record<string, string> = {
  note: 'i',
  tip: '✦',
  success: '✓',
  question: '?',
  warning: '!',
  danger: '✕',
  example: '◆',
  quote: '❝',
};

export interface Callout {
  type: string;
  /** "-" starts folded, "+" starts open but can fold, "" cannot fold. */
  fold: '' | '+' | '-';
  title: string;
  body: string;
}

/** A blockquote that starts with `[!type]`, or null for an ordinary quote. */
export function parseCallout(source: string): Callout | null {
  const lines = source.split('\n').map((line) => line.replace(/^[ \t]*>[ \t]?/, ''));
  const head = /^\[!([A-Za-z][\w-]*)\]([+-]?)[ \t]*(.*)$/.exec(lines[0]);
  if (!head) return null;
  return { type: head[1].toLowerCase(), fold: head[2] as Callout['fold'], title: head[3].trim(), body: lines.slice(1).join('\n') };
}

function renderCallout(content: string, element: HTMLElement, context: RenderContext) {
  const callout = JSON.parse(content) as Callout;
  const family = familyOf.get(callout.type) ?? 'note';
  element.className = 'milo-callout';
  element.dataset.callout = callout.type;
  element.dataset.family = family;

  const title = document.createElement('div');
  title.className = 'milo-callout-title';
  const icon = document.createElement('span');
  icon.className = 'milo-callout-icon';
  icon.textContent = glyphs[family];
  icon.setAttribute('aria-hidden', 'true');
  const label = document.createElement('span');
  label.className = 'milo-callout-label';
  const cleanups: (() => void)[] = [];
  if (callout.title) {
    cleanups.push(context.renderMarkdown(callout.title, label));
    const p = label.firstElementChild;
    if (label.childNodes.length === 1 && p?.tagName === 'P') p.replaceWith(...p.childNodes);
  } else label.textContent = callout.type[0].toUpperCase() + callout.type.slice(1);
  title.append(icon, label);
  element.append(title);

  const body = document.createElement('div');
  body.className = 'milo-callout-body';
  if (callout.body.trim()) {
    cleanups.push(context.renderMarkdown(callout.body, body));
    element.append(body);
  }

  if (callout.fold) {
    // Folding is only how it is drawn; the file is not changed.
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'milo-callout-fold';
    const set = (open: boolean) => {
      element.classList.toggle('milo-callout-folded', !open);
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Fold' : 'Unfold');
      toggle.textContent = open ? '▾' : '▸';
      context.layoutChanged();
    };
    toggle.addEventListener('click', () => set(element.classList.contains('milo-callout-folded')));
    set(callout.fold === '+');
    title.append(toggle);
  }
  return () => cleanups.forEach((cleanup) => cleanup());
}

const callout = (type: string, label: string, keywords = '') => ({
  label: `Callout: ${label}`,
  detail: `> [!${type}]`,
  keywords: `callout alert admonition box ${type} ${keywords}`,
  block: true,
  before: `> [!${type}]\n> `,
});

/**
 * Callouts: a quote whose first line is `> [!note]`, `> [!warning] Title` and
 * so on, drawn as a colored box. The same syntax GitHub and Obsidian show.
 */
export const callouts: MiloModule = {
  id: 'callouts',
  name: 'Callouts',
  renderers: [
    {
      node: 'Blockquote',
      display: 'block',
      cursorOffset: 2,
      // The source is readable as it is: no second copy under it while editing.
      preview: false,
      content(source) {
        const callout = parseCallout(source);
        return callout ? JSON.stringify(callout) : null;
      },
      render: renderCallout,
    },
  ],
  settings: [
    {
      id: 'style',
      label: 'Style',
      type: 'choice',
      default: 'tinted',
      options: [
        { value: 'tinted', label: 'Tinted' },
        { value: 'line', label: 'Line' },
      ],
    },
  ],
  commands: [
    callout('note', 'Note', 'info'),
    callout('tip', 'Tip', 'hint'),
    callout('important', 'Important'),
    callout('warning', 'Warning', 'caution'),
    callout('danger', 'Danger', 'error'),
    callout('example', 'Example'),
    callout('question', 'Question', 'faq'),
    callout('quote', 'Quote', 'cite'),
  ],
};
