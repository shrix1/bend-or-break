/**
 * Where hand and blade are at any moment. A pure function of the time: after a dropped picture the blade is simply where the music is,
 * and trails are drawn by asking for moments that have just passed.
 *
 * Local metres: u from the lane's middle away from the other player, y up, z to the camera; the players stand at z = 0.
 * The blade waits behind the players, crosses z = 0 at the beat, all of it at once and exactly on the announced line, and comes back round the outside.
 */
import { MOVES, type MoveId } from './moves.ts';

/** wrist and direction of the blade: u y z, du dy dz */
export type P6 = [number, number, number, number, number, number];
export interface Key { t: number; p: P6; /** stands still here */ stop?: boolean; /** speeds just before and just after */ vi?: P6; vo?: P6 }
export interface Beat { t: number; id: MoveId }

/** wrist to where the light begins, and the length of the light */
export const HILT = 0.64, LONG = 2.4;
export const WHIP = 0.17;
/** seconds that a move needs from the beat until the arm is clear of the lane */
const FOLLOW = 0.12, OUT = 0.34;
export const GUARD: P6 = [1.5, 1.02, -1.95, -0.66, 0.68, -0.32], REST: P6 = [1.62, 1.0, -2.1, -0.12, -0.9, 0.3], SALUTE: P6 = [1.28, 0.86, -2.15, -0.2, 0.98, -0.06];
const unit = (x: number, y: number, z: number): [number, number, number] => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };

/** how the arm swings through a line: cocked, at the beat, past it, and clear */
export interface Arc { cock: P6; deep: P6; hit: P6; past: P6; clear: P6; /** second blade: its wrist hangs this far from the first one */ twin: [number, number] | null }
export function arc(id: MoveId, tall: number): Arc {
  const m = MOVES[id], [x, y, tx, ty] = m.cuts[0].map((v) => v * tall), l = Math.hypot(tx - x, ty - y);
  if (!l) { // a thrust: from above and outside, point first, through the middle of the disc
    const d = unit(-0.5, -0.28, 0.82), far = HILT + LONG - 0.35, W = [x - d[0] * far, y - d[1] * far, -d[2] * far], at = (k: number): P6 => [W[0] + d[0] * k, W[1] + d[1] * k, W[2] + d[2] * k, ...d];
    return { cock: at(-0.72), deep: at(-0.95), hit: at(0), past: at(0.5), clear: at(-0.75), twin: null };
  }
  const dx = (tx - x) / l, dy = (ty - y) / l, spare = LONG - l, back = (dy < -0.6 ? spare : spare / 2) + HILT, u = x - dx * back, v = y - dy * back, hit: P6 = [u, v, 0, dx, dy, 0];
  const p = (a: number, b: number, c: number, e: number, f: number, g: number): P6 => [a, b, c, ...unit(e, f, g)], away = p(1.86, 1.9, 0.12, 0.12, 0.95, 0.3);
  // past the beat the blade turns towards the camera in the plane of eye and line: on the screen it never leaves the line, nobody who is clear seems to be cut
  const eye = unit(-1.4 - u, 1.3 - v, 5.75), past = p(u + eye[0] * 0.34, v + eye[1] * 0.34, eye[2] * 0.34, eye[0] + dx * 0.34, eye[1] + dy * 0.34, eye[2]);
  switch (id) {
    // cocked blades point back and inwards, low enough to be seen under the points
    case 'high': case 'tilt': return { cock: p(1.5, 1.42, -1.6, -0.62, 0.3, -0.72), deep: p(1.74, 1.56, -1.95, -0.42, 0.36, -0.83), hit, past, clear: away, twin: null };
    case 'waist': return { cock: p(1.5, 1.0, -1.5, -0.55, 0.1, -0.83), deep: p(1.78, 1.02, -1.9, -0.32, 0.12, -0.94), hit, past, clear: away, twin: null };
    case 'chop': return { cock: p(0.95, 1.72, -1.85, -0.72, 0.16, -0.67), deep: p(1.05, 1.95, -2.2, -0.62, 0.26, -0.74), hit, past, clear: p(0.7, 3, 0.15, 0.1, 0.92, 0.35), twin: null };
    case 'slant': return { cock: p(1.4, 1.7, -1.8, -0.6, 0.2, -0.77), deep: p(1.62, 1.9, -2.15, -0.42, 0.32, -0.85), hit, past, clear: p(1.3, 2.7, 0.15, 0.16, 0.92, 0.35), twin: null };
    case 'sweep': return { cock: p(1.6, 0.6, -1.4, -0.5, -0.09, -0.86), deep: p(1.84, 0.58, -1.75, -0.26, -0.09, -0.96), hit, past, clear: away, twin: null };
    default: { const low = m.cuts[1][1] * tall + dy * back; return { cock: p(u - 0.16, v + 0.12, -1.5, -0.42, 0.24, -0.87), deep: p(u + 0.04, v + 0.2, -1.8, -0.2, 0.3, -0.93), hit, past, clear: away, twin: [0, low - v] }; }
  }
}

/** the keys of one arm for a list of beats (seconds); `before` are keys that come first, `after` what follows the last beat */
export function keysFor(beats: Beat[], tall: number, before: Key[] = [], after: (t: number) => Key[] = () => []): Key[] {
  const keys = [...before];
  beats.forEach((b, i) => {
    const a = arc(b.id, tall), gap = i ? b.t - beats[i - 1].t : 9, point = MOVES[b.id].cuts[0][0] === MOVES[b.id].cuts[0][2] && MOVES[b.id].cuts[0][1] === MOVES[b.id].cuts[0][3];
    if (gap > 1.6) keys.push({ t: b.t - Math.min(1.05, gap - 0.75), p: GUARD, stop: true });
    if (gap > 1.1) keys.push({ t: b.t - 0.5, p: a.cock }); else if (point) keys.push({ t: b.t - 0.36, p: [1.3, 2, -2.35, ...unit(-0.1, 0.95, 0.1)] });
    keys.push({ t: b.t - WHIP, p: a.deep, stop: true });
    // in: ever faster until the beat. Out: on towards the camera, slowing down
    const vi = a.hit.map((v, k) => ((v - a.deep[k]) * 1.85) / WHIP) as P6, vo = point ? vi.map((v) => v * 0.6) as P6 : a.past.map((v, k) => ((v - a.hit[k]) * 1.7) / FOLLOW) as P6;
    keys.push({ t: b.t, p: a.hit, vi, vo }, { t: b.t + FOLLOW, p: a.past }, { t: b.t + OUT, p: a.clear });
  });
  if (beats.length) keys.push(...after(beats[beats.length - 1].t + OUT)); return keys;
}
/** pose at a moment: cubic between keys, never beyond them */
export function at(keys: Key[], t: number, out: P6 = [0, 0, 0, 0, 0, 0]): P6 {
  const n = keys.length; let i = 0, j = n - 1; if (t <= keys[0].t) { copy(keys[0].p, out); return out; } if (t >= keys[j].t) { copy(keys[j].p, out); return out; }
  while (j - i > 1) { const m = (i + j) >> 1; if (keys[m].t <= t) i = m; else j = m; }
  const a = keys[i], b = keys[j], h = b.t - a.t, k = (t - a.t) / h, k2 = k * k, k3 = k2 * k;
  for (let c = 0; c < 6; c++) { const va = a.vo ? a.vo[c] : slope(keys, i, c), vb = b.vi ? b.vi[c] : slope(keys, j, c); out[c] = (2 * k3 - 3 * k2 + 1) * a.p[c] + (k3 - 2 * k2 + k) * h * va + (3 * k2 - 2 * k3) * b.p[c] + (k3 - k2) * h * vb; }
  const l = Math.hypot(out[3], out[4], out[5]) || 1; out[3] /= l; out[4] /= l; out[5] /= l; return out;
}
const copy = (a: P6, b: P6) => { for (let c = 0; c < 6; c++) b[c] = a[c]; };
/** speed through a key, limited so that nothing swings past it */
function slope(keys: Key[], i: number, c: number) {
  const b = keys[i]; if (b.stop || i === 0 || i === keys.length - 1) return 0; const a = keys[i - 1], d = keys[i + 1], h0 = b.t - a.t, h1 = d.t - b.t, s0 = (b.p[c] - a.p[c]) / h0, s1 = (d.p[c] - b.p[c]) / h1;
  if (s0 * s1 <= 0) return 0; const v = (h1 * s0 + h0 * s1) / (h0 + h1); return Math.sign(v) * Math.min(Math.abs(v), 3 * Math.min(Math.abs(s0), Math.abs(s1)));
}
/** a thrust whirls round its disc: how wide (0..1) and where, at `t` seconds after the beat */
export const whirl = (t: number) => (t < -0.6 || t > 0.3 ? 0 : t < -0.1 ? smooth((t + 0.6) / 0.5) : t < 0.08 ? 1 : 1 - smooth((t - 0.08) / 0.22));
/** how far the second blade is out, 0..1 */
export const twin = (t: number) => (t < -0.95 || t > 0.42 ? 0 : t < -0.5 ? smooth((t + 0.95) / 0.45) : t < 0.16 ? 1 : 1 - smooth((t - 0.16) / 0.26));
const smooth = (x: number) => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };
