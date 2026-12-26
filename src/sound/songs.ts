/**
 * The songs, as data: 32 bars of 16 steps each that loop without an end, and the instruments that play them.
 * Bars 1-16 build up, bars 17-32 are the full tune. The kick marks every beat, because the blades fly on it.
 */
import { arch, BAR, drop, fall, glide, hall, hz, PLATE, swell, Tape, type Modes } from './synth.ts';
export interface Note {
  /** sixteenths from the first beat; the count-in before the song has negative steps */
  at: number; i: InstrumentId; n: number[]; len: number; v: number; pan: number;
}
export interface Song {
  id: string; bpm: number; bars: number; count: Note[]; notes: Note[];
  /** how far the synths are open in each bar: Hz of a filter; between bars it glides */
  open: number[];
  /** how deep the synths duck under every kick, 0..1 */
  pump: number;
}
export type InstrumentId = 'kick' | 'kick2' | 'kick3' | 'clap' | 'snare' | 'hat' | 'open' | 'shake' | 'tom' | 'crash' | 'clank' | 'gear' | 'stick' | 'riser' | 'suck' | 'bass' | 'bass2' | 'bass3' | 'pluck' | 'pad' | 'stab' | 'lead' | 'bell' | 'pulse' | 'horn' | 'drone';
export interface Instrument {
  vol: number; wide?: boolean;
  /** how much of the hall is in the recording; without it the sound stays dry and close */
  room?: number;
  /** drums stay dry and hard, `soft` goes through the opening filter and ducks under the kick, `lead` ducks a little less and echoes */
  bus: 'drum' | 'soft' | 'lead';
  /** seconds of sound for a note that is held `s` seconds */
  long: (s: number) => number; make: (t: Tape, n: number[], s: number) => void;
}
const hold = (s: number, off: number) => (_x: number, t: number) => (t < s ? 1 : Math.max(0, 1 - (t - s) / off) ** 2), ONE = (n: number) => () => n;
const kick = (from: number, to: number, len: number, dirt: number, click: number): Instrument => ({ vol: 0.75, bus: 'drum', long: ONE(len), make: (t) => t.play({ wave: 'sine', len, f: drop(from, to, 0.021), amp: (x) => (1 - x) ** 1.25, vol: 1, drive: dirt }).play({ wave: 'noise', len: 0.012, filter: 'bp', cut: 3400, q: 0.7, amp: fall(1), vol: click }).play({ wave: 'sine', len: 0.05, f: drop(900, 190, 0.008), amp: fall(1.5), vol: 0.5 }) });
const bass = (cut: number, bite: number, dirt: number, sub: number): Instrument => ({ vol: 0.38, bus: 'soft', long: (s) => s + 0.05, make: (t, [n], s) => t.play({ wave: 'saw', n: 2, spread: 0.004, len: s + 0.05, f: hz(n), filter: 'lp', cut: (_x, u) => cut + bite * Math.exp(-u / 0.06), q: 1.5, amp: hold(s, 0.05), vol: 0.8, drive: dirt, soft: 0.003 }).play({ wave: 'square', len: s + 0.05, f: hz(n + 12), filter: 'lp', cut: (_x, u) => cut * 1.3 + bite * Math.exp(-u / 0.04), q: 1, amp: hold(s * 0.7, 0.05), vol: 0.3, soft: 0.003 }).play({ wave: 'sine', len: s + 0.05, f: hz(n), amp: hold(s, 0.05), vol: sub, soft: 0.004 }) });
const GLASS: Modes = [[1, 1, 1], [2, 0.45, 0.6], [3, 0.2, 0.4], [4.2, 0.12, 0.25], [5.4, 0.06, 0.18]];
export const INSTRUMENTS: Record<InstrumentId, Instrument> = {
  kick: kick(200, 50, 0.29, 0.6, 1.1), kick2: kick(225, 52, 0.26, 1.2, 1.3), kick3: kick(250, 50, 0.24, 2, 1.5),
  clap: { vol: 0.66, room: 0.2, wide: true, bus: 'drum', long: ONE(0.3), make: (t) => { [0, 0.011, 0.023].forEach((a, i) => t.play({ wave: 'noise', at: a, len: i < 2 ? 0.012 : 0.26, filter: 'bp', cut: 1500, q: 0.9, amp: i < 2 ? fall(0.8) : fall(3), vol: i < 1 ? 1.1 : 0.9 })); t.play({ wave: 'noise', len: 0.12, filter: 'hp', cut: 4200, amp: fall(2.6), vol: 0.3 }); } },
  snare: { vol: 0.56, room: 0.16, bus: 'drum', long: ONE(0.2), make: (t) => t.play({ wave: 'sine', len: 0.12, f: drop(330, 185, 0.012), amp: fall(1.8), vol: 0.8 }).play({ wave: 'noise', len: 0.19, filter: 'bp', cut: 2600, q: 0.5, amp: fall(2.4), vol: 1 }) },
  hat: { vol: 0.42, bus: 'drum', long: ONE(0.06), make: (t) => t.play({ wave: 'noise', len: 0.055, filter: 'hp', cut: 7600, q: 1.1, amp: fall(2.6), vol: 1, soft: 0.0006 }) },
  open: { vol: 0.4, wide: true, bus: 'drum', long: ONE(0.24), make: (t) => t.play({ wave: 'noise', len: 0.23, filter: 'hp', cut: 6400, q: 1.1, amp: fall(1.7), vol: 1, soft: 0.001 }) },
  shake: { vol: 0.24, bus: 'drum', long: ONE(0.09), make: (t) => t.play({ wave: 'noise', len: 0.085, filter: 'bp', cut: 6200, q: 1.3, amp: arch(0.3, 1, 1.4), vol: 1 }) },
  tom: { vol: 0.5, room: 0.12, bus: 'drum', long: ONE(0.32), make: (t, [n]) => t.play({ wave: 'sine', len: 0.32, f: drop(hz(n) * 1.9, hz(n), 0.03), amp: fall(1.7), vol: 1, drive: 0.5 }).play({ wave: 'noise', len: 0.03, filter: 'bp', cut: 1700, amp: fall(1.5), vol: 0.4 }) },
  crash: { vol: 0.42, wide: true, bus: 'drum', long: ONE(1.9), make: (t) => t.play({ wave: 'noise', len: 1.85, filter: 'hp', cut: drop(3600, 5200, 0.3), amp: fall(3), vol: 1 }).ring(0, 523, 1.2, 0.1, PLATE) },
  clank: { vol: 0.5, room: 0.26, bus: 'drum', long: ONE(0.4), make: (t, [n]) => t.ring(0, hz(n), 0.36, 0.5).ring(0.002, hz(n) * 0.63, 0.22, 0.4, PLATE).play({ wave: 'noise', len: 0.02, filter: 'bp', cut: 2600, amp: fall(1.4), vol: 0.5 }) },
  gear: { vol: 0.85, bus: 'drum', long: ONE(0.07), make: (t, [n]) => t.ring(0, hz(n), 0.05, 0.6, BAR, 0.6).play({ wave: 'noise', len: 0.008, filter: 'bp', cut: 4200, amp: fall(1), vol: 0.6 }) },
  stick: { vol: 0.3, room: 0.2, bus: 'drum', long: ONE(0.12), make: (t, [n]) => t.ring(0, hz(n), 0.1, 0.6, GLASS).play({ wave: 'sine', len: 0.05, f: drop(700, 240, 0.008), amp: fall(1.6), vol: 0.7 }) },
  riser: { vol: 0.32, wide: true, bus: 'drum', long: (s) => s, make: (t, [n], s) => t.play({ wave: 'noise', len: s, filter: 'bp', cut: glide(320, 7600), q: 1.4, amp: swell(1.9), vol: 1, soft: 0.05 }).play({ wave: 'saw', n: 5, spread: 0.012, len: s, f: glide(hz(n), hz(n + 12)), filter: 'lp', cut: glide(260, 5200), amp: swell(2.2), vol: 0.5, soft: 0.05 }) },
  suck: { vol: 0.34, wide: true, bus: 'drum', long: (s) => s, make: (t, _n, s) => t.play({ wave: 'noise', len: s, filter: 'hp', cut: 4200, amp: swell(3.2), vol: 1, soft: 0.02 }) },
  bass: bass(480, 2600, 0.6, 0.4), bass2: bass(560, 3400, 1, 0.36), bass3: bass(640, 4200, 1.6, 0.34),
  pluck: { vol: 0.3, bus: 'soft', long: ONE(0.26), make: (t, [n]) => t.play({ wave: 'saw', n: 2, spread: 0.006, len: 0.25, f: hz(n), filter: 'lp', cut: (_x, u) => 900 + 6800 * Math.exp(-u / 0.05), q: 1.4, amp: fall(1.7), vol: 1, soft: 0.002 }).play({ wave: 'square', len: 0.2, f: hz(n + 12), filter: 'lp', cut: 5200, amp: fall(2.4), vol: 0.3, soft: 0.002 }) },
  pad: { vol: 0.2, wide: true, bus: 'soft', long: (s) => s + 0.18, make: (t, n, s) => { for (const m of n) t.play({ wave: 'saw', n: 5, spread: 0.007, len: s + 0.18, f: hz(m), filter: 'lp', cut: 5600, q: 0.7, amp: hold(s, 0.18), vol: 0.5, soft: 0.03 }); } },
  stab: { vol: 0.32, room: 0.16, wide: true, bus: 'soft', long: ONE(0.3), make: (t, n) => { for (const m of n) t.play({ wave: 'saw', n: 4, spread: 0.008, len: 0.29, f: hz(m), filter: 'lp', cut: (_x, u) => 1200 + 7000 * Math.exp(-u / 0.07), q: 1.1, amp: fall(1.5), vol: 0.5, soft: 0.002 }); } },
  lead: { vol: 0.34, room: 0.13, wide: true, bus: 'lead', long: (s) => s + 0.12, make: (t, [n], s) => { const f = (_x: number, u: number) => hz(n) * (1 + 0.0045 * Math.sin(u * 33) * Math.min(1, Math.max(0, u - 0.12) / 0.2)); t.play({ wave: 'saw', n: 5, spread: 0.0085, len: s + 0.12, f, filter: 'lp', cut: (_x, u) => 4200 + 6500 * Math.exp(-u / 0.1), q: 0.9, amp: (_x, u) => (u < s ? 0.78 + 0.22 * Math.exp(-u / 0.08) : 0.78 * Math.max(0, 1 - (u - s) / 0.12) ** 2), vol: 1, soft: 0.004 }).play({ wave: 'square', len: s + 0.1, f: hz(n - 12), filter: 'lp', cut: 1500, amp: hold(s, 0.1), vol: 0.3, soft: 0.004 }); } },
  bell: { vol: 0.31, room: 0.26, wide: true, bus: 'lead', long: ONE(0.9), make: (t, [n]) => t.ring(0, hz(n), 0.85, 0.7, GLASS).ring(0, hz(n) * 1.003, 0.7, 0.4, GLASS) },
  // the machine of "cubes": a hard short tone, dark or bright
  pulse: { vol: 0.36, bus: 'soft', long: (s) => s + 0.04, make: (t, [n], s) => t.play({ wave: 'square', len: s + 0.04, f: hz(n), filter: 'lp', cut: (_x, u) => 700 + 5200 * Math.exp(-u / 0.035), q: 2.2, amp: (x, u) => hold(s, 0.04)(x, u) * Math.exp(-u / 0.14), vol: 0.8, drive: 0.6, soft: 0.002 }).play({ wave: 'saw', len: s + 0.04, f: hz(n - 12), filter: 'lp', cut: 900, amp: hold(s, 0.04), vol: 0.4, soft: 0.002 }) },
  horn: { vol: 0.165, room: 0.22, wide: true, bus: 'lead', long: (s) => s + 0.2, make: (t, n, s) => { for (const m of n) t.play({ wave: 'saw', n: 3, spread: 0.006, len: s + 0.2, f: hz(m), filter: 'lp', cut: (_x, u) => 700 + 4200 * Math.min(1, u / 0.05) * Math.exp(-u / 0.55), q: 0.9, amp: hold(s, 0.2), vol: 0.6, drive: 0.4, soft: 0.014 }); } },
  drone: { vol: 0.2, wide: true, bus: 'soft', long: (s) => s + 0.3, make: (t, n, s) => { for (const m of n) t.play({ wave: 'saw', n: 5, spread: 0.011, len: s + 0.3, f: hz(m), filter: 'lp', cut: (x) => 320 + 1500 * Math.sin(Math.PI * x) ** 2, q: 1.2, amp: hold(s, 0.3), vol: 0.6, soft: 0.12 }); } },
};

/** writes notes: patterns are 16 signs per bar, `X` loud, `x` normal, `o` soft, `.` nothing */
class Pen {
  readonly notes: Note[] = [];
  put(at: number, i: InstrumentId, n: number | number[], len = 1, v = 1, pan = 0) { this.notes.push({ at, i, n: Array.isArray(n) ? n : [n], len, v, pan }); }
  beat(bar: number, i: InstrumentId, pattern: string, n: number | number[] = 0, v = 1, pan = 0, len = 1) { [...pattern].forEach((c, s) => { if (c !== '.') this.put(bar * 16 + s, i, n, len, v * (c === 'X' ? 1 : c === 'x' ? 0.8 : 0.5), pan); }); }
  tune(bar: number, i: InstrumentId, line: Line, up = 0, v = 1, pan = 0) { for (const [s, n, len] of line) this.put(bar * 16 + s, i, n + up, len, v, pan); }
}
type Line = [step: number, note: number, len: number][];
const bars = (n: number, f: (b: number) => number) => Array.from({ length: n }, (_, b) => f(b));
/** the way into the first beat: four clicks and air that is drawn in */
function count(n: number): Note[] { const p = new Pen(); [0, 1, 2, 3].forEach((k) => p.put(-16 + k * 4, 'stick', n + (k === 3 ? 12 : 0), 1, 0.7 + k * 0.1)); p.put(-8, 'suck', 0, 8, 0.8); p.put(-2, 'tom', n - 24, 1, 0.6, -0.2); p.put(-1, 'tom', n - 29, 1, 0.8, 0.2); return p.notes; }

interface Plan {
  id: string; bpm: number; pump: number; key: number;
  roots: number[]; chords: number[][]; hook: Line[]; answer: Line[];
  kick: InstrumentId; bass: InstrumentId; bassline: string; high: string; hats: string; shake: string; arp: number[]; perc: string; ring: number; open: [number, number];
}
/** all three saber songs have the same shape, so that players feel where they are; key, tune, groove and force are their own */
function sabers(q: Plan): Song {
  const p = new Pen(), four = 'X...X...X...X...';
  for (let b = 0; b < 32; b++) {
    const part = b >> 2, c = b % 4, full = part >= 4, root = q.roots[c], chord = q.chords[c], end = b === 15, turn = b === 31;
    p.beat(b, q.kick, end ? 'X...X...X.......' : turn ? 'X...X...X.X.....' : four);
    // bass: from the first bar, an octave jump where the pattern says X
    [...q.bassline].forEach((s, k) => { if (s !== '.' && !(end && k > 9) && !(turn && k > 11)) p.put(b * 16 + k, q.bass, root + (q.high[k] === 'x' ? 12 : 0), s === 'X' ? 1.7 : 0.9, s === 'X' ? 1 : 0.84); });
    if (part >= 1 && !(end || turn)) p.beat(b, 'clap', '....X.......X...', 0, part === 1 ? 0.7 : 1);
    p.beat(b, 'open', end ? '..x...x.........' : '..x...x...x...x.', 0, part === 0 ? 0.45 : full ? 1 : 0.7, 0.15);
    if (part >= 1) p.beat(b, 'hat', q.hats, 0, full ? 1 : 0.7, -0.25);
    if (part >= 2 && part !== 3) p.beat(b, 'shake', q.shake, 0, 1, 0.35);
    if (part === 2 || part >= 5) p.beat(b, 'clank', q.perc, q.ring, full ? 0.75 : 0.6, b % 2 ? 0.4 : -0.4);
    // the arpeggio comes in behind a closed filter that opens over the build-up
    if (part >= 1) q.arp.forEach((a, k) => { if (a >= 0 && !(end && k > 11)) p.put(b * 16 + k, 'pluck', [...chord, chord[0] + 12][a % 4] + (a > 3 ? 12 : 0), 1, (part === 1 ? 0.85 : part === 4 ? 0.55 : full ? 0.8 : 1) * (k % 4 ? 0.8 : 1), k % 2 ? 0.35 : -0.35); });
    // the hook: hinted at by a few notes early on, whole after bar 16
    if (part === 0 && c > 1) p.tune(b, 'bell', q.hook[c - 2].slice(0, 3), 0, 0.55);
    if (part === 2) p.tune(b, 'bell', q.hook[c], 0, 0.6);
    if (full) p.tune(b, 'lead', (part % 2 && c > 1 ? q.answer[c - 2] : q.hook[c]).filter(([s]) => !(turn && s > 11)), 0, 1);
    if (part >= 6) p.tune(b, 'bell', part % 2 && c > 1 ? q.answer[c - 2] : q.hook[c], 12, 0.7);
    if (part === 3 || full) p.put(b * 16, 'pad', chord.map((n) => n), end ? 11 : turn ? 12 : 15.5, part === 3 ? 0.5 + c * 0.12 : 0.8);
    if (part === 2 || part >= 6) p.beat(b, 'stab', '...x..x.........', chord, 0.8);
    if (part === 3 && c === 2) p.beat(b, 'snare', 'x...x...x.x.x.x.', 0, 0.45);
    if (end) [...'xxxxxxxxxxxx'].forEach((_, k) => p.put(b * 16 + k, 'snare', 0, 1, 0.35 + k * 0.035));
    if (end || turn) [12, 13, 14, 15].forEach((s, k) => p.put(b * 16 + s, 'tom', q.key + 24 - k * 3, 1, 0.7 + k * 0.1, 0.45 - k * 0.3));
    if (b === 14) p.put(b * 16, 'riser', q.key + 24, 32, 1); if (turn) p.put(b * 16 + 8, 'suck', 0, 8, 0.9); if (b === 7) p.put(b * 16 + 8, 'suck', 0, 8, 0.6);
    if (b === 16) p.put(b * 16, 'crash', 0, 1, 1); if (b === 24 || b === 8) p.put(b * 16, 'crash', 0, 1, 0.7); if (b === 0) p.put(0, 'crash', 0, 1, 0.55);
  }
  const [lo, hi] = q.open; return { id: q.id, bpm: q.bpm, bars: 32, pump: q.pump, count: count(q.key + 36), notes: sort(p.notes), open: bars(32, (b) => (b >= 16 ? 14000 : lo * (hi / lo) ** (b / 15))) };
}
/** "cubes": a machine that puts things together. Uneven pulse (3 3 3 3 2 2), a half tone that never resolves, and room for the clicks of the cubes. */
function cubes(): Song {
  const p = new Pen(), low = [28, 28, 29, 28, 28, 31, 29, 27], A: Line = [[0, 52, 1], [3, 52, 1], [6, 53, 1], [9, 52, 1], [12, 58, 1], [14, 57, 1]], B: Line = [[0, 52, 1], [3, 55, 1], [6, 53, 1], [9, 52, 1], [12, 51, 1], [14, 50, 1]];
  const call: Line[] = [[[0, 71, 6], [6, 72, 6], [12, 71, 4]], [[0, 67, 6], [6, 65, 6], [12, 64, 4]], [[0, 71, 6], [6, 72, 6], [12, 76, 4]], [[0, 75, 9], [12, 71, 4]]];
  for (let b = 0; b < 32; b++) {
    const part = b >> 2, c = b % 4, full = part >= 4, root = low[b % 8], end = b === 15, turn = b === 31, line = c === 3 ? B : A;
    p.beat(b, 'kick2', end || turn ? 'X.....X.X.......' : full ? 'X...X...X...X...' : part >= 2 ? 'X.....X.X...X...' : 'X.......X.....x.', 0, 1);
    for (const [s, n, len] of line) { p.put(b * 16 + s, 'pulse', n, len, 1); if (part >= 1) p.put(b * 16 + s + 1, 'pulse', n, 0.6, 0.4, 0.2); if (part >= 5) p.put(b * 16 + s, 'pulse', n + 12, 0.7, 0.45, -0.3); }
    p.beat(b, 'bass2', part < 2 ? 'X.....x.........' : 'X..x..X..x..X.x.', root, 0.9, 0, 1.4);
    p.beat(b, 'gear', part < 1 ? 'x...o...x...o...' : 'x.o.x.o.x.o.xoxo', c % 2 ? 91 : 88, 1, -0.4); if (part >= 2) p.beat(b, 'gear', '..o...o...o...o.', 96, 0.9, 0.45);
    if (part >= 1 && !(end || turn)) p.beat(b, 'clank', part < 3 ? '............X...' : '....X.......X...', c === 3 ? 60 : 64, 1, 0.12);
    if (part >= 3 && !(end || turn)) p.beat(b, 'snare', '....x.......x...', 0, full ? 0.9 : 0.6);
    if (part >= 2) p.beat(b, 'hat', full ? 'o.x.o.x.o.x.o.xx' : '..x...x...x...x.', 0, 0.9, 0.25);
    if (b % 2 === 0 && part !== 0) p.put(b * 16, 'drone', [root + 12, root + 24, root + 31], 31, part >= 4 ? 0.75 : 0.6 + part * 0.1);
    if (part === 0 && b % 4 === 0) p.put(b * 16, 'drone', [40, 47], 62, 0.7);
    if (part >= 4 && part !== 5) p.tune(b, 'horn', call[c].filter(([s]) => !(turn && s > 6)), 0, part >= 6 ? 0.9 : 0.75); if (part >= 6) p.tune(b, 'horn', call[c].filter(([s]) => !(turn && s > 6)), -12, 0.6);
    if (part === 3) p.beat(b, 'snare', c === 2 ? '........x...x.x.' : c === 3 ? 'x.x.x.x.xxxx....' : '................', 0, 0.55);
    if (end || turn) [12, 13, 14, 15].forEach((s, k) => p.put(b * 16 + s, 'clank', 67 - k * 3, 1, 0.7 + k * 0.1, 0.45 - k * 0.3));
    if (b === 14) p.put(b * 16, 'riser', 52, 32, 0.9); if (turn || b === 7) p.put(b * 16 + 8, 'suck', 0, 8, 0.8); if (b === 16 || b === 24) p.put(b * 16, 'crash', 0, 1, b === 16 ? 0.9 : 0.6);
  }
  return { id: 'cubes', bpm: 112, bars: 32, pump: 0.45, count: count(64), notes: sort(p.notes), open: bars(32, (b) => (b >= 16 ? 12000 : 1400 * 5 ** (b / 15))) };
}
const sort = (n: Note[]) => n.sort((a, b) => a.at - b.at);
let all: Record<string, Song> | null = null;
export const songs = () => (all ??= Object.fromEntries([
  cubes(),
  // A minor, heavy eighths, a tune that climbs the chord and comes back down
  sabers({ id: 'sabers-1', bpm: 104, pump: 0.5, key: 33, roots: [33, 33, 29, 31], chords: [[57, 60, 64], [57, 60, 64], [57, 60, 65], [55, 59, 62]], open: [1100, 7000],
    hook: [[[0, 69, 3], [3, 72, 3], [6, 76, 4], [10, 74, 2], [12, 72, 2], [14, 74, 2]], [[0, 76, 6], [6, 72, 2], [8, 69, 6], [14, 67, 2]], [[0, 69, 3], [3, 72, 3], [6, 77, 4], [10, 76, 2], [12, 74, 2], [14, 72, 2]], [[0, 74, 3], [3, 76, 3], [6, 74, 2], [8, 71, 6], [14, 67, 2]]],
    answer: [[[0, 81, 3], [3, 79, 3], [6, 77, 4], [10, 76, 2], [12, 77, 2], [14, 76, 2]], [[0, 74, 3], [3, 76, 3], [6, 79, 4], [10, 76, 6]]],
    kick: 'kick', bass: 'bass', bassline: 'X.x.X.x.X.x.X.x.', high: '......x.......x.', hats: '..o...o...o...oo', shake: 'o.x.o.x.o.x.o.x.', arp: [0, -1, 1, -1, 2, -1, 3, -1, 2, -1, 1, -1, 2, -1, 1, -1], perc: '......x.........', ring: 69 }),
  // B minor, bass between the beats, a tune that stutters
  sabers({ id: 'sabers-2', bpm: 120, pump: 0.6, key: 35, roots: [35, 31, 38, 33], chords: [[59, 62, 66], [59, 62, 67], [57, 62, 66], [57, 61, 64]], open: [1300, 8500],
    hook: [[[0, 78, 1.5], [2, 78, 0.8], [3, 78, 2.5], [6, 76, 2], [8, 74, 3], [11, 76, 3], [14, 78, 2]], [[0, 83, 4], [4, 81, 2], [6, 78, 2], [8, 74, 4], [12, 76, 2], [14, 78, 2]], [[0, 78, 1.5], [2, 78, 0.8], [3, 78, 2.5], [6, 76, 2], [8, 74, 3], [11, 76, 3], [14, 74, 2]], [[0, 73, 4], [4, 76, 2], [6, 73, 2], [8, 69, 5], [14, 73, 2]]],
    answer: [[[0, 81, 1.5], [2, 81, 0.8], [3, 81, 2.5], [6, 78, 2], [8, 86, 3], [11, 83, 3], [14, 81, 2]], [[0, 85, 4], [4, 83, 2], [6, 81, 2], [8, 76, 5], [14, 73, 2]]],
    kick: 'kick2', bass: 'bass2', bassline: '..xx..xx..xx..xX', high: '...x.......x...x', hats: 'o.o.o.o.o.o.o.oo', shake: 'oxxxoxxxoxxxoxxx', arp: [0, 1, 2, -1, 3, 2, 1, -1, 0, 1, 2, -1, 3, 2, 3, 1], perc: '...x......x..x..', ring: 71 }),
  // E minor, bass on every sixteenth, a tune that runs in threes against the beat
  sabers({ id: 'sabers-3', bpm: 136, pump: 0.7, key: 28, roots: [28, 28, 36, 38], chords: [[59, 64, 67], [59, 64, 67], [60, 64, 67], [57, 62, 66]], open: [1600, 10000],
    hook: [[[0, 76, 3], [3, 79, 3], [6, 78, 3], [9, 76, 3], [12, 74, 2], [14, 71, 2]], [[0, 76, 3], [3, 79, 3], [6, 81, 3], [9, 79, 3], [12, 78, 2], [14, 74, 2]], [[0, 76, 3], [3, 79, 3], [6, 83, 3], [9, 81, 3], [12, 79, 2], [14, 76, 2]], [[0, 78, 3], [3, 81, 3], [6, 78, 3], [9, 74, 3], [12, 78, 2], [14, 81, 2]]],
    answer: [[[0, 84, 3], [3, 83, 3], [6, 79, 3], [9, 76, 3], [12, 79, 2], [14, 83, 2]], [[0, 81, 3], [3, 78, 3], [6, 74, 3], [9, 78, 3], [12, 81, 2], [14, 78, 2]]],
    kick: 'kick3', bass: 'bass3', bassline: '.xxX.xxX.xxX.xxX', high: '...x...x...x..xx', hats: 'oxoxoxoxoxoxoxox', shake: 'xoxxxoxxxoxxxoxx', arp: [0, 1, 2, 3, 1, 2, 3, 4, 2, 1, 3, 2, 1, 3, 2, 1], perc: '...x..x...x..x..', ring: 76 }),
].map((s) => [s.id, s])));

/** the slow machine under Steel: one kick a second, more wheels from round to round. 64 steps of a quarter second. */
export const MACHINE: Song[] = [1, 2, 3].map((h) => {
  const p = new Pen(), roots = [28, 28, 31, 28, 28, 33, 31, 27];
  for (let b = 0; b < 4; b++) {
    p.beat(b, 'kick2', h > 2 ? 'X...X..xX.x.X..x' : h > 1 ? 'X...X...X.x.X...' : 'X...X...X...X...'); p.beat(b, 'clank', '....x.......x...', b % 2 ? 60 : 64, 0.8, 0.2); p.beat(b, 'snare', '....x.......x...', 0, 0.45);
    if (h > 1) p.beat(b, 'gear', 'x.o.x.o.x.o.x.o.', 88, 1, -0.35); if (h > 2) p.beat(b, 'gear', '.o.o.o.o.o.o.o.x', 93, 1, 0.35); if (h > 1) p.beat(b, 'hat', '..x...x...x...x.', 0, 0.9, 0.2);
    [...(h > 2 ? '..xx..x...xx..xx' : h > 1 ? '..xx..x...xx..x.' : '..x...x...x...x.')].forEach((c, k) => { if (c !== '.') p.put(b * 16 + k, 'bass2', roots[(b * 2 + (k >> 3)) % 8] + 12, 0.8, 0.8); });
  }
  if (h > 1) for (let b = 0; b < 4; b++) p.put(b * 16, 'drone', [40, h > 2 ? 46 : 47], 15.5, h > 2 ? 0.7 : 0.5);
  return { id: `machine-${h}`, bpm: 60, bars: 4, pump: 0.4, count: [], notes: sort(p.notes), open: bars(4, () => 1200 + h * 900) };
});

/** one recording serves all notes with the same name */
export const name = (n: Note) => `${n.i}:${n.n.join('+')}:${INSTRUMENTS[n.i].long(1) === INSTRUMENTS[n.i].long(2) ? '' : n.len}`;
export function record(n: Note, step: number, rate: number) {
  const m = INSTRUMENTS[n.i], s = n.len * step;
  const ears = (m.wide ? [0, 1] : [0]).map((ear) => { const t = new Tape(m.long(s) + (m.room ? 0.45 : 0.01), rate, 7 + ear * 31 + n.n[0]); m.make(t, n.n, s); return t.done(m.vol); });
  return m.room ? hall(ears, m.room, 0.6) : ears;
}
