import type { MiloModule } from '../api';

/** Shows `++Ctrl++` as a key cap. Not enabled: a template for new modules. */
export const kbd: MiloModule = {
  id: 'kbd',
  name: 'Keyboard keys',
  syntax: [
    {
      defineNodes: ['Kbd'],
      parseInline: [
        {
          name: 'Kbd',
          parse(cx, next, pos) {
            if (next !== 43 || cx.char(pos + 1) !== 43) return -1; // "++"
            const length = cx.slice(pos + 2, cx.end).indexOf('++');
            return length < 1 ? -1 : cx.addElement(cx.elt('Kbd', pos, pos + length + 4));
          },
        },
      ],
    },
  ],
  renderers: [
    {
      node: 'Kbd',
      display: 'inline',
      cursorOffset: 2,
      content: (source) => source.slice(2, -2),
      render(key, element) {
        element.append(Object.assign(document.createElement('kbd'), { textContent: key }));
      },
    },
  ],
  settings: [
    {
      id: 'style',
      label: 'Key style',
      type: 'choice',
      default: 'outline',
      options: [
        { value: 'outline', label: 'Outline' },
        { value: 'filled', label: 'Filled' },
      ],
    },
  ],
};
