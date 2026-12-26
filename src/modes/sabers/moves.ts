/**
 * What the blades do and when: slashes, phrases, rounds. Only numbers, no picture, so that tests/sabers.test.ts can prove every one of them.
 * Slashes are written for the RIGHT lane in body heights, from the hand to the tip; the way out is to the right. `cutsFor(id, -1)` gives the left lane its mirror image.
 */
import type { Bar } from '../../judge.ts';
import type { Zone } from '../../types.ts';

export type MoveId = 'high' | 'tilt' | 'waist' | 'chop' | 'slant' | 'thrust' | 'sweep' | 'cross' | 'scissors';
/** how a body gets out of the way */
export type Way = 'down' | 'side' | 'jump';
export interface Move {
  /** one line per blade, first the end at the hilt. A line of length 0 is a thrust: a disc of diameter w. */
  cuts: [x: number, y: number, tx: number, ty: number][]; w: number;
  way: Way; /** all the way down: legs need a rest afterwards */ deep?: boolean;
  /** the word for it, shown and spoken the first time */ word: string;
}
export const MOVES: Record<MoveId, Move> = {
  high: { cuts: [[0.6, 0.79, -0.6, 0.79]], w: 0.07, way: 'down', word: 'DUCK' },
  tilt: { cuts: [[0.6, 1.0, -0.6, 0.64]], w: 0.07, way: 'down', word: 'DUCK' },
  waist: { cuts: [[0.6, 0.65, -0.6, 0.65]], w: 0.07, way: 'down', deep: true, word: 'GET LOW' },
  // so far inwards that the side towards the other player is closed, and still through the middle of a body
  chop: { cuts: [[-0.1, 1.28, -0.1, 0.05]], w: 0.07, way: 'side', word: 'STEP OUT' },
  slant: { cuts: [[0.22, 1.28, -0.36, 0.04]], w: 0.07, way: 'side', word: 'LEAN OUT' },
  thrust: { cuts: [[-0.18, 0.63, -0.18, 0.63]], w: 0.52, way: 'side', word: 'STEP OUT' },
  sweep: { cuts: [[0.6, 0.095, -0.6, 0.065]], w: 0.1, way: 'jump', word: 'JUMP' },
  cross: { cuts: [[0.6, 1.1, -0.6, 0.5], [0.6, 0.5, -0.6, 1.1]], w: 0.07, way: 'down', word: 'GET SMALL' },
  scissors: { cuts: [[0.6, 1.02, -0.6, 0.42], [0.6, 0.42, -0.6, 1.02]], w: 0.07, way: 'down', deep: true, word: 'GET SMALL' },
};
export const cutsFor = (id: MoveId, s: -1 | 1) => MOVES[id].cuts.map(([x, y, tx, ty]) => [x * s, y, tx * s, ty] as [number, number, number, number]);
export function zoneFor(id: MoveId, s: -1 | 1): Zone {
  const m = MOVES[id], bars: Bar[] = cutsFor(id, s).map(([x1, y1, x2, y2]) => ({ x1, y1, x2, y2, w: m.w }));
  return m.way === 'jump' ? { bars, jump: true } : { bars };
}

/**
 * A phrase is a line of music: one letter per beat, a dot is a beat without a slash.
 * H high cut, T tilted high cut, W cut at the waist, C chop, L slanted cut, P thrust, S sweep along the floor, X easy cross, Z scissors
 */
export const LETTERS: Record<string, MoveId> = { H: 'high', T: 'tilt', W: 'waist', C: 'chop', L: 'slant', P: 'thrust', S: 'sweep', X: 'cross', Z: 'scissors' };
export interface Song {
  name: 'sabers-1' | 'sabers-2' | 'sabers-3'; bpm: number;
  /** the first slash: beats 0 to here belong to the show. All phrases then have a slash on beat 64, where the whole tune comes in. */ intro: number;
  /** beats a slash is announced before it falls, and the least it may ever be, in seconds */ lead: number; least: number;
  /** played in this order; from each group one phrase is picked, the last group is the ending */ parts: string[][];
}
export const SONGS: [Song, Song, Song] = [
  { name: 'sabers-1', bpm: 104, intro: 8, lead: 3.4, least: 1.6, parts: [
    // duck and step out, slowly
    ['H...C...T...L...', 'C...H...P...H...', 'H...L...H...C...'],
    // the floor joins in
    ['S...H...C...S...', 'S...C...S...T...', 'S...P...H...S...'],
    ['H...P...X...C...', 'L...X...C...T...', 'H...C...X...P...'],
    ['S...L...H...S...', 'S...T...L...S...', 'S...H...P...S...'],
    ['L..X', 'C..X', 'P..X'],
  ] },
  { name: 'sabers-2', bpm: 120, intro: 8, lead: 3, least: 1.3, parts: [
    // pairs: two beats from one to the next, then time to breathe
    ['H...L...S...C.T...', 'C...T...S...L.H...', 'T...C...S...P.H...'],
    ['S...C.H...L...Z...', 'S...P.T...C...Z...', 'S...L.H...P...Z...'],
    ['L...S...C.T...S...', 'C...S...P.H...S...', 'P...S...L.T...S...'],
    ['H.C...S...W...L...', 'T.L...S...W...P...', 'H.P...S...W...C...'],
    ['S.H...Z', 'S.T...Z', 'S.C...Z'],
  ] },
  { name: 'sabers-3', bpm: 136, intro: 8, lead: 3, least: 1.05, parts: [
    ['H.C...S...L.T...', 'C.T...S...P.H...', 'T.L...S...C.H...'],
    // three in a row
    ['S.H.C...W...L...', 'S.T.P...W...C...', 'S.H.L...W...P...'],
    ['S.C.T...L.Z.....', 'S.P.H...C.Z.....', 'S.L.T...P.Z.....'],
    ['C.H.L...S.T.P...', 'L.T.C...S.H.L...', 'P.H.C...S.T.C...'],
    ['S.W...C...S.H...', 'S.W...P...S.T...', 'S.W...L...S.H...'],
    // the last four beats: one after the other, then the scissors
    ['L...S.H.C.Z', 'C...S.T.P.Z', 'P...S.H.L.Z'],
  ] },
];
export interface Slash { /** beats from the start of the song */ beat: number; id: MoveId; /** the last third: from here on a bar may empty */ last: boolean }
/** picks[k] = which phrase of part k. Beats are counted from the first beat of the song. */
export function compose(r: 0 | 1 | 2, picks: number[]): Slash[] {
  const song = SONGS[r], out: Slash[] = []; let at = song.intro;
  song.parts.forEach((p, k) => { const line = p[picks[k] % p.length]; [...line].forEach((c, i) => { if (c !== '.') out.push({ beat: at + i, id: LETTERS[c], last: false }); }); at += line.length; });
  const from = song.intro + ((out[out.length - 1].beat - song.intro) * 2) / 3; for (const s of out) s.last = s.beat >= from; return out;
}
/** every way a round can go */
export function* everyRound(r: 0 | 1 | 2): Generator<Slash[]> { const n = SONGS[r].parts.map((p) => p.length), all = n.reduce((a, b) => a * b, 1); for (let i = 0; i < all; i++) { let q = i; yield compose(r, n.map((k) => { const v = q % k; q = Math.floor(q / k); return v; })); } }
/** a round that differs from the last one in every part */
const before: number[][] = [];
export function deal(r: 0 | 1 | 2, random = Math.random): Slash[] { const p = SONGS[r].parts.map((g, k) => { const old = before[r]?.[k] ?? -1, n = Math.floor(random() * (g.length - (old < 0 ? 0 : 1))); return old >= 0 && n >= old ? n + 1 : n; }); before[r] = p; return compose(r, p); }
/** one hard slash for sudden death; never the same twice in a row */
const HARD: MoveId[] = ['scissors', 'thrust', 'waist', 'slant', 'chop']; let lately: MoveId | null = null;
export function hard(random = Math.random): MoveId { const pool = HARD.filter((x) => x !== lately); return (lately = pool[Math.floor(random() * pool.length)]); }
