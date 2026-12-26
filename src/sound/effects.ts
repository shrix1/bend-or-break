/** The recipes of all effects. `level` is the loudest point of the finished sound; the balance between them was measured, not guessed: see tests/sound.test.ts. */
import { arch, BAR, drop, fall, glide, hall, hz, PLATE, swell, Tape, type Modes } from './synth.ts';
export type Effect = 'shape' | 'count' | 'wind' | 'strike' | 'clear' | 'hit' | 'plate' | 'pick' | 'title' | 'ko' | 'win' | 'dark' | 'cube' | 'rush' | 'shatter' | 'ignite' | 'swing' | 'zap' | 'charge';
/** seconds of echo after every effect */
export const TAIL = 0.7;
export interface Recipe {
  len: number; level: number;
  /** how many different recordings: repeated sounds never come twice in a row the same */
  takes?: number;
  /** k changes the sound itself (else k only changes the pitch, see `up`) */
  kinds?: number; up?: number[];
  /** left and right ear get their own noise and tuning */
  wide?: boolean;
  /** seconds between start and the moment the ear takes for "now" */
  peak?: number;
  /** pushes the music down for a moment */
  duck?: number;
  make: (t: Tape, k: number) => void;
}
const BELL: Modes = [[1, 1, 1], [1.002, 0.5, 0.9], [2, 0.5, 0.65], [3.01, 0.28, 0.42], [4.1, 0.12, 0.28], [5.43, 0.1, 0.18]], SIN = (x: number) => Math.sin(Math.PI * Math.min(1, x));
export const EFFECTS: Record<Effect, Recipe> = {
  // a motor turns the bars, they lock with a clank
  shape: { len: 1.05, level: 0.46, takes: 2, make: (t) => { t.play({ wave: 'saw', n: 3, spread: 0.012, len: 0.44, f: (x) => 58 + 74 * SIN(x * 0.8), filter: 'bp', cut: glide(420, 1700), q: 1.6, amp: arch(0.78, 0.8, 1), vol: 0.9 }).play({ wave: 'noise', len: 0.44, filter: 'bp', cut: glide(700, 2600), q: 2.4, amp: arch(0.8, 1.6, 1), vol: 0.35 }).play({ wave: 'sine', at: 0.44, len: 0.16, f: drop(210, 74, 0.02), amp: fall(1.6), vol: 0.9 }).ring(0.44, 208, 0.55, 0.34, PLATE).ring(0.452, 624, 0.22, 0.1); } },
  // hammer on an anvil, higher from count to count
  count: { len: 1.15, level: 0.54, kinds: 3, make: (t, k) => { const f = [165, 196, 247][k]; t.play({ wave: 'sine', len: 0.34, f: drop(230 + k * 24, 54 + k * 8, 0.03), amp: fall(2), vol: 0.75, drive: 0.8 }).play({ wave: 'noise', len: 0.02, filter: 'hp', cut: 2200, amp: fall(2), vol: 0.5 }).ring(0, f, 1.05, 0.62, PLATE).ring(0.001, f * 2, 0.8, 0.44).press(0.5); } },
  // the machine draws breath and lets go: fullest after 0.3 s, over after 0.38 s, so that the impact stands alone
  wind: { len: 0.385, level: 0.5, takes: 2, wide: true, peak: 0.3, make: (t) => { t.play({ wave: 'noise', len: 0.385, filter: 'bp', cut: (x) => 260 * 12 ** Math.min(1, x / 0.8), q: 1.1, amp: arch(0.79, 2, 1.3), vol: 1 }).play({ wave: 'saw', n: 5, spread: 0.012, len: 0.385, f: glide(55, 92), filter: 'lp', cut: glide(180, 1900), amp: arch(0.79, 1.8, 1.2), vol: 0.8 }); } },
  strike: { len: 2.1, level: 1, takes: 2, wide: true, duck: 0.5, make: (t) => { t.play({ wave: 'sine', len: 1, f: drop(170, 38, 0.055), amp: fall(2.1), vol: 0.72, drive: 1.6 }).play({ wave: 'noise', len: 0.42, filter: 'lp', cut: drop(6200, 170, 0.045), amp: fall(2.4), vol: 1 }).play({ wave: 'noise', len: 0.018, filter: 'hp', cut: 1600, amp: fall(1.5), vol: 0.6 }).play({ wave: 'noise', len: 0.3, filter: 'bp', cut: drop(1900, 620, 0.08), q: 0.7, amp: fall(2.2), vol: 0.9 }).ring(0, 98, 2, 0.6, PLATE).ring(0.002, 147, 1.6, 0.46, PLATE).ring(0.004, 311, 1.1, 0.36).ring(0.006, 494, 0.8, 0.2).press(1.1); } },
  // air lets go, three bells: e, b, e fits every song
  clear: { len: 1.25, level: 0.4, takes: 2, make: (t) => { t.play({ wave: 'noise', len: 0.3, filter: 'bp', cut: glide(3400, 900), q: 0.8, amp: fall(2.2), vol: 0.32 }); [76, 83, 88].forEach((m, i) => t.ring(0.015 + i * 0.062, hz(m), 1 - i * 0.05, 0.34 - i * 0.04, BELL)); } },
  hit: { len: 0.75, level: 0.86, takes: 3, duck: 0.6, make: (t) => { t.play({ wave: 'sine', len: 0.36, f: drop(290, 50, 0.036), amp: fall(1.8), vol: 0.75, drive: 1.3 }).play({ wave: 'noise', len: 0.24, filter: 'bp', cut: drop(2500, 520, 0.05), q: 0.6, amp: fall(1.7), vol: 1.3 }).play({ wave: 'square', len: 0.2, f: drop(210, 74, 0.06), filter: 'lp', cut: drop(2200, 380, 0.05), amp: fall(1.4), vol: 0.55 }).ring(0.006, 262, 0.65, 0.46, PLATE, 0.8).press(1.3); } },
  plate: { len: 1.2, level: 0.36, takes: 3, make: (t) => { t.ring(0, 452, 1.1, 0.4).ring(0.012, 301, 0.7, 0.2, PLATE).ring(0.13, 466, 0.5, 0.15).ring(0.21, 459, 0.35, 0.08); t.then(() => { const { d, rate } = t; for (let i = 0; i < d.length; i++) d[i] *= 0.76 + 0.24 * Math.cos((i / rate) * 21); }); } },
  pick: { len: 0.42, level: 0.52, kinds: 2, make: (t, k) => { t.play({ wave: 'sine', len: 0.05, f: drop(420, 150, 0.01), amp: fall(1.5), vol: 0.8 }).play({ wave: 'square', len: k ? 0.07 : 0.1, f: hz(76), filter: 'lp', cut: 2600, amp: fall(1.2), vol: 0.24 }).ring(0, hz(76), 0.2, 0.3, BELL); if (k) t.play({ wave: 'square', at: 0.07, len: 0.14, f: hz(83), filter: 'lp', cut: 3000, amp: fall(1.4), vol: 0.26 }).ring(0.07, hz(83), 0.32, 0.34, BELL); } },
  // a press stamps the title: low horns and steel
  title: { len: 1.9, level: 0.58, wide: true, duck: 0.6, make: (t) => { t.play({ wave: 'saw', n: 7, spread: 0.011, len: 1.7, f: hz(40), filter: 'lp', cut: (_x, s) => 170 + 1900 * Math.exp(-s / 0.24), q: 0.9, amp: fall(1.5), vol: 0.9, drive: 0.9, soft: 0.008 }).play({ wave: 'saw', n: 3, spread: 0.007, len: 1.3, f: hz(47), filter: 'lp', cut: (_x, s) => 200 + 1500 * Math.exp(-s / 0.2), amp: fall(1.8), vol: 0.4, soft: 0.008 }).play({ wave: 'sine', len: 0.8, f: drop(130, 41.2, 0.04), amp: fall(1.7), vol: 0.9 }).play({ wave: 'noise', len: 0.16, filter: 'lp', cut: drop(4200, 260, 0.03), amp: fall(2), vol: 0.5 }).ring(0, 165, 1.5, 0.18, PLATE); } },
  ko: { len: 3.2, level: 1, wide: true, duck: 0.35, make: (t) => { t.play({ wave: 'sine', len: 2.2, f: drop(150, 30, 0.2), amp: fall(1.6), vol: 0.8, drive: 1.6 }).play({ wave: 'noise', len: 1.5, filter: 'lp', cut: drop(6800, 110, 0.13), amp: fall(2.2), vol: 1 }).play({ wave: 'saw', n: 5, spread: 0.014, len: 1.7, f: drop(262, 38, 0.36), filter: 'lp', cut: drop(2600, 130, 0.4), amp: fall(1.4), vol: 0.85 }).ring(0, 73.4, 3, 0.6, PLATE).ring(0.003, 110, 2.4, 0.5, PLATE).ring(0.006, 233, 1.6, 0.36); for (let i = 0; i < 16; i++) { const a = 0.2 + 1.7 * t.rnd() ** 1.5; t.ring(a, 420 + 1500 * t.rnd(), 0.4, 0.14 * (1 - a / 2.2)); } t.press(0.9); } },
  // horns: three steps up and a chord that stands
  win: { len: 2.7, level: 0.6, wide: true, duck: 0.6, make: (t) => {
    const horn = (at: number, m: number, len: number, vol: number) => t.play({ wave: 'saw', n: 3, spread: 0.0045, at, len, f: hz(m), filter: 'lp', cut: (_x, s) => 500 + 3400 * Math.min(1, s / 0.03) * Math.exp(-s / 0.6), q: 0.8, amp: fall(0.9), vol, drive: 0.35, soft: 0.012 }), boom = (at: number, vol: number) => t.play({ wave: 'sine', at, len: 0.5, f: drop(190, 65.4, 0.025), amp: fall(1.8), vol });
    [67, 72, 76].forEach((m, i) => { horn(i * 0.13, m, 0.17, 0.42); horn(i * 0.13, m - 12, 0.17, 0.3); }); boom(0, 0.6); boom(0.39, 1); [48, 60, 67, 72, 76, 79].forEach((m) => horn(0.39, m, 1.9, 0.3)); t.ring(0.39, hz(84), 1.5, 0.14, BELL).ring(0.39, 131, 1.6, 0.16, PLATE).ring(0.52, hz(88), 1.2, 0.08, BELL).ring(0.65, hz(91), 1.2, 0.07, BELL);
  } },
  // the current goes: a relay falls, the hum sinks
  dark: { len: 1.1, level: 0.55, make: (t) => { t.play({ wave: 'saw', n: 3, spread: 0.01, len: 0.85, f: glide(215, 34), filter: 'lp', cut: glide(2600, 110), amp: fall(1.1), vol: 0.8 }).play({ wave: 'sine', len: 0.7, f: glide(430, 42), amp: fall(1.3), vol: 0.35 }).ring(0, 640, 0.1, 0.4).ring(0.02, 98, 0.9, 0.36, PLATE).play({ wave: 'noise', len: 0.02, filter: 'bp', cut: 2600, amp: fall(1), vol: 0.6 }); } },
  // one cube clicks into place; k climbs a scale
  cube: { len: 0.3, level: 0.55, takes: 4, up: [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24], make: (t) => { t.play({ wave: 'sine', len: 0.09, f: drop(560, 196, 0.011), amp: fall(1.7), vol: 1 }).play({ wave: 'noise', len: 0.012, filter: 'bp', cut: 2900, q: 0.8, amp: fall(1), vol: 0.7 }).ring(0.001, 659, 0.24, 0.3, BAR, 0.6).ring(0.014, 988, 0.1, 0.12, BAR, 0.4); } },
  // a wave of cubes: wind, rumble and many edges that knock against each other
  rush: { len: 1.2, level: 0.6, takes: 2, wide: true, peak: 0.9, make: (t) => { t.play({ wave: 'noise', len: 1.2, filter: 'bp', cut: (x) => 300 + 2300 * x ** 2.2, q: 0.9, amp: arch(0.76, 2, 1.5), vol: 1 }).play({ wave: 'noise', len: 1.2, filter: 'lp', cut: 190, q: 1.2, amp: arch(0.76, 1.6, 1.6), vol: 0.9 }).play({ wave: 'saw', n: 5, spread: 0.02, len: 1.15, f: (x) => 52 + 44 * x * x, filter: 'lp', cut: glide(160, 1300), amp: arch(0.78, 1.8, 1.5), vol: 0.5 }); for (let i = 0; i < 30; i++) { const x = t.rnd() ** 0.62; t.ring(0.06 + 0.94 * x, 480 + 1100 * t.rnd(), 0.07, 0.05 + 0.16 * x, BAR, 0.5); } } },
  shatter: { len: 1.5, level: 0.72, takes: 2, wide: true, duck: 0.7, make: (t) => { t.play({ wave: 'sine', len: 0.3, f: drop(230, 52, 0.035), amp: fall(1.9), vol: 0.9 }).play({ wave: 'noise', len: 0.34, filter: 'bp', cut: drop(4300, 800, 0.05), q: 0.6, amp: fall(2.3), vol: 1 }); for (let i = 0; i < 48; i++) { const a = 1.15 * t.rnd() ** 2.1; t.ring(0.004 + a, 640 + 2300 * t.rnd(), 0.06 + 0.12 * t.rnd(), 0.26 * (1 - a / 1.3), BAR, 0.5); } t.press(0.4).dull(9500); } },
  // the blade comes on: a snap, up to pitch, then its hum
  ignite: { len: 1.25, level: 0.56, takes: 2, wide: true, make: (t) => { t.play({ wave: 'noise', len: 0.12, filter: 'bp', cut: glide(900, 5200), q: 0.9, amp: arch(0.3, 0.6, 1.6), vol: 0.8 }).play({ wave: 'saw', n: 5, spread: 0.007, len: 1.25, f: (_x, s) => 110 * (1 - 0.62 * Math.exp(-s / 0.055)), filter: 'lp', cut: (_x, s) => 420 + 5200 * Math.exp(-s / 0.13), q: 1.4, amp: (x, s) => (0.36 + 0.64 * Math.exp(-s / 0.2)) * (1 - x) ** 0.9, vol: 1, drive: 0.5, soft: 0.006 }).play({ wave: 'sine', len: 1.1, f: (_x, s) => 55 * (1 - 0.5 * Math.exp(-s / 0.06)), amp: fall(1), vol: 0.3 }).ring(0.05, 880, 0.35, 0.08, BELL); } },
  // the blade goes by: the hum bends up and down, loudest after 0.15 s; k = faster and higher
  swing: { len: 0.46, level: 0.38, takes: 3, up: [0, 3, 6], peak: 0.15, make: (t) => { const by = 0.31 + t.rnd() * 0.05, hump = (x: number) => SIN(x < by ? (x / by) / 2 : 0.5 + (x - by) / (1 - by) / 2); t.play({ wave: 'saw', n: 3, spread: 0.008, len: 0.46, f: (x) => 104 * (1.2 - 0.4 * x) * (1 + 0.3 * hump(x)), filter: 'lp', cut: (x) => 240 + 2300 * hump(x) ** 2, q: 1.5, amp: (x) => hump(x) ** 1.7, vol: 1 }).play({ wave: 'noise', len: 0.46, filter: 'bp', cut: (x) => 380 + 1900 * hump(x), q: 1.4, amp: (x) => hump(x) ** 2.4, vol: 0.7 }); } },
  // the blade touches somebody: sparks at an uneven beat, never shrill
  zap: { len: 0.6, level: 0.6, takes: 3, duck: 0.7, make: (t) => { const lv = Array.from({ length: 80 }, () => (t.rnd() < 0.3 ? 0.12 : 0.5 + t.rnd() * 0.5)), up = Array.from({ length: 80 }, () => 1 + t.rnd() * 1.1); t.play({ wave: 'noise', len: 0.5, filter: 'bp', cut: (x) => 3000 - 1500 * x, q: 0.8, amp: (x, s) => lv[Math.floor(s * 96)] * (1 - x) ** 1.3, vol: 1 }).play({ wave: 'saw', n: 2, spread: 0.02, len: 0.5, f: (_x, s) => 110 * up[Math.floor(s * 48)], filter: 'lp', cut: (x) => 3200 - 2300 * x, q: 1.6, amp: (x, s) => (0.4 + 0.6 * lv[Math.floor(s * 96)]) * (1 - x), vol: 0.9 }).play({ wave: 'sine', len: 0.2, f: drop(240, 60, 0.03), amp: fall(1.5), vol: 0.9 }).press(0.7).dull(7000); } },
  // something is about to come out of the floor: rises for a second, beats faster and faster, stops short
  charge: { len: 1, level: 0.62, wide: true, peak: 0.98, make: (t) => { const beat = (s: number) => 0.62 + 0.38 * Math.sin(Math.PI * 2 * (5 * s + 6 * s * s) - 1.5); t.play({ wave: 'saw', n: 5, spread: 0.01, len: 1, f: glide(58, 124), filter: 'lp', cut: glide(190, 2300), q: 1.5, amp: (x, s) => (0.12 + 0.88 * x ** 1.3) * beat(s), vol: 1, soft: 0.03 }).play({ wave: 'noise', len: 1, filter: 'bp', cut: glide(240, 2000), q: 1.2, amp: (x, s) => x ** 1.8 * beat(s), vol: 0.8 }).play({ wave: 'sine', len: 1, f: glide(44, 66), amp: swell(0.7), vol: 0.32, soft: 0.05 }); } },
};
/** how much of the hall is heard; the big ones fill it, small ones stay close */
const ROOM: Partial<Record<Effect, number>> = { strike: 0.2, ko: 0.24, hit: 0.18, title: 0.2, count: 0.2, win: 0.2, clear: 0.2, plate: 0.3, shatter: 0.2, cube: 0.13, pick: 0.1, wind: 0.08, charge: 0.12, swing: 0.13 };
/** the tapes of one effect, still to be computed, left and right */
export function tapes(what: Effect, k: number, take: number, rate: number) {
  const e = EFFECTS[what], kind = Math.max(0, Math.min((e.kinds ?? 1) - 1, Math.round(k)));
  const ears = hall((e.wide ? [0, 1] : [0]).map((ear) => { const t = new Tape(e.len + TAIL, rate, 100 + take * 10 + ear); e.make(t, kind); return t.done(); }), ROOM[what] ?? 0.16);
  ears[1].then(() => { let top = 0; for (const { d } of ears) for (let i = 0; i < d.length; i++) top = Math.max(top, Math.abs(d[i])); for (const { d } of ears) for (let i = 0; i < d.length; i++) d[i] *= e.level / top; }); return ears;
}
