import { describe, expect, it } from 'vitest';
import { editKeys, formattingKeys } from '../src/editor/setup';
import { builtinModules } from '../src/modules';
import { combine } from '../src/modules/registry';
import { isKey, keyOf, normalizeKey, refusal } from '../src/shortcuts/keys';
import { ShortcutStore } from '../src/shortcuts/store';

const press = (key: string, keyCode: number, modifiers: object = {}) => ({
  key, keyCode, metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...modifiers,
});

describe('reading keys', () => {
  it('names a combination by the key, not by what it types', () => {
    expect(keyOf(press('b', 66, { metaKey: true }), true)).toBe('Mod-b');
    expect(keyOf(press('ß', 83, { metaKey: true, altKey: true }), true)).toBe('Mod-Alt-s');
    expect(keyOf(press('b', 66, { ctrlKey: true }), true)).toBe('Ctrl-b');
    expect(keyOf(press('B', 66, { ctrlKey: true, shiftKey: true }), false)).toBe('Mod-Shift-b');
    expect(keyOf(press('ArrowRight', 39, { metaKey: true, altKey: true }), true)).toBe('Mod-Alt-ArrowRight');
    expect(keyOf(press('Meta', 91, { metaKey: true }), true)).toBeNull();
  });
  it('compares combinations however they are spelled', () => {
    expect(normalizeKey('Shift-Mod--', true)).toBe('Mod-Shift--');
    expect(normalizeKey('Ctrl-x', false)).toBe('Mod-x');
    // "/" is Shift+7 on some keyboards.
    expect(isKey(press('/', 55, { metaKey: true, shiftKey: true }), 'Mod-/', true)).toBe(true);
    expect(isKey(press('/', 191, { metaKey: true }), 'Mod-/', true)).toBe(true);
    expect(isKey(press('/', 191), 'Mod-/', true)).toBe(false);
  });
  it('refuses keys needed for typing or by the system', () => {
    expect(refusal('b', true)).toMatch('Add ⌘');
    expect(refusal('Alt-b', true)).toMatch('Add ⌘');
    expect(refusal('Shift-ArrowUp', true)).toMatch('Add ⌘');
    expect(refusal('Mod-c', true)).toMatch('Copy');
    for (const key of ['Mod-j', 'Ctrl-j', 'Tab', 'Shift-Tab', 'F5', 'Alt-ArrowUp']) expect(refusal(key, true)).toBeNull();
    expect(refusal('Alt-b', false)).toBeNull();
  });
});

describe('chosen shortcuts', () => {
  const definitions = [
    { id: 'a', label: 'A', key: 'Mod-a' },
    { id: 'b', label: 'B', key: 'Mod-b' },
  ];
  const make = () => {
    const data = new Map<string, string>();
    const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
    return { store: new ShortcutStore(definitions, storage), storage };
  };

  it('remembers changes and removals', () => {
    const { store, storage } = make();
    store.set('a', 'Mod-j');
    store.set('b', '');
    const again = new ShortcutStore(definitions, storage);
    expect([again.get('a'), again.get('b')]).toEqual(['Mod-j', '']);
    again.reset('b');
    expect(again.get('b')).toBe('Mod-b');
    again.resetAll();
    expect(again.anyChanged).toBe(false);
    expect(again.get('a')).toBe('Mod-a');
  });
  it('never leaves two shortcuts on the same keys', () => {
    const { store } = make();
    expect(store.usedBy('Mod-b', 'a')?.id).toBe('b');
    store.set('a', 'Mod-b');
    expect([store.get('a'), store.get('b')]).toEqual(['Mod-b', '']);
    store.set('b', 'Mod-b');
    expect([store.get('a'), store.get('b')]).toEqual(['', 'Mod-b']);
  });
  it('ignores unreadable storage', () => {
    const store = new ShortcutStore(definitions, { getItem: () => '{nope', setItem() {} });
    expect(store.get('a')).toBe('Mod-a');
  });
  it('ships defaults that do not clash', () => {
    const keys = [...formattingKeys, ...editKeys, ...combine(builtinModules).keys].filter((k) => k.label);
    expect(keys.every((k) => k.id)).toBe(true);
    const spelled = keys.map((k) => normalizeKey(k.key!));
    expect(new Set(spelled).size).toBe(spelled.length);
  });
});
