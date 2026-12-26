/**
 * What the cubes build in front of a player, and the nine levels made of it. Pure numbers, no picture: tests/cubes.test.ts proves every one of them.
 * Units are body heights, x from the middle of the lane, y from the floor; written for the RIGHT lane, whose way out is to the right.
 */
import type { Bar } from '../../judge.ts';
import type { WayName } from '../../ways.ts';

/** edge of the square one cube needs */
export const CELL = 0.15;
/** a straight run of n cubes around x, y; `a` turns it, `step` is the distance from cube to cube */
export interface Run { x: number; y: number; n: number; a: number; step: number; /** this cube of the run is not built, because another run has one there */ skip?: number }
export type Move = 'fly' | 'shrink' | 'drop' | 'stay' | 'rain';
export interface Pattern {
  runs: Run[]; way: WayName;
  /** how it comes: straight in formation, closing in on 3 and 2, falling to the floor on 1 (or only looking as if), column after column from above */
  move: Move;
  /** where the cubes are at first, and from 3 on; from 2 on (drop: from 1 on) they are in `runs` */
  on3?: Run[]; on2?: Run[];
  /** things on the floor: the body has to be in the air */
  jump?: true;
}
const row = (y: number, n = 8, x = 0, step = CELL): Run => ({ x, y, n, a: 0, step });
/** a stack from height `from` upwards */
const col = (x: number, from: number, n: number): Run => ({ x, y: from + ((n - 1) * CELL) / 2 + CELL / 2, n, a: Math.PI / 2, step: CELL });
const one = (x: number, y: number, a = 0): Run => ({ x, y, n: 1, a, step: CELL });
const some = (at: [number, number, number][]): Run[] => at.map(([x, y, a]) => one(x, y, a));
const both = (f: (s: -1 | 1) => Run): Run[] => [f(-1), f(1)];
const FLOOR = CELL / 2;
/** eight single cubes across the lane, each at its own height */
const eight = (y: (i: number) => number): Run[] => Array.from({ length: 8 }, (_, i) => one(-0.525 + i * CELL, y(i)));

/** an X of cubes: two diagonals that share the one in the middle */
const cross = (y: number, a: number, n = 9): Run[] => [{ x: 0, y, n, a, step: CELL }, { x: 0, y, n, a: -a, step: CELL, skip: (n - 1) / 2 }];
/** columns side by side, the left one first: how high each one hangs above the floor; 9 = no column */
const keys = (...low: number[]): Run[] => low.flatMap((h, i) => (h > 2 ? [] : [col(-0.525 + i * 0.15, h, Math.round((1.2 - h) / CELL))]));

/** half the thickness of the two sticks that make up the square of a cube */
const STICK = 0.06, OFF = CELL / 2 - STICK;
/** What must not be touched: two sticks side by side for every run, which gives squares with round corners. */
export const barsOf = (runs: readonly Run[]): Bar[] => runs.flatMap((r) => {
  const c = Math.cos(r.a), s = Math.sin(r.a), close = r.step < CELL * 1.05, half = close ? ((r.n - 1) / 2) * r.step + OFF : OFF;
  return Array.from({ length: close ? 1 : r.n }, (_, i) => (close ? 0 : (i - (r.n - 1) / 2) * r.step)).flatMap((d) => [-OFF, OFF].map((o) => ({ x1: r.x + c * (d - half) - s * o, y1: r.y + s * (d - half) + c * o, x2: r.x + c * (d + half) - s * o, y2: r.y + s * (d + half) + c * o, w: STICK * 2 })));
});
/** every single cube: x, y, turn */
export const cubesOf = (runs: readonly Run[]): [number, number, number][] => runs.flatMap((r) => Array.from({ length: r.n }, (_, i): [number, number, number] => { const d = (i - (r.n - 1) / 2) * r.step; return [r.x + Math.cos(r.a) * d, r.y + Math.sin(r.a) * d, r.a]; }).filter((_, i) => i !== r.skip));
/** the mirror image, for the left lane */
export const mirrorRuns = (runs: readonly Run[]): Run[] => runs.map((r) => ({ ...r, x: -r.x, a: -r.a }));

const P = <K extends string>(p: Record<K, Pattern>): Record<K, Pattern> => p;
/** a frame of cubes around free space: lintel at `top`, posts at x = l and r */
const nest = (l: number, r: number, top: number, n: number): Run[] => [row(top), col(l, 0, n), col(r, 0, n)];

export const PATTERNS = P({
  // ------ easy: the three ideas of the game
  lintel: { move: 'fly', way: 'duck', runs: [row(0.8), row(0.95)] },
  bigx: { move: 'fly', way: 'duck', runs: cross(0.9, 0.61) },
  teeth: { move: 'fly', way: 'duck', runs: [row(1.0), one(-0.45, 0.82), one(-0.15, 0.82), one(0.15, 0.82), one(0.45, 0.82)] },
  wall: { move: 'fly', way: 'step right', runs: [-0.45, -0.3, -0.15, 0].map((x) => col(x, 0, 8)) },
  steps: { move: 'fly', way: 'step right', runs: [col(-0.45, 0, 4), col(-0.3, 0, 5), col(-0.15, 0, 6), col(0, 0, 8)] },
  band: { move: 'fly', way: 'flat', runs: [row(0.435), row(0.585), row(0.735)] },
  fence: { move: 'fly', way: 'flat', runs: [-0.48, -0.16, 0.16, 0.48].map((x) => col(x, 0.35, 4)).concat(row(1.03)) },
  floor: { move: 'fly', way: 'jump', jump: true, runs: [row(FLOOR)] },
  loose: { move: 'fly', way: 'jump', jump: true, runs: [row(FLOOR, 6, 0, 0.205)] },
  // ------ medium: single cubes here and there, found by trying thousands and keeping what leaves one good way out
  lean1: { move: 'fly', way: 'lean right', runs: some([[-0.34,0.63,-0.37],[-0.47,0.27,0.43],[0.37,0.09,-0.1],[0.51,0.92,0.11],[-0.02,1.06,-0.34],[0.45,0.38,0.27],[0.26,1.14,-0.37],[-0.44,1.06,-0.43],[-0.05,0.72,0.37],[-0.22,0.13,0.25]]) },
  lean2: { move: 'fly', way: 'lean right', runs: some([[0.08,1.13,-0.44],[-0.18,1,-0.02],[-0.19,0.68,0.42],[-0.41,1.03,-0.06],[-0.2,0.19,-0.35],[0.44,0.16,0.39],[-0.4,0.53,0.22],[0.3,1.14,-0.01],[0.51,0.83,0.09],[0.44,0.44,-0.28],[-0.52,0.13,-0.18]]) },
  lean3: { move: 'fly', way: 'lean right', runs: some([[-0.1,0.68,-0.27],[-0.52,0.28,0.07],[0.36,0.14,-0.21],[-0.15,0.37,0.09],[-0.52,0.67,-0.03],[-0.23,0.12,0.22],[0.05,1.03,-0.36],[-0.28,0.96,-0.31],[0.36,1.02,0.05],[0.5,0.43,-0.23],[-0.33,0.53,-0.11]]) },
  low1: { move: 'fly', way: 'squat', runs: some([[0.45,0.91,-0.42],[0.1,1.07,-0.01],[-0.36,0.75,-0.13],[0.5,0.23,0.42],[-0.41,0.97,0.18],[-0.35,0.35,-0.07],[0.28,0.53,-0.07],[-0.17,1.1,-0.04],[-0.51,0.2,-0.28],[0.01,0.71,-0.13]]) },
  low2: { move: 'fly', way: 'squat', runs: some([[0.18,0.95,0.33],[-0.44,0.46,0.21],[-0.35,1.06,-0.27],[0.06,0.7,-0.26],[-0.5,0.24,0.12],[0.44,0.83,-0.13],[-0.21,0.63,0.26],[-0.03,1.04,0.24],[0.41,0.6,0],[-0.4,0.83,0.24],[0.41,0.32,0.34]]) },
  low3: { move: 'fly', way: 'squat', runs: some([[-0.11,0.72,0.36],[-0.44,0.26,-0.29],[0.47,0.33,0.36],[0.49,1.14,0.39],[0.44,0.59,0.1],[-0.33,1,0.02],[0.07,1.01,0.03],[-0.36,0.52,-0.25],[0.21,0.57,-0.31],[0.51,0.83,-0.02]]) },
  nook1: { move: 'fly', way: 'low right', runs: some([[-0.29,1.02,-0.34],[0.25,0.7,-0.26],[-0.51,0.31,-0.12],[-0.26,0.64,0.34],[-0.07,0.81,-0.15],[0.17,1.12,0.43],[-0.49,0.61,-0.43],[-0.27,0.36,0.2],[0.03,0.54,-0.18],[0.04,0.16,0.23],[-0.22,0.13,-0.36]]) },
  nook2: { move: 'fly', way: 'low right', runs: some([[0.12,0.98,-0.02],[0.52,0.54,0.17],[0.02,0.2,-0.34],[-0.38,0.83,-0.45],[-0.14,0.48,-0.29],[-0.36,1.12,-0.38],[-0.1,0.81,-0.33],[-0.43,0.29,-0.38],[0.37,0.76,-0.31],[0.08,0.64,0.33],[-0.25,0.14,-0.42],[0.29,1.14,0.24]]) },
  aside1: { move: 'fly', way: 'step right', runs: some([[0.05,0.22,-0.21],[0.14,1.12,-0.25],[-0.47,0.58,0.36],[-0.18,0.58,0.24],[0.03,0.45,0.07],[-0.46,1.01,-0.05],[-0.16,1.09,0.1],[-0.37,0.29,-0.17],[-0.37,0.79,-0.2],[-0.01,0.8,-0.32],[0.52,1.13,-0.01]]) },
  aside2: { move: 'fly', way: 'step right', runs: some([[-0.48,0.81,0.24],[0.02,1.05,0.44],[0.01,0.64,0.14],[-0.22,0.82,-0.1],[-0.26,0.33,-0.36],[-0.48,0.38,-0.25],[0.45,1.04,0.21],[-0.07,0.44,0.34],[0.51,0.4,-0.05],[0.01,0.11,0.36],[-0.35,0.12,0.44]]) },
  needle1: { move: 'fly', way: 'thin', runs: some([[0.31,1.16,0.11],[0.28,0.56,-0.36],[-0.25,0.98,-0.32],[-0.5,0.82,0.22],[-0.5,0.14,-0.19],[0.48,0.22,0.24],[0.27,0.1,-0.17],[0.38,0.93,-0.04],[-0.52,0.56,-0.25],[-0.28,0.25,0.2],[-0.24,0.53,-0.06]]) },
  needle2: { move: 'fly', way: 'thin', runs: some([[0.48,0.18,0.11],[0.43,1.09,0.34],[-0.33,0.23,0.36],[-0.24,0.55,-0.18],[0.46,0.43,-0.04],[0.35,0.69,-0.21],[-0.37,0.95,-0.22],[-0.23,1.12,0.32],[-0.48,0.43,0.29],[0.2,0.13,-0.11]]) },
  // on 1 a row may fall to the floor. Until then it asks for no more than a crouch: nobody can jump out of lying down
  fall: { move: 'drop', way: 'jump', jump: true, runs: [row(FLOOR)], on3: [row(0.8)], on2: [row(0.8)] },
  fallen: { move: 'drop', way: 'jump', jump: true, runs: eight(() => FLOOR), on3: eight((i) => (i % 2 ? 0.98 : 0.8)), on2: eight((i) => (i % 2 ? 0.98 : 0.8)) },
  bluff: { move: 'stay', way: 'duck', runs: [row(0.8)] },
  // a frame closes in on 3 and on 2
  hole: { move: 'shrink', way: 'squat', runs: nest(-0.345, 0.345, 0.685, 4), on2: nest(-0.43, 0.43, 0.86, 4), on3: nest(-0.525, 0.525, 1.06, 4) },
  slot: { move: 'shrink', way: 'thin', runs: both((s) => col(s * 0.245, 0, 4)).concat(both((s) => col(s * 0.29, 0.6, 4))), on2: both((s) => col(s * 0.36, 0, 4)).concat(both((s) => col(s * 0.4, 0.6, 4))), on3: both((s) => col(s * 0.51, 0, 4)).concat(both((s) => col(s * 0.51, 0.6, 4))) },
  den: { move: 'shrink', way: 'low right', runs: [row(0.695), col(0.01, 0, 4), col(-0.24, 0, 4), col(-0.49, 0, 4)], on2: [row(0.88), col(-0.16, 0, 4), col(-0.34, 0, 4), col(-0.51, 0, 4)], on3: [row(1.06), col(-0.2, 0, 4), col(-0.36, 0, 4), col(-0.52, 0, 4)] },
  // ------ hard
  press: { move: 'fly', way: 'squat', runs: [row(0.685), row(0.835), row(0.985)] },
  burrow: { move: 'shrink', way: 'tuck', runs: nest(-0.32, 0.32, 0.58, 3), on2: nest(-0.4, 0.4, 0.74, 3), on3: nest(-0.525, 0.525, 0.98, 3) },
  // columns come down one after the other, the free place shows last
  organ: { move: 'rain', way: 'low right', runs: keys(0, 0.3, 0.15, 0, 0.6, 0.6, 0.6, 9) },
  chute: { move: 'rain', way: 'step right', runs: [col(-0.35, 0, 8), col(0.02, 0, 8), col(-0.52, 0, 8), col(-0.165, 0, 8)] },
  shaft: { move: 'rain', way: 'thin', runs: [col(-0.51, 0, 8), col(0.51, 0, 8), col(-0.34, 0.6, 4), col(0.34, 0.6, 4), col(-0.25, 0, 4), col(0.25, 0, 4)] },
  stalactites: { move: 'rain', way: 'squat', runs: keys(0.15, 0.3, 0.6, 0.75, 0.6, 0.6, 0.3, 0.15) },
});
export type PatternId = keyof typeof PATTERNS;

/** rain: how many counts before zero column i of n stands. The last one stands before 1, then nothing changes any more. */
export const landing = (i: number, n: number) => 2.75 + (1.14 - 2.75) * (n > 1 ? i / (n - 1) : 1);
/** counts between two waves: time to get up from the floor and look */
export const PAUSE = 3;

/** One strike: any of these patterns, all with the same way out; `then` = a second wave right behind it. */
export interface Task { any: PatternId[]; then?: PatternId[] }
export interface Level { name: string; /** read from three metres away: about 20 letters */ short: string; round: 0 | 1 | 2; tasks: Task[] }
export const LEVELS: Level[] = [
  { name: 'Duck', short: 'CUBES ABOVE', round: 0, tasks: [{ any: ['lintel', 'teeth'] }, { any: ['bigx'] }, { any: ['wall', 'steps'] }] },
  { name: 'Lie down', short: 'FLAT ON THE FLOOR', round: 0, tasks: [{ any: ['band'] }, { any: ['lintel', 'teeth'] }, { any: ['fence'] }] },
  { name: 'Jump', short: 'RIGHT ON ZERO', round: 0, tasks: [{ any: ['floor'] }, { any: ['bigx'] }, { any: ['floor', 'loose'] }] },
  { name: 'Here and there', short: 'FIND THE FREE SPACE', round: 1, tasks: [{ any: ['lean1', 'lean2', 'lean3'] }, { any: ['low1', 'low2', 'low3'] }, { any: ['aside1', 'aside2', 'nook1', 'nook2'] }] },
  { name: 'Last second', short: 'THEY MAY DROP ON 1', round: 1, tasks: [{ any: ['fall'] }, { any: ['bluff'] }, { any: ['fall', 'fallen'] }] },
  { name: 'Shrink', short: 'FIT INTO THE GAP', round: 1, tasks: [{ any: ['hole'] }, { any: ['slot'] }, { any: ['den'] }] },
  { name: 'Two waves', short: 'DOWN, THEN UP', round: 2, tasks: [{ any: ['band', 'fence'], then: ['floor'] }, { any: ['press'], then: ['loose'] }] },
  { name: 'Rain', short: 'FIND THE LAST GAP', round: 2, tasks: [{ any: ['stalactites'] }, { any: ['chute'] }, { any: ['organ'] }] },
  { name: 'All of it', short: 'READY FOR ANYTHING', round: 2, tasks: [{ any: ['shaft', 'needle1', 'needle2'] }, { any: ['burrow'] }, { any: ['fallen'] }] },
];
/** sudden death: one of these */
export const SUDDEN: PatternId[] = ['organ', 'burrow', 'shaft', 'fallen', 'nook1'];
