import type { Values } from './store';

/** Looks that ship with Milo. Each lists only what differs from the defaults. */
export const builtinPresets: Record<string, Values> = {
  Milo: {},
  Night: { 'appearance.theme': 'dark' },
  Academic: { 'appearance.width': 40, 'appearance.spacing': 1.8, 'appearance.accent': '#3b5b9a' },
  Typewriter: { 'appearance.font': 'mono', 'appearance.size': 16, 'appearance.accent': '#b5523b' },
  Quiet: { 'appearance.font': 'sans', 'appearance.accent': '#6b6b6b', 'notes.marker': 'dot', 'notes.open': 'click' },
};
