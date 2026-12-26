/** Sound out of plain arithmetic: every effect and every note is drawn into memory once and then only played back. Runs in Node as well, so tests can listen. */
const TAU = Math.PI * 2, STEP = 16;
/** a value along a sound: x runs 0..1 over its length, t in seconds */
export type Curve = number | ((x: number, t: number) => number);
export const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
/** noise that is the same every time */
export function dice(seed: number) { let a = seed | 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const glide = (a: number, b: number) => (x: number) => a * (b / a) ** x;
export const drop = (a: number, b: number, tau: number) => (_x: number, t: number) => b + (a - b) * Math.exp(-t / tau);
export const fall = (p: number) => (x: number) => (1 - x) ** p;
export const swell = (p: number) => (x: number) => x ** p;
/** up until `at`, then down */
export const arch = (at: number, up = 1.6, down = 1.6) => (x: number) => (x < at ? (x / at) ** up : ((1 - x) / (1 - at)) ** down);

export interface Voice {
  wave: 'sine' | 'saw' | 'square' | 'noise'; at?: number; len: number; vol?: number; f?: Curve; amp?: Curve;
  /** voices side by side, and how far they are out of tune (0.01 = 1 percent) */
  n?: number; spread?: number;
  filter?: 'lp' | 'bp' | 'hp'; cut?: Curve; q?: number; drive?: number;
  /** seconds to fade in: 0.0015 keeps the start free of clicks */
  soft?: number;
}
/** [ratio to the lowest tone, loudness, how long it rings compared with the lowest] */
export type Modes = [number, number, number][];
/** a flat bar and a thick plate: their partials are not in tune with each other, which is what makes it steel; close pairs make it shimmer */
export const BAR: Modes = [[1, 1, 1], [1.004, 0.5, 0.92], [2.756, 0.62, 0.7], [2.771, 0.34, 0.62], [5.404, 0.42, 0.45], [5.43, 0.2, 0.4], [8.933, 0.24, 0.28], [13.34, 0.13, 0.17], [18.64, 0.07, 0.1]];
export const PLATE: Modes = [[1, 1, 1], [1.006, 0.6, 0.9], [1.59, 0.55, 0.85], [2.14, 0.6, 0.74], [2.155, 0.4, 0.7], [2.92, 0.42, 0.6], [3.5, 0.36, 0.52], [4.06, 0.36, 0.46], [4.6, 0.26, 0.4], [5.98, 0.24, 0.33], [7.3, 0.18, 0.27], [8.9, 0.15, 0.21], [11.2, 0.11, 0.16], [14.6, 0.07, 0.11]];

const X = new Float64Array(STEP);
/** one strip of sound that is being made. Nothing is computed until `step()` is called: long work can be spread over many pictures. */
export class Tape {
  readonly d: Float32Array; readonly rate: number; readonly rnd: () => number; private readonly todo: (() => void)[] = [];
  constructor(seconds: number, rate: number, seed = 1) { this.d = new Float32Array(Math.ceil(seconds * rate)); this.rate = rate; this.rnd = dice(seed * 7919 + 13); }
  /** does the next piece of work (a few milliseconds at most); false = finished */
  step() { this.todo.shift()?.(); return this.busy; }
  get busy() { return this.todo.length > 0; }
  then(f: () => void) { this.todo.push(f); return this; }
  /** struck metal at pitch f that rings for `len` seconds; `hard` = how much of the bright partials */
  ring(at: number, f: number, len: number, vol: number, modes: Modes = BAR, hard = 1) { return this.then(() => this.struck(at, f, len, vol, modes, hard)); }
  play(v: Voice) { return this.then(() => this.voice(v)); }
  /** struck metal: tones that die away, the high ones first */
  private struck(at: number, f: number, len: number, vol: number, modes: Modes, hard: number) {
    const { d, rate, rnd } = this, from = Math.round(at * rate), edge = 0.0005 * rate;
    for (const [ratio, amp, ring] of modes) {
      const w = (TAU * f * ratio * (1 + (rnd() - 0.5) * 0.004)) / rate; if (w > Math.min(0.84 * Math.PI, (TAU * 15000) / rate)) continue;
      const long = len * ring * rate, r = Math.exp(-6.2 / long), c = 2 * r * Math.cos(w), rr = r * r, to = Math.min(d.length, from + Math.floor(long * 1.1)); let y1 = 0, y = vol * amp * (ratio > 4 ? hard : 1) * (0.85 + rnd() * 0.3) * Math.sin(w);
      for (let i = from; i < to; i++) { d[i] += i - from < edge ? (y * (i - from)) / edge : y; const z = c * y - rr * y1; y1 = y; y = z; }
    }
  }
  /** everything else: tones, chords of detuned saws, noise, with a filter that moves */
  private voice(v: Voice) {
    const { d, rate, rnd } = this, from = Math.round((v.at ?? 0) * rate), n = Math.min(d.length - from, Math.floor(v.len * rate)); if (n <= 0) return;
    const get = (c: Curve | undefined, i: number, or: number) => (c === undefined ? or : typeof c === 'number' ? c : c(Math.min(1, i / n), i / rate));
    const many = v.n ?? 1, ph = Array.from({ length: many }, (_, k) => (k === 0 ? 0 : rnd())), tune = ph.map((_, k) => (1 + (many > 1 ? (k / (many - 1) - 0.5) * 2 : 0) * (v.spread ?? 0)) / rate), vol = (v.vol ?? 1) / Math.sqrt(many), soft = Math.max(1, (v.soft ?? 0.0015) * rate), drive = v.drive ?? 0, back = drive ? 1 / Math.tanh(1 + drive) : 1, damp = 1 / (v.q ?? 0.8), end = Math.min(n, 0.004 * rate), kind = v.wave, type = v.filter;
    let f = get(v.f, 0, 440), a = get(v.amp, 0, 1), cut = get(v.cut, 0, 1000), s1 = 0, s2 = 0;
    for (let i = 0; i < n; i += STEP) {
      const m = Math.min(STEP, n - i), f1 = get(v.f, i + m, 440), a1 = get(v.amp, i + m, 1), fm = (f + f1) / 2, o = from + i;
      if (kind === 'noise') for (let k = 0; k < m; k++) X[k] = rnd() * 2 - 1;
      else { X.fill(0); for (let q = 0; q < many; q++) { const dt = fm * tune[q]; let p = ph[q]; if (kind === 'sine') for (let k = 0; k < m; k++) { X[k] += Math.sin(TAU * p); p += dt; if (p >= 1) p -= 1; } else for (let k = 0; k < m; k++) { X[k] += saw(p, dt); if (kind === 'square') X[k] -= saw(p < 0.5 ? p + 0.5 : p - 0.5, dt); p += dt; if (p >= 1) p -= 1; } ph[q] = p; } }
      if (type) { const g = Math.tan(Math.PI * Math.min(cut / rate, 0.44)), h = g + damp, dn = 1 / (1 + g * h); for (let k = 0; k < m; k++) { const hp = (X[k] - h * s1 - s2) * dn, bp = g * hp + s1, lp = g * bp + s2; s1 = g * hp + bp; s2 = g * bp + lp; X[k] = type === 'lp' ? lp : type === 'bp' ? bp * damp : hp; } cut = get(v.cut, i + m, 1000); }
      if (drive) for (let k = 0; k < m; k++) X[k] = Math.tanh(X[k] * (1 + drive)) * back;
      const da = (a1 - a) / m; for (let k = 0; k < m; k++) { let x = X[k] * (a + da * k) * vol; const j = i + k; if (j < soft) x *= j / soft; if (n - j < end) x *= (n - j) / end; d[o + k] += x; }
      f = f1; a = a1;
    }
  }
  /** press the whole strip into itself: denser, louder, a little dirty */
  press(k: number) { return this.then(() => { const { d } = this, b = 1 / Math.tanh(1 + k); for (let i = 0; i < d.length; i++) d[i] = Math.tanh(d[i] * (1 + k)) * b; }); }
  /** soften the top of the whole strip */
  dull(cut: number) { return this.then(() => { const { d } = this, a = 1 - Math.exp((-TAU * cut) / this.rate); let y = 0, z = 0; for (let i = 0; i < d.length; i++) { y += a * (d[i] - y); z += a * (y - z); d[i] = z; } }); }
  /** nothing below what a speaker can do, a clean end, and the loudest point at `peak` */
  done(peak = 1) { return this.then(() => { const { d, rate } = this, a = Math.exp((-TAU * 24) / rate), end = Math.min(d.length, Math.round(0.006 * rate)); let x1 = 0, y = 0, top = 1e-6; for (let i = 0; i < d.length; i++) { y = a * (y + d[i] - x1); x1 = d[i]; const left = d.length - 1 - i; d[i] = left < end ? (y * left) / end : y; top = Math.max(top, Math.abs(d[i])); } for (let i = 0; i < d.length; i++) d[i] *= peak / top; }); }
}
/** a saw without the harshness of a plain digital edge */
function saw(p: number, dt: number) { const x = 2 * p - 1; if (p < dt) { const t = p / dt; return x - t - t + t * t + 1; } if (p > 1 - dt) { const t = (p - 1) / dt; return x - t * t - t - t - 1; } return x; }
/**
 * Puts a finished recording into the hall: eight echoes that feed each other, dull like concrete, left and right different, and without the lows, which would only boom.
 * Drawn into the recording, because a room that is computed while playing costs as much as everything else together. The tapes need `tail` empty seconds at the end.
 */
export function hall(ears: Tape[], wet: number, ring = 0.8): Tape[] {
  const l = ears[0], r = ears[1] ?? new Tape((l.d.length - 0.5) / l.rate, l.rate), mono = ears.length < 2;
  r.then(() => {
    const { rate } = l, L = l.d, R = r.d; if (mono) R.set(L); const N = 8, size = [0.0231, 0.0297, 0.0373, 0.0419, 0.0479, 0.0533, 0.0617, 0.0713].map((s) => Math.round(s * rate)), start = size.map((_, i) => size.slice(0, i).reduce((a, b) => a + b, 0)), box = new Float32Array(start[7] + size[7]), keep = size.map((s) => 10 ** ((-3 * s) / (ring * rate))), low = new Float64Array(N), pos = new Int32Array(N), damp = 1 - Math.exp((-TAU * 3400) / rate), wait = Math.round(0.009 * rate), pre = new Float32Array(wait * 2), n = L.length, end = Math.round(0.08 * rate), deep = 1 - Math.exp((-TAU * 260) / rate); let w = 0, la = 0, lb = 0;
    for (let i = 0; i < n; i++) {
      const a = pre[w * 2], b = pre[w * 2 + 1]; pre[w * 2] = L[i] - (la += deep * (L[i] - la)); pre[w * 2 + 1] = R[i] - (lb += deep * (R[i] - lb)); if (++w === wait) w = 0; let sum = 0, x = 0, y = 0;
      for (let k = 0; k < N; k++) { const v = (low[k] += damp * (box[start[k] + pos[k]] - low[k])) * keep[k]; sum += v; if (k & 1) y += k & 2 ? -v : v; else x += k & 2 ? -v : v; }
      sum *= 2 / N; for (let k = 0; k < N; k++) { box[start[k] + pos[k]] = low[k] * keep[k] - sum + (k & 1 ? b : a) * (k & 4 ? -1 : 1); if (++pos[k] === size[k]) pos[k] = 0; }
      const f = i > n - end ? (n - 1 - i) / end : 1; L[i] = (L[i] + x * wet) * f; R[i] = (R[i] + y * wet) * f;
    }
  });
  return [l, r];
}
