import { isValid, type SettingDefinition } from '../settings/store';
import type { KeyBinding, MarkdownConfig, MiloModule, Renderer } from './api';

export interface Combined {
  syntax: MarkdownConfig[];
  renderers: Renderer[];
  keys: KeyBinding[];
  settings: SettingDefinition[];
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
  return {
    syntax: modules.flatMap((m) => m.syntax ?? []),
    renderers: modules.flatMap((m) => m.renderers ?? []),
    keys: modules.flatMap((m) => m.keys ?? []),
    settings,
  };
}
