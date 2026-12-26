/**
 * Obstacles and levels. One lane, seen from the front, in units of the player's own standing height (see body.ts).
 * All shapes are written for the player on the RIGHT, whose way out is to the right; the left lane gets the mirror image,
 * so nobody is ever sent towards the other player.
 */
import type { Bar } from './judge.ts';
import type { PoseName } from './body.ts';

export type Move = 'duck' | 'side' | 'thin' | 'low side';
export interface Shape {
  name: string;
  bars: Bar[];
  /** what the shape looks like on 3 and on 2; from 1 on it is always `bars` */
  on3?: Bar[]; on2?: Bar[];
  /** intended way out, as poses for the right-hand player */
  way: PoseName; move: Move; say: string;
}
const b = (x1: number, y1: number, x2: number, y2: number, w = 0.07): Bar => ({ x1, y1, x2, y2, w });
const L = -0.6, R = 0.6, TOP = 1.28, LOW = 0.12;
/** short posts left and right: duck in the middle, not at the side */
const SIDES = [b(-0.34, LOW, -0.34, 0.5, 0.06), b(0.34, LOW, 0.34, 0.5, 0.06)];

export const SHAPES = {
  // ------ easy: nothing moves
  beam: { name: 'Low beam', bars: [b(L, 0.82, R, 0.82, 0.08)], way: 'duck', move: 'duck', say: 'Duck' },
  x: { name: 'The X', bars: [b(L, 1.28, R, 0.44, 0.08), b(R, 1.28, L, 0.44, 0.08)], way: 'duck', move: 'duck', say: 'Duck under the middle' },
  roof: { name: 'Roof', bars: [b(0, 0.88, L, 0.44), b(0, 0.88, R, 0.44), b(0, 0.88, 0, TOP, 0.06)], way: 'duck', move: 'duck', say: 'Duck, elbows in' },
  post: { name: 'The post', bars: [b(-0.02, LOW, -0.02, TOP, 0.09)], way: 'stepLeft', move: 'side', say: 'Out of the middle' },
  fence: { name: 'Fence', bars: [b(L, 1.04, 0.05, 1.04), b(L, 0.78, 0.05, 0.78), b(L, 0.52, 0.05, 0.52), b(0.05, LOW, 0.05, TOP)], way: 'stepLeft', move: 'side', say: 'To the open side' },
  slant: { name: 'Slant', bars: [b(-0.34, LOW, 0.17, TOP, 0.08), b(0.3, LOW, 0.6, 0.84, 0.08)], way: 'leanLeft', move: 'side', say: 'Lean with the beams' },
  gate: { name: 'Narrow gate', bars: [b(-0.222, LOW, -0.222, TOP), b(0.222, LOW, 0.222, TOP), b(-0.222, 0.47, -0.2, 0.47, 0.12), b(0.222, 0.47, 0.2, 0.47, 0.12), b(-0.222, 0.24, -0.17, 0.24, 0.08), b(0.222, 0.24, 0.17, 0.24, 0.08)], way: 'thin', move: 'thin', say: 'Arms up, stand thin' },
  stocks: { name: 'Hands up', bars: [b(L, 0.47, -0.2, 0.47, 0.12), b(0.2, 0.47, R, 0.47, 0.12), b(L, 0.24, -0.17, 0.24, 0.08), b(0.17, 0.24, R, 0.24, 0.08)], way: 'thin', move: 'thin', say: 'Hands up, stand tall' },
  // ------ medium: it moves on 3 and 2 and is still from 1 on
  drop: { name: 'Falling beam', bars: [b(L, 0.7, R, 0.7, 0.08), ...SIDES], on3: [b(L, 0.98, R, 0.98, 0.08), ...SIDES], on2: [b(L, 0.84, R, 0.84, 0.08), ...SIDES], way: 'squat', move: 'duck', say: 'Lower. Lower.' },
  mill: { name: 'The mill', bars: [b(L, 1.06, R, 0.52), b(R, 1.06, L, 0.52), ...SIDES], on3: [b(L, 0.79, R, 0.79), b(0, 1.24, 0, 0.34), ...SIDES], on2: [b(-0.55, 1.0, 0.55, 0.58), b(0.26, 1.26, -0.26, 0.32), ...SIDES], way: 'squat', move: 'duck', say: 'Under the wheel' },
  door: { name: 'Side door', bars: [b(0.055, LOW, 0.055, TOP), b(0.515, LOW, 0.515, TOP), b(0.055, 0.34, 0.105, 0.34), b(0.515, 0.34, 0.465, 0.34), b(L, 0.92, 0.055, 0.92), b(L, 0.5, 0.055, 0.5)], way: 'stepLeft', move: 'side', say: 'Into the gap, arms in' },
  slide: { name: 'Sliding door', bars: [b(0.055, LOW, 0.055, TOP), b(0.515, LOW, 0.515, TOP), b(0.055, 0.34, 0.105, 0.34), b(0.515, 0.34, 0.465, 0.34), b(L, 0.92, 0.055, 0.92), b(L, 0.5, 0.055, 0.5)], on3: [b(-0.23, LOW, -0.23, TOP), b(0.23, LOW, 0.23, TOP), b(-0.23, 0.34, -0.18, 0.34), b(0.23, 0.34, 0.18, 0.34), b(L, 0.92, -0.23, 0.92), b(L, 0.5, -0.23, 0.5)], on2: [b(-0.09, LOW, -0.09, TOP), b(0.37, LOW, 0.37, TOP), b(-0.09, 0.34, -0.04, 0.34), b(0.37, 0.34, 0.32, 0.34), b(L, 0.92, -0.09, 0.92), b(L, 0.5, -0.09, 0.5)], way: 'stepLeft', move: 'side', say: 'Follow the gap' },
  corner: { name: 'Corner', bars: [b(L, 0.74, R, 0.74, 0.08), b(0.04, LOW, 0.04, 0.74), b(L, 0.42, 0.04, 0.42)], way: 'lowLeft', move: 'low side', say: 'Down and to the side' },
  // ------ hard: less room, more to do
  lowx: { name: 'Low X', bars: [b(L, 0.98, R, 0.42, 0.07), b(R, 0.98, L, 0.42, 0.07), ...SIDES], way: 'squat', move: 'duck', say: 'All the way down' },
  cage: { name: 'The cage', bars: [b(-0.215, LOW, -0.215, TOP, 0.06), b(0.215, LOW, 0.215, TOP, 0.06), b(L, 0.47, -0.195, 0.47, 0.11), b(0.195, 0.47, R, 0.47, 0.11), b(L, 0.24, -0.165, 0.24, 0.08), b(0.165, 0.24, R, 0.24, 0.08)], way: 'thin', move: 'thin', say: 'Thin as a nail' },
  blade: { name: 'Tight slant', bars: [b(-0.3, LOW, 0.19, TOP, 0.06), b(0.265, LOW, 0.56, 0.92, 0.06)], on3: [b(-0.24, LOW, -0.24, TOP, 0.06), b(0.24, LOW, 0.24, 0.92, 0.06)], on2: [b(-0.27, LOW, -0.02, TOP, 0.06), b(0.25, LOW, 0.4, 0.92, 0.06)], way: 'leanLeft', move: 'side', say: 'Lean with the beams' },
  cupboard: { name: 'Cupboard', bars: [b(0.07, LOW, 0.07, TOP, 0.06), b(0.07, 0.75, R, 0.75), b(0.52, LOW, 0.52, 0.75, 0.06), b(L, 0.95, 0.07, 0.95, 0.06), b(L, 0.5, 0.07, 0.5, 0.06)], way: 'lowLeft', move: 'low side', say: 'Down into the box' },
} satisfies Record<string, Shape>;
export type ShapeId = keyof typeof SHAPES;

export interface Level { name: string; /** what the players read from three metres away */ short: string; round: 0 | 1 | 2; idea: string; strikes: ShapeId[]; trick?: 'copy' | 'liar' | 'double' | 'dark' }
export const LEVELS: Level[] = [
  { name: 'Duck', short: 'UNDER THE STEEL', round: 0, idea: 'The shapes hang still. Everybody ducks.', strikes: ['x', 'beam', 'roof'] },
  { name: 'Lean', short: 'TO THE OPEN SIDE', round: 0, idea: 'Ducking stops working. Get to the open side.', strikes: ['post', 'fence', 'slant'] },
  { name: 'Squeeze', short: 'HANDS UP, STAND THIN', round: 0, idea: 'Hands up and stand thin. And one X, to catch you out.', strikes: ['stocks', 'x', 'gate'] },
  { name: 'It moves', short: 'WATCH IT UNTIL 1', round: 1, idea: 'The steel moves on 3 and on 2. On 1 it stands still.', strikes: ['drop', 'slide', 'mill'] },
  { name: "Don't copy", short: 'DIFFERENT SHAPES', round: 1, idea: 'You two get different shapes at the same moment.', strikes: ['corner', 'gate', 'door'], trick: 'copy' },
  { name: 'Liar', short: 'CHANGES ON 2', round: 1, idea: 'On 2 it turns into a different shape.', strikes: ['fence', 'drop', 'stocks'], trick: 'liar' },
  { name: 'Double', short: 'TWO IN A ROW', round: 2, idea: 'Two strikes, one right after the other.', strikes: ['lowx', 'door', 'cage'], trick: 'double' },
  { name: 'Lights out', short: 'DARK ON 1', round: 2, idea: 'On 1 the light goes off. Remember where the steel is.', strikes: ['cupboard', 'blade', 'lowx'], trick: 'dark' },
  { name: 'Last test', short: 'CHANGES ON 2', round: 2, idea: 'Small gaps, and the shape changes on 2. The very last strike is the X again.', strikes: ['blade', 'cage', 'lowx'], trick: 'liar' },
];
