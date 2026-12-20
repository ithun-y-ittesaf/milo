import type { MiloModule } from '../api';
import { parseImage } from './kinds';
import { renderEmbed } from './render';
import './style.css';

/**
 * Embeds use Markdown's image syntax, `![caption](file)`, so they stay portable.
 * Images and audio play in place; notes and code files show their contents;
 * PDFs and other files show a card that opens them.
 */
export const embeds: MiloModule = {
  id: 'embeds',
  name: 'Embeds',
  renderers: [
    {
      node: 'Image',
      display: 'block',
      cursorOffset: 2,
      content(source) {
        const image = parseImage(source);
        return image?.src ? `${image.src}\n${image.alt}` : null;
      },
      render: renderEmbed,
    },
  ],
  commands: [
    { label: 'Image or file', detail: '![](file)', keywords: 'embed picture photo audio pdf attach', before: '![](', after: ')' },
  ],
};
