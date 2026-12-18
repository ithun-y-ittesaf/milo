import type { Setting } from '../modules/api';
import './panel.css';
import type { SettingDefinition, SettingsStore } from './store';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function button(text: string, className: string, onPress: () => void): HTMLButtonElement {
  const node = el('button', className, text);
  node.type = 'button';
  node.addEventListener('click', onPress);
  return node;
}

const formatNumber = (value: number) => String(Number(value.toFixed(2)));

/** The Customize panel, built from the settings that modules declare. */
export function createSettingsPanel(store: SettingsStore, onClose: () => void) {
  const dialog = el('dialog', 'milo-settings');
  dialog.setAttribute('aria-label', 'Customize');
  const body = el('div', 'milo-settings-body');
  dialog.append(body);
  const updates: (() => void)[] = [];

  const header = el('header');
  header.append(el('h2', '', 'Customize'), button('Done', 'milo-button', () => dialog.close()));
  body.append(header);

  // Looks
  body.append(el('h3', '', 'Looks'));
  const presets = el('div', 'milo-presets');
  presets.setAttribute('role', 'group');
  presets.setAttribute('aria-label', 'Looks');
  updates.push(() => {
    const current = store.currentPreset();
    presets.replaceChildren(
      ...store.presets().map((preset) => {
        const chip = el('div', 'milo-preset');
        if (preset.name === current) chip.dataset.current = '';
        const apply = button(preset.name, '', () => store.applyPreset(preset.name));
        apply.setAttribute('aria-pressed', String(preset.name === current));
        chip.append(apply);
        if (!preset.builtin) {
          const remove = button('×', 'milo-preset-delete', () => store.deletePreset(preset.name));
          remove.setAttribute('aria-label', `Delete ${preset.name}`);
          chip.append(remove);
        }
        return chip;
      }),
    );
  });
  const saveRow = el('div', 'milo-save');
  const name = el('input');
  name.type = 'text';
  name.placeholder = 'Name this look';
  name.setAttribute('aria-label', 'Name for the current look');
  const error = el('p', 'milo-settings-error');
  error.setAttribute('role', 'status');
  const save = () => {
    try {
      store.savePreset(name.value);
      name.value = '';
      error.textContent = '';
    } catch (e) {
      error.textContent = e instanceof Error ? e.message : String(e);
    }
  };
  name.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') save();
  });
  saveRow.append(name, button('Save', 'milo-button', save));
  body.append(presets, saveRow, error);

  // One section per module, in the order the modules are listed.
  const groups = new Map<string, SettingDefinition[]>();
  for (const definition of store.definitions)
    groups.set(definition.module, [...(groups.get(definition.module) ?? []), definition]);
  let count = 0;
  for (const [module, definitions] of groups) {
    const section = el('section');
    section.append(el('h3', '', module));
    for (const definition of definitions) {
      const row = el('div', 'milo-row');
      const id = `milo-setting-${count++}`;
      const label = el('label', '', definition.setting.label);
      label.id = `${id}-label`;
      label.htmlFor = id;
      row.append(label, control(definition, id));
      section.append(row);
    }
    body.append(section);
  }

  const footer = el('footer');
  footer.append(button('Reset to defaults', 'milo-button', () => store.reset()));
  body.append(footer);

  function control({ key, setting }: SettingDefinition, id: string): HTMLElement {
    if (setting.type === 'choice') return choice(key, setting, id);
    if (setting.type === 'color') return color(key, setting, id);
    return number(key, setting, id);
  }

  function choice(key: string, setting: Setting, id: string) {
    const group = el('div', 'milo-segmented');
    group.id = id;
    group.setAttribute('role', 'radiogroup');
    group.setAttribute('aria-labelledby', `${id}-label`);
    const options = (setting.options ?? []).map((option) => {
      const item = button(option.label, '', () => store.set(key, option.value));
      item.setAttribute('role', 'radio');
      item.dataset.value = option.value;
      return item;
    });
    group.append(...options);
    updates.push(() => {
      for (const item of options) item.setAttribute('aria-checked', String(item.dataset.value === store.get(key)));
    });
    return group;
  }

  function color(key: string, setting: Setting, id: string) {
    const group = el('div', 'milo-swatches');
    group.setAttribute('role', 'radiogroup');
    group.setAttribute('aria-labelledby', `${id}-label`);
    const auto = button('Auto', 'milo-swatch milo-swatch-auto', () => store.set(key, ''));
    auto.setAttribute('role', 'radio');
    auto.dataset.value = '';
    const swatches = (setting.swatches ?? []).map((value) => {
      const swatch = button('', 'milo-swatch', () => store.set(key, value));
      swatch.setAttribute('role', 'radio');
      swatch.setAttribute('aria-label', value);
      swatch.style.background = value;
      swatch.dataset.value = value;
      return swatch;
    });
    // A swatch-shaped wrapper around the system color picker.
    const customSwatch = el('label', 'milo-swatch milo-swatch-custom');
    customSwatch.title = 'Custom color';
    const custom = el('input');
    custom.type = 'color';
    custom.id = id;
    custom.setAttribute('aria-label', 'Custom color');
    custom.addEventListener('input', () => store.set(key, custom.value));
    customSwatch.append(custom);
    group.append(auto, ...swatches, customSwatch);
    updates.push(() => {
      const value = String(store.get(key) ?? '');
      let known = false;
      for (const item of [auto, ...swatches]) {
        const match = item.dataset.value?.toLowerCase() === value.toLowerCase();
        known ||= match;
        item.setAttribute('aria-checked', String(match));
      }
      customSwatch.toggleAttribute('data-checked', !known);
      customSwatch.style.background = known ? '' : value;
      if (value) custom.value = value;
    });
    return group;
  }

  function number(key: string, setting: Setting, id: string) {
    const wrap = el('div', 'milo-range');
    const range = el('input');
    range.type = 'range';
    range.id = id;
    range.min = String(setting.min ?? 0);
    range.max = String(setting.max ?? 100);
    range.step = String(setting.step ?? 1);
    const output = el('output');
    output.htmlFor.add(id);
    range.addEventListener('input', () => store.set(key, Number(range.value)));
    wrap.append(range, output);
    updates.push(() => {
      const value = Number(store.get(key));
      range.value = String(value);
      output.textContent = `${formatNumber(value)}${setting.unit && setting.unit !== 'rem' ? ` ${setting.unit}` : ''}`;
    });
    return wrap;
  }

  const refresh = () => updates.forEach((update) => update());
  store.subscribe(refresh);
  refresh();

  dialog.addEventListener('close', onClose);
  // A click on the backdrop, outside the panel, closes it.
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
  document.body.append(dialog);

  return {
    open() {
      if (!dialog.open) dialog.showModal();
    },
  };
}
