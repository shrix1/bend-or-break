/**
 * From camera pictures to body heights: where somebody stands, how tall they are in the picture, and what of them touches the steel.
 * Picture units: both axes in picture heights, u from the left (already mirrored, like a mirror on the wall), v from the top.
 * No browser things in here, so that it can be tested by itself.
 */
import { type Bar, type Ruling, toSegment } from '../judge.ts';
import { RULES } from '../rules.ts';

/** joints as they come from the tracker: 33 times u, v, visibility */
export type Joints33 = Float32Array;
/** the tracker names sides as somebody facing the camera; in the mirrored picture its "right" is on the left side of the screen */
export const J = { nose: 0, earL: 8, earR: 7, shL: 12, shR: 11, elL: 14, elR: 13, wrL: 16, wrR: 15, inL: 20, inR: 19, hipL: 24, hipR: 23, knL: 26, knR: 25, anL: 28, anR: 27, heL: 30, heR: 29, toL: 32, toR: 31 } as const;

/** one player in one camera picture */
export interface Seen { at: number; joints: Joints33; /** region of the mask: u, v, width, height */ box: [number, number, number, number]; mask: Uint8Array; gw: number; gh: number }
/** where hips, ankles and shoulders of this person are while standing, in body heights. It differs by up to 0.06 between people and cameras. */
export interface Rest { hip: number; ankle: number; shoulder: number }
/** how the picture maps onto the lane: body height, middle of the lane, floor */
export interface Fit { h: number; x: number; floor: number; rest?: Rest }
export const toLane = (f: Fit, u: number, v: number): [number, number] => [(u - f.x) / f.h, (f.floor - v) / f.h];

const at = (j: Joints33, k: number): [number, number, number] => [j[k * 3], j[k * 3 + 1], j[k * 3 + 2]];
const mid = (a: number[], b: number[]): [number, number] => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const dist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** highest point of the body near the head, from the mask */
export function headTop(s: Seen): number {
  const [nx, ny] = at(s.joints, J.nose), t = dist(mid(at(s.joints, J.shL), at(s.joints, J.shR)), mid(at(s.joints, J.hipL), at(s.joints, J.hipR))), [bu, bv, bw, bh] = s.box;
  const c0 = Math.max(0, Math.floor(((nx - t * 0.16 - bu) / bw) * s.gw)), c1 = Math.min(s.gw - 1, Math.ceil(((nx + t * 0.16 - bu) / bw) * s.gw)), rn = Math.floor(((ny - bv) / bh) * s.gh), far = Math.max(0, rn - Math.ceil(((t * 0.62) / bh) * s.gh));
  for (let r = far; r <= rn && r < s.gh; r++) { let n = 0; for (let c = c0; c <= c1; c++) if (s.mask[r * s.gw + c] > 128) n++; if (n >= 2) return bv + (r / s.gh) * bh; }
  return ny - t * 0.42;
}

export interface Measure extends Fit { /** stands straight, arms anywhere */ upright: boolean; /** ankles are in the picture */ feet: boolean }
/** how tall somebody is in the picture right now. Trust it only while `upright`. */
export function measure(s: Seen): Measure {
  const j = s.joints, S = mid(at(j, J.shL), at(j, J.shR)), P = mid(at(j, J.hipL), at(j, J.hipR)), trunk = dist(S, P), top = headTop(s), aL = at(j, J.anL), aR = at(j, J.anR), kL = at(j, J.knL), kR = at(j, J.knR);
  const feet = aL[2] > 0.6 && aR[2] > 0.6 && Math.max(aL[1], aR[1]) < 0.985, knees = kL[2] > 0.5 && kR[2] > 0.5 && Math.max(kL[1], kR[1]) < 0.99;
  // the tracker sees standing hips at 0.48 to 0.535 of the height, ankles at 0.04, shoulders 0.285 above the hips
  const byHead = (P[1] - top) / 0.49, byTrunk = trunk / 0.285, byFeet = feet ? (Math.max(aL[1], aR[1]) - top) / 0.961 : 0, h = feet ? byFeet * 0.8 + byHead * 0.2 : byHead * 0.65 + byTrunk * 0.35;
  const ankle = mid(aL, aR), straight = feet ? P[1] < ankle[1] - h * 0.38 : knees ? mid(kL, kR)[1] - P[1] > h * 0.17 : true;
  const upright = Math.abs(S[0] - P[0]) < trunk * 0.24 && P[1] > S[1] && straight && byHead > byTrunk * 0.74 && byHead < byTrunk * 1.4;
  return { h, x: P[0], floor: feet ? Math.max(aL[1], aR[1]) + 0.039 * h : P[1] + 0.51 * h, upright, feet };
}

/** the skeleton as sticks: name, two ends, how thick a dressed person is around them (body heights) */
export function sticks(j: Joints33): { name: string; a: [number, number]; b: [number, number]; r: number }[] {
  const p = (k: number): [number, number] => [j[k * 3], j[k * 3 + 1]], S = mid(p(J.shL), p(J.shR)), P = mid(p(J.hipL), p(J.hipR)), E = mid(p(J.earL), p(J.earR)), up: [number, number] = [E[0] - S[0], E[1] - S[1]], crown: [number, number] = [E[0] + up[0] * 0.3, E[1] + up[1] * 0.3], tip = (w: number, i: number): [number, number] => { const a = p(w), b = p(i); return [b[0] + (b[0] - a[0]) * 0.5, b[1] + (b[1] - a[1]) * 0.5]; };
  return [
    { name: 'Head', a: E, b: crown, r: 0.078 }, { name: 'Neck', a: S, b: E, r: 0.05 }, { name: 'Chest', a: mid(S, P), b: S, r: 0.115 }, { name: 'Belly', a: P, b: mid(S, P), r: 0.115 },
    { name: 'Left shoulder', a: S, b: p(J.shL), r: 0.066 }, { name: 'Right shoulder', a: S, b: p(J.shR), r: 0.066 }, { name: 'Left elbow', a: p(J.shL), b: p(J.elL), r: 0.056 }, { name: 'Right elbow', a: p(J.shR), b: p(J.elR), r: 0.056 },
    { name: 'Left hand', a: p(J.elL), b: tip(J.wrL, J.inL), r: 0.05 }, { name: 'Right hand', a: p(J.elR), b: tip(J.wrR, J.inR), r: 0.05 }, { name: 'Backside', a: p(J.hipL), b: p(J.hipR), r: 0.085 },
    { name: 'Left knee', a: p(J.hipL), b: p(J.knL), r: 0.075 }, { name: 'Right knee', a: p(J.hipR), b: p(J.knR), r: 0.075 }, { name: 'Left leg', a: p(J.knL), b: p(J.anL), r: 0.058 }, { name: 'Right leg', a: p(J.knR), b: p(J.anR), r: 0.058 },
    { name: 'Left foot', a: p(J.heL), b: p(J.toL), r: 0.045 }, { name: 'Right foot', a: p(J.heR), b: p(J.toR), r: 0.045 },
  ];
}

/**
 * The referee for people. A spot of the outline counts when it is inside a bar by more than `forgive`.
 * What stands behind somebody never counts: the tracker has already thrown away everything that is not near the skeleton.
 */
export function ruleSeen(s: Seen, f: Fit, bars: Bar[], forgive = RULES.forgive): Ruling {
  const [bu, bv, bw, bh] = s.box; let inside = 0, all = 0, gap = 9, near: [number, number] = [0, 0], sx = 0, sy = 0; const parts = sticks(s.joints), hits = new Map<string, number>();
  const name = (u: number, v: number) => { let best = 9, n = ''; for (const q of parts) { const d = toSegment(u, v, q.a[0], q.a[1], q.b[0], q.b[1]) / f.h - q.r; if (d < best) { best = d; n = q.name; } } return n; };
  // a bar can only matter to rows it reaches
  for (let r = 0; r < s.gh; r++) {
    const v = bv + ((r + 0.5) / s.gh) * bh, y = (f.floor - v) / f.h; if (y < -0.03) continue;
    for (let c = 0; c < s.gw; c++) {
      if (s.mask[r * s.gw + c] < 128) continue; all++; const u = bu + ((c + 0.5) / s.gw) * bw, x = (u - f.x) / f.h; let d = 9; for (const b of bars) d = Math.min(d, toSegment(x, y, b.x1, b.y1, b.x2, b.y2) - b.w / 2);
      if (d < gap) { gap = d; near = [u, v]; } if (d < -forgive) { inside++; sx += x; sy += y; const n = name(u, v); hits.set(n, (hits.get(n) ?? 0) + 1); }
    }
  }
  let part = '', most = 0; for (const [n, k] of hits) if (k > most) { most = k; part = n; } if (!part && all) part = name(near[0], near[1]);
  return { share: all ? inside / all : 0, part, gap, at: inside ? [sx / inside, sy / inside] : toLane(f, near[0], near[1]) };
}
/** where the joints that show a jump are right now */
export function rest(s: Seen, f: Fit): Rest { const j = s.joints, Y = (k: number) => (f.floor - j[k * 3 + 1]) / f.h; return { hip: (Y(J.hipL) + Y(J.hipR)) / 2, ankle: Math.min(Y(J.anL), Y(J.anR)), shoulder: (Y(J.shL) + Y(J.shR)) / 2 }; }
/**
 * How far somebody is off the floor, in body heights, compared with how the same person stands.
 * Fast feet blur, so hips and shoulders count too; but with both feet seen on the floor, stretching is not jumping.
 */
export function lift(s: Seen, f: Fit): number {
  const j = s.joints, seen = [J.anL, J.anR].every((k) => j[k * 3 + 2] > 0.5 && j[k * 3 + 1] < 0.985), now = rest(s, f), was = f.rest ?? { hip: 0.51, ankle: 0.042, shoulder: 0.795 };
  // shoulders also rise a little when the arms go up
  const body = Math.max(now.hip - was.hip, now.shoulder - was.shoulder - 0.025), feet = seen ? now.ankle - was.ankle : 9;
  if (height(s, f) < 0.62) return Math.min(0, body); return !seen ? body : feet < 0.015 ? Math.max(feet, body - 0.045) : Math.max(feet, body);
}
/** 1 = as high as when this person stands, 0 = on the floor: hips or shoulders, whichever has come down further */
export function height(s: Seen, f: Fit): number { const now = rest(s, f), was = f.rest ?? { hip: 0.51, ankle: 0.042, shoulder: 0.795 }; return Math.min(now.hip / was.hip, now.shoulder / was.shoulder); }
/** come up again: shoulders at least at four fifths of their standing height, as with anybody who looks at the screen. Bent over with the hands on the floor does not count, though the hips are high. */
export const stands = (s: Seen, f: Fit): boolean => rest(s, f).shoulder / (f.rest?.shoulder ?? 0.795) > 0.8;
/**
 * Has somebody who is out of sight gone down to the floor? Most cameras do not see the floor, so whoever lies down leaves the picture.
 * `was` = the last pictures with this person in them, oldest first: they show somebody low already, or on the way down fast.
 */
export function wentDown(was: readonly { s: Seen; f: Fit }[]): boolean {
  const last = was[was.length - 1]; if (!last || Math.abs(hipX(last.s, last.f)) > 0.9) return false; const now = height(last.s, last.f); if (now < 0.74) return true;
  const before = was.find((q) => last.s.at - q.s.at < 420); return !!before && before !== last && now < 0.92 && (height(before.s, before.f) - now) / Math.max(0.05, (last.s.at - before.s.at) / 1000) > 0.55;
}

/** height that a jump over the cubes needs: about 10 cm for a tall adult */
export const JUMP = 0.055;
export const hipX = (s: Seen, f: Fit) => ((s.joints[J.hipL * 3] + s.joints[J.hipR * 3]) / 2 - f.x) / f.h;
/** left the lane: beside it nothing strikes, so nobody may wait there. Only whoever lies on the floor, a whole body long, gets more room. */
export const outside = (s: Seen, f: Fit) => Math.abs(hipX(s, f)) > (height(s, f) < 0.3 ? 0.95 : 0.66);

/** which hand is up: fingers above the nose, forearm upright. Fists at the chin do not count. */
export function handsUp(s: Seen, h: number): 'left' | 'right' | 'both' | null {
  const j = s.joints, Y = (k: number) => j[k * 3 + 1], nose = Y(J.nose), up = (w: number, i: number, e: number) => j[w * 3 + 2] > 0.4 && Math.min(Y(w), Y(i)) < nose - 0.015 * h && Y(w) < nose + 0.035 * h && Y(w) < Y(e) - 0.05 * h, l = up(J.wrL, J.inL, J.elL), r = up(J.wrR, J.inR, J.elR);
  return l && r ? 'both' : l ? 'left' : r ? 'right' : null;
}

export type Advice = 'ok' | 'nobody' | 'dark' | 'back' | 'closer' | 'middle' | 'apart' | 'up' | 'down' | 'straight';
/** does somebody stand so that the game can be played? `u0`..`u1` = the part of the picture that belongs to this player, `outer` = side with free floor */
export function advise(m: Measure | null, light: number, u0: number, u1: number, outer: 'left' | 'right' | 'both'): Advice {
  if (light < 26) return 'dark'; if (!m) return 'nobody'; if (!m.upright) return 'straight';
  const top = m.floor / m.h, low = (m.floor - 1) / m.h, left = (m.x - u0) / m.h, right = (u1 - m.x) / m.h;
  if (top < 1.03) return low < -0.12 ? 'up' : 'back'; if (low > 0.44) return top > 1.45 ? 'down' : 'back'; if (m.h < 0.4) return 'closer';
  const needL = outer === 'right' ? 0.17 : 0.4, needR = outer === 'left' ? 0.17 : 0.4;
  if (left < needL && right < needR) return 'back'; if (left < needL) return outer === 'right' ? 'apart' : 'middle'; if (right < needR) return outer === 'left' ? 'apart' : 'middle';
  return 'ok';
}
