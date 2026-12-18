import { describe, expect, it } from 'vitest';
import { builtinModules } from '../src/modules';
import type { MiloModule } from '../src/modules/api';
import { combine } from '../src/modules/registry';
import { builtinPresets } from '../src/settings/presets';
import { SettingsStore } from '../src/settings/store';

function memory(initial?: string) {
  const data = new Map<string, string>(initial ? [['milo.settings', initial]] : []);
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), data };
}

const definitions = combine(builtinModules).settings;
const store = (storage = memory()) => new SettingsStore(definitions, builtinPresets, storage);

describe('settings', () => {
  it('starts at the defaults, which match the Milo look', () => {
    const s = store();
    expect(s.get('appearance.size')).toBe(17);
    expect(s.get('notes.open')).toBe('hover');
    expect(s.currentPreset()).toBe('Milo');
  });

  it('accepts only allowed values', () => {
    const s = store();
    expect(s.set('appearance.size', 20)).toBe(true);
    expect(s.set('appearance.size', 99)).toBe(false);
    expect(s.set('appearance.accent', 'red')).toBe(false);
    expect(s.set('appearance.accent', '#AABBCC')).toBe(true);
    expect(s.set('notes.marker', 'star')).toBe(false);
    expect(s.set('nothing.here', 1)).toBe(false);
    expect(s.get('appearance.size')).toBe(20);
  });

  it('remembers values and ignores stored ones that no longer fit', () => {
    const storage = memory();
    store(storage).set('appearance.font', 'mono');
    expect(store(storage).get('appearance.font')).toBe('mono');
    const old = store(memory('{"values":{"appearance.size":500,"gone.key":1,"notes.marker":"dot"}}'));
    expect(old.get('appearance.size')).toBe(17);
    expect(old.get('notes.marker')).toBe('dot');
    expect(store(memory('not json')).get('appearance.size')).toBe(17);
  });

  it('applies, saves and deletes looks', () => {
    const storage = memory();
    const s = store(storage);
    s.applyPreset('Night');
    expect(s.get('appearance.theme')).toBe('dark');
    expect(s.currentPreset()).toBe('Night');

    s.set('appearance.size', 21);
    expect(s.currentPreset()).toBe(null);
    s.savePreset('  Mine ');
    expect(s.currentPreset()).toBe('Mine');
    s.applyPreset('Milo');
    expect(s.get('appearance.size')).toBe(17);
    s.applyPreset('Mine');
    expect(s.get('appearance.size')).toBe(21);

    expect(store(storage).presets().map((p) => p.name)).toContain('Mine');
    expect(() => s.savePreset('Night')).toThrow('built-in');
    expect(() => s.savePreset(' ')).toThrow('name');
    expect(s.deletePreset('Night')).toBe(false);
    expect(s.deletePreset('Mine')).toBe(true);
    expect(s.presets().map((p) => p.name)).not.toContain('Mine');
  });

  it('rejects modules whose settings clash or have bad defaults', () => {
    const module = (id: string, settingId: string, size: number): MiloModule => ({
      id,
      name: id,
      settings: [{ id: settingId, label: 'Size', type: 'number', default: size, min: 0, max: 10 }],
    });
    expect(() => combine([module('a', 'size', 5), module('a2', 'size', 5)])).not.toThrow();
    expect(() => combine([{ ...module('a', 'size', 5), settings: [...module('a', 'size', 5).settings!, ...module('a', 'size', 5).settings!] }])).toThrow('a.size');
    expect(() => combine([module('a', 'size', 50)])).toThrow('invalid default');
  });
});
