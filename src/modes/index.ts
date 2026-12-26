import type { Game } from '../game.ts';
import type { Mode } from '../types.ts';
import { Cubes } from './cubes.ts';
import { Sabers } from './sabers.ts';
export const modes = (g: Game): Mode[] => [new Cubes(g), new Sabers(g)];
