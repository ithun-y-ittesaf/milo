import { isValid, type SettingDefinition } from '../settings/store';
import type { MarkdownConfig, MiloModule, ModuleKey, Renderer, SlashCommand } from './api';

export interface Combined {
  syntax: MarkdownConfig[];
  renderers: Renderer[];
  /** Every key; the ids of labelled ones become "module.id". */
  keys: ModuleKey[];
  settings: SettingDefinition[];
  /** Slash commands, each with the name of the module that adds it. */
  commands: (SlashCommand & { module: string })[];
  /** Labelled keys, for Keyboard Shortcuts. */
  shortcuts: { module: string; id: string; key: string; label: string }[];
}

/** Merges modules, refusing clashes that would otherwise fail silently. */
export function combine(modules: readonly MiloModule[]): Combined {
  const ids = new Set<string>();
  const nodes = new Set<string>();
  for (const module of modules) {
    if (ids.has(module.id)) throw new Error(`Two modules are called "${module.id}".`);
    ids.add(module.id);
    for (const { node } of module.renderers ?? []) {
      if (nodes.has(node)) throw new Error(`Two renderers draw "${node}".`);
      nodes.add(node);
    }
  }
  const settings: SettingDefinition[] = [];
  const keys = new Set<string>();
  for (const module of modules) {
    for (const setting of module.settings ?? []) {
      const key = `${module.id}.${setting.id}`;
      if (keys.has(key)) throw new Error(`Two settings are called "${key}".`);
      if (!isValid(setting, setting.default)) throw new Error(`Setting "${key}" has an invalid default.`);
      keys.add(key);
      settings.push({ key, module: module.name, setting });
    }
  }
  const shortcuts: Combined['shortcuts'] = [];
  const bindings: ModuleKey[] = [];
  for (const module of modules) {
    for (const binding of module.keys ?? []) {
      if (!binding.label || !binding.key) {
        bindings.push({ ...binding, id: undefined });
        continue;
      }
      if (!binding.id) throw new Error(`The shortcut "${binding.label}" of "${module.id}" needs an id.`);
      const id = `${module.id}.${binding.id}`;
      if (shortcuts.some((s) => s.id === id)) throw new Error(`Two shortcuts are called "${id}".`);
      bindings.push({ ...binding, id });
      shortcuts.push({ module: module.name, id, key: binding.key, label: binding.label });
    }
  }
  return {
    syntax: modules.flatMap((m) => m.syntax ?? []),
    renderers: modules.flatMap((m) => m.renderers ?? []),
    keys: bindings,
    settings,
    commands: modules.flatMap((m) => (m.commands ?? []).map((c) => ({ ...c, module: m.name }))),
    shortcuts,
  };
}
