import { normalizeKey } from './keys';

export interface ShortcutDefinition {
  id: string;
  label: string;
  /** The keys it has until the user changes them. */
  key: string;
}

const STORAGE_KEY = 'milo.shortcuts';

/** The keys of every shortcut: the user's choices over the defaults. */
export class ShortcutStore {
  private byId: Map<string, ShortcutDefinition>;
  /** Only what the user changed. An empty string means no keys. */
  private chosen = new Map<string, string>();
  private listeners = new Set<() => void>();

  constructor(
    readonly definitions: readonly ShortcutDefinition[],
    private storage: Pick<Storage, 'getItem' | 'setItem'> | null,
  ) {
    this.byId = new Map(definitions.map((d) => [d.id, { ...d, key: normalizeKey(d.key) }]));
    try {
      const saved = JSON.parse(storage?.getItem(STORAGE_KEY) ?? '{}');
      for (const [id, key] of Object.entries(saved ?? {}))
        if (this.byId.has(id) && typeof key === 'string') this.chosen.set(id, key);
    } catch {
      // Unreadable choices fall back to the defaults.
    }
  }

  /** The keys in use, or an empty string. A default gives way to the same keys chosen elsewhere. */
  get = (id: string): string => {
    const chosen = this.chosen.get(id);
    if (chosen !== undefined) return chosen;
    const key = this.byId.get(id)?.key ?? '';
    return [...this.chosen.values()].includes(key) ? '' : key;
  };

  isChanged = (id: string) => this.chosen.has(id);

  get anyChanged() {
    return this.chosen.size > 0;
  }

  /** Another shortcut that already has these keys. */
  usedBy(key: string, except: string): ShortcutDefinition | undefined {
    return this.definitions.find((d) => d.id !== except && key && this.get(d.id) === key);
  }

  /** Gives a shortcut these keys, taking them from any other. Empty for none. */
  set(id: string, key: string) {
    const definition = this.byId.get(id);
    if (!definition) return;
    if (key) for (const [other, theirs] of this.chosen) if (theirs === key) this.chosen.set(other, '');
    if (key === definition.key) this.chosen.delete(id);
    else this.chosen.set(id, key);
    this.changed();
  }

  reset(id: string) {
    if (this.chosen.delete(id)) this.changed();
  }

  resetAll() {
    this.chosen.clear();
    this.changed();
  }

  subscribe(listener: () => void) {
    this.listeners.add(listener);
  }

  private changed() {
    try {
      this.storage?.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(this.chosen)));
    } catch {
      // Not being able to save must not break editing.
    }
    for (const listener of this.listeners) listener();
  }
}
