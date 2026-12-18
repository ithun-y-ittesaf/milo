import type { MiloModule } from './api';
import { appearance } from './appearance';
import { embeds } from './embeds';
import { footnotes } from './footnotes';
import { math } from './math';

/** The modules Milo ships with. Removing one removes its feature, nothing else. */
export const builtinModules: readonly MiloModule[] = [appearance, math, footnotes, embeds];
