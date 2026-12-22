import type { MiloModule } from '../api';
import './style.css';

/** How the page looks. Only settings: the styles read the values. */
export const appearance: MiloModule = {
  id: 'appearance',
  name: 'Appearance',
  settings: [
    {
      id: 'theme',
      label: 'Theme',
      type: 'choice',
      default: 'system',
      options: [
        { value: 'system', label: 'Auto' },
        { value: 'light', label: 'Light' },
        { value: 'dark', label: 'Dark' },
      ],
    },
    {
      id: 'accent',
      label: 'Accent',
      type: 'color',
      default: '',
      swatches: ['#2f6f62', '#3b5b9a', '#8a4fa0', '#b5523b', '#a8791c', '#6b6b6b'],
    },
    {
      id: 'font',
      label: 'Font',
      type: 'choice',
      default: 'serif',
      options: [
        { value: 'serif', label: 'Serif' },
        { value: 'sans', label: 'Sans' },
        { value: 'mono', label: 'Mono' },
      ],
    },
    { id: 'size', label: 'Text size', type: 'number', default: 17, min: 13, max: 24, step: 1, unit: 'px' },
    { id: 'width', label: 'Line width', type: 'number', default: 46, min: 30, max: 70, step: 2, unit: 'rem' },
    { id: 'spacing', label: 'Line spacing', type: 'number', default: 1.65, min: 1.3, max: 2.1, step: 0.05 },
    {
      id: 'outline',
      label: 'Outline',
      type: 'choice',
      default: 'show',
      options: [
        { value: 'show', label: 'Shown' },
        { value: 'hide', label: 'Hidden' },
      ],
    },
  ],
};
