import type { Setting, SettingValue } from '../modules/api';

export interface SettingDefinition {
  /** "module.id" */
  key: string;
  /** The module's display name, for grouping. */
  module: string;
  setting: Setting;
}

export type Values = Record<string, SettingValue>;

export interface Preset {
  name: string;
  values: Values;
  builtin: boolean;
}

const STORAGE_KEY = 'milo.settings';

export function isValid(setting: Setting, value: unknown): value is SettingValue {
  switch (setting.type) {
    case 'choice':
      return typeof value === 'string' && !!setting.options?.some((o) => o.value === value);
    case 'color':
      return typeof value === 'string' && (value === '' || /^#[0-9a-f]{6}$/i.test(value));
    case 'number':
      return (
        typeof value === 'number' &&
        Number.isFinite(value) &&
        (setting.min === undefined || value >= setting.min) &&
        (setting.max === undefined || value <= setting.max)
      );
  }
}

/** Current values and saved looks. Anything stored that no longer fits is ignored. */
export class SettingsStore {
  private byKey: Map<string, SettingDefinition>;
  private values: Values = {};
  private custom: Record<string, Values> = {};
  private listeners = new Set<() => void>();

  constructor(
    readonly definitions: SettingDefinition[],
    private builtins: Record<string, Values>,
    private storage: Pick<Storage, 'getItem' | 'setItem'> | null,
  ) {
    this.byKey = new Map(definitions.map((d) => [d.key, d]));
    try {
      const saved = JSON.parse(storage?.getItem(STORAGE_KEY) ?? '{}');
      this.values = this.clean(saved?.values);
      for (const [name, values] of Object.entries(saved?.presets ?? {}))
        if (!(name in builtins)) this.custom[name] = this.clean(values);
    } catch {
      // Unreadable settings fall back to defaults.
    }
  }

  private clean(values: unknown): Values {
    const out: Values = {};
    if (values && typeof values === 'object')
      for (const [key, value] of Object.entries(values)) {
        const definition = this.byKey.get(key);
        if (definition && isValid(definition.setting, value)) out[key] = value;
      }
    return out;
  }

  get = (key: string): SettingValue | undefined => {
    const definition = this.byKey.get(key);
    return definition ? (this.values[key] ?? definition.setting.default) : undefined;
  };

  all(): Values {
    return Object.fromEntries(this.definitions.map((d) => [d.key, this.get(d.key)!]));
  }

  /** Returns false if the value is not allowed. */
  set(key: string, value: SettingValue): boolean {
    const definition = this.byKey.get(key);
    if (!definition || !isValid(definition.setting, value)) return false;
    if (this.get(key) !== value) {
      this.values[key] = value;
      this.changed();
    }
    return true;
  }

  reset() {
    this.values = {};
    this.changed();
  }

  presets(): Preset[] {
    return [
      ...Object.entries(this.builtins).map(([name, values]) => ({ name, values, builtin: true })),
      ...Object.entries(this.custom).map(([name, values]) => ({ name, values, builtin: false })),
    ];
  }

  applyPreset(name: string): boolean {
    const values = this.builtins[name] ?? this.custom[name];
    if (!values) return false;
    this.values = this.clean(values);
    this.changed();
    return true;
  }

  savePreset(name: string) {
    const trimmed = name.trim();
    if (!trimmed) throw new Error('Give the look a name.');
    if (trimmed in this.builtins) throw new Error(`"${trimmed}" is a built-in look. Pick another name.`);
    this.custom[trimmed] = this.all();
    this.changed();
  }

  deletePreset(name: string): boolean {
    if (!(name in this.custom)) return false;
    delete this.custom[name];
    this.changed();
    return true;
  }

  /** The look whose values match the current ones exactly, if any. */
  currentPreset(): string | null {
    const now = this.all();
    for (const preset of this.presets()) {
      const values = this.clean(preset.values);
      if (this.definitions.every((d) => (values[d.key] ?? d.setting.default) === now[d.key])) return preset.name;
    }
    return null;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private changed() {
    try {
      this.storage?.setItem(STORAGE_KEY, JSON.stringify({ values: this.values, presets: this.custom }));
    } catch {
      // Not being able to save settings must not break editing.
    }
    for (const listener of this.listeners) listener();
  }
}

/** Puts every setting on the page as a data attribute and, for colors and numbers, a CSS variable. */
export function applySettings(store: SettingsStore, root: HTMLElement) {
  for (const { key, setting } of store.definitions) {
    const name = key.replace(/\./g, '-');
    const value = store.get(key)!;
    root.setAttribute(`data-${name}`, String(value));
    if (setting.type === 'choice') continue;
    const css = setting.type === 'number' ? `${value}${setting.unit ?? ''}` : String(value);
    if (css) root.style.setProperty(`--${name}`, css);
    else root.style.removeProperty(`--${name}`);
  }
}
