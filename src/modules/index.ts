import type { MiloModule } from './api';
import { appearance } from './appearance';
import { callouts } from './callouts';
import { embeds } from './embeds';
import { footnotes } from './footnotes';
import { math } from './math';
import { tables } from './tables';

/** The modules Milo ships with. Removing one removes its feature, nothing else. */
export const builtinModules: readonly MiloModule[] = [appearance, math, tables, callouts, footnotes, embeds];
