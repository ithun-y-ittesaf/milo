import { base, keyName } from 'w3c-keyname';

/** Keys are written in CodeMirror's notation, such as "Mod-Shift-s". */
export const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

const macSymbols: Record<string, string> = { Mod: '⌘', Cmd: '⌘', Meta: '⌘', Ctrl: '⌃', Alt: '⌥', Shift: '⇧' };
const otherNames: Record<string, string> = { Mod: 'Ctrl', Cmd: 'Ctrl', Meta: 'Win', Ctrl: 'Ctrl', Alt: 'Alt', Shift: 'Shift' };
const keyNames: Record<string, string> = {
  Enter: '↵', Escape: 'Esc', Backspace: '⌫', Delete: 'Del',
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
};
const macOrder = ['Ctrl', 'Alt', 'Shift', 'Mod', 'Cmd', 'Meta'];
const order = ['Mod', 'Ctrl', 'Alt', 'Shift', 'Meta'];

/** Splits on dashes, except a last one, which is the "-" key. */
const split = (key: string) => {
  const modifiers = key.split(/-(?!$)/);
  return { base: modifiers.pop()!, modifiers };
};

/** "Mod-Shift-s" as the keys to press on this system: "⇧⌘S" or "Ctrl+Shift+S". */
export function formatKey(key: string, onMac = isMac): string {
  const { base, modifiers } = split(key);
  const name = keyNames[base] ?? (base.length === 1 ? base.toUpperCase() : base);
  if (onMac) {
    modifiers.sort((a, b) => macOrder.indexOf(a) - macOrder.indexOf(b));
    return modifiers.map((p) => macSymbols[p] ?? p).join('') + name;
  }
  return [...modifiers.map((p) => otherNames[p] ?? p), name].join('+');
}

/** One spelling per combination, so two can be compared. */
export function normalizeKey(key: string, onMac = isMac): string {
  const { base, modifiers } = split(key);
  const same: Record<string, string> = onMac ? { Cmd: 'Mod', Meta: 'Mod' } : { Ctrl: 'Mod', Cmd: 'Mod' };
  const names = new Set(modifiers.map((m) => same[m] ?? m));
  return [...order.filter((m) => names.has(m)), base].join('-');
}

type KeyPress = Pick<KeyboardEvent, 'key' | 'keyCode' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey'>;

const withModifiers = (event: KeyPress, key: string, shift: boolean, onMac: boolean) =>
  normalizeKey(
    [event.metaKey && 'Meta', event.ctrlKey && 'Ctrl', event.altKey && 'Alt', shift && 'Shift', key]
      .filter((part) => part !== false)
      .join('-'),
    onMac,
  );

/** The combination being pressed, or null while only modifiers are down. */
export function keyOf(event: KeyPress, onMac = isMac): string | null {
  const name = keyName(event as KeyboardEvent);
  if (/^(Shift|Control|Alt|AltGraph|Meta|OS|CapsLock|Fn|Unidentified)$/.test(name)) return null;
  // With modifiers down a key can type something else ("ß" for ⌥S), so go by the key itself.
  const key = name === ' ' ? 'Space' : name.length === 1 ? (base[event.keyCode] ?? name.toLowerCase()) : name;
  return withModifiers(event, key, event.shiftKey, onMac);
}

/** Whether an event is this combination, also where typing the character itself takes Shift. */
export function isKey(event: KeyPress, key: string, onMac = isMac): boolean {
  if (!key) return false;
  const wanted = normalizeKey(key, onMac);
  return keyOf(event, onMac) === wanted || withModifiers(event, event.key, false, onMac) === wanted;
}

/** Keys the system or every text field relies on. */
const reserved: Record<string, string> = {
  'Mod-c': 'Copy', 'Mod-x': 'Cut', 'Mod-v': 'Paste', 'Mod-a': 'Select all', 'Mod-q': 'Quit',
};
const macReserved: Record<string, string> = { 'Mod-h': 'Hide Milo', 'Mod-Alt-h': 'Hide others' };

/** Why a combination cannot be a shortcut, or null if it can. */
export function refusal(key: string, onMac = isMac): string | null {
  const taken = reserved[key] ?? (onMac ? macReserved[key] : undefined);
  if (taken) return `${formatKey(key, onMac)} is always ${taken}.`;
  const { base, modifiers } = split(key);
  if (base === 'Dead') return 'That key starts an accent. Try another.';
  if (base === 'Tab' || /^F\d+$/.test(base)) return null;
  const typed = base.length === 1 || base === 'Space';
  // ⌥ with a letter types a character on macOS.
  const strong = modifiers.some((m) => m === 'Mod' || m === 'Ctrl' || m === 'Meta' || (m === 'Alt' && !(onMac && typed)));
  if (strong) return null;
  return onMac ? `Add ⌘ or ⌃${typed ? '' : ' or ⌥'} to that key.` : 'Add Ctrl or Alt to that key.';
}
