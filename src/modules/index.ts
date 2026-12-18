import type { MiloModule } from './api';
import { footnotes } from './footnotes';
import { math } from './math';

/** The modules Milo ships with. Removing one removes its feature, nothing else. */
export const builtinModules: readonly MiloModule[] = [math, footnotes];
