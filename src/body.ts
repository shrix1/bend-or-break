/**
 * The stand-in player: a jointed body in units of its own standing height.
 * x runs to the right of the picture (0 = middle of the lane), y up from the floor, z towards the camera.
 * "Left" is the left side of the picture, which is also the player's own left, as in a mirror.
 */
export type V3 = [number, number, number];

export interface Pose {
  /** middle of the pelvis */
  px: number; py: number; pz: number;
  /** trunk: sideways lean (positive = to the right), forward bend, turn about the upright axis */
  lean: number; bend: number; yaw: number;
  headLean: number; headBend: number;
  /** palms and ankles */
  hl: V3; hr: V3; fl: V3; fr: V3;
  /** which way elbows and knees point: 0 = straight out to the side, 1 = towards the camera */
  elbow: number; knee: number;
}

export const BONE = { spine: 0.29, shoulder: 0.108, hip: 0.055, upper: 0.172, fore: 0.185, thigh: 0.245, shank: 0.246, neck: 0.05, head: 0.115, headR: 0.065 };

const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const unit = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** Two-bone reach: the middle joint, and the end pulled back into reach if it was too far away. */
function reach(from: V3, to: V3, a: number, b: number, pole: V3): { mid: V3; end: V3 } {
  let d = sub(to, from), l = len(d);
  const far = (a + b) * 0.998, near = Math.abs(a - b) + 0.01;
  const u = unit(d);
  l = Math.min(far, Math.max(near, l));
  d = [u[0] * l, u[1] * l, u[2] * l];
  const along = (a * a - b * b + l * l) / (2 * l), out = Math.sqrt(Math.max(0, a * a - along * along));
  let p = add(pole, u, -dot(pole, u));
  if (len(p) < 1e-4) p = [0, 0, 1];
  p = unit(p);
  return { mid: add(add(from, u, along), p, out), end: add(from, d) };
}

export interface Joints {
  pelvis: V3; chest: V3; neck: V3; head: V3; headUp: V3; side: V3; up: V3;
  sl: V3; sr: V3; el: V3; er: V3; hl: V3; hr: V3;
  pl: V3; pr: V3; kl: V3; kr: V3; fl: V3; fr: V3;
}

export function solve(p: Pose): Joints {
  const pelvis: V3 = [p.px, p.py, p.pz];
  const up: V3 = [Math.sin(p.lean) * Math.cos(p.bend), Math.cos(p.lean) * Math.cos(p.bend), Math.sin(p.bend)];
  // across the shoulders: level turned by yaw, then tipped with the lean
  const flat: V3 = [Math.cos(p.yaw), 0, Math.sin(p.yaw)];
  const side = unit(add(flat, up, -dot(flat, up)));
  const hipSide = unit([Math.cos(p.yaw), -Math.sin(p.lean) * 0.35, Math.sin(p.yaw)]);
  const chest = add(pelvis, up, BONE.spine);
  const headUp: V3 = [Math.sin(p.headLean) * Math.cos(p.headBend), Math.cos(p.headLean) * Math.cos(p.headBend), Math.sin(p.headBend)];
  const neck = add(chest, unit(add(up, headUp)), BONE.neck);
  const head = add(chest, unit(add(add([0, 0, 0], headUp, 1.4), up)), BONE.head);
  const sl = add(chest, side, -BONE.shoulder), sr = add(chest, side, BONE.shoulder);
  const pl = add(pelvis, hipSide, -BONE.hip), pr = add(pelvis, hipSide, BONE.hip);
  const e = p.elbow, k = p.knee;
  const A = reach(sl, p.hl, BONE.upper, BONE.fore, [-(1 - e), -0.55, -0.25 + e]);
  const B = reach(sr, p.hr, BONE.upper, BONE.fore, [1 - e, -0.55, -0.25 + e]);
  const C = reach(pl, p.fl, BONE.thigh, BONE.shank, [-(1 - k), 0.1, k]);
  const D = reach(pr, p.fr, BONE.thigh, BONE.shank, [1 - k, 0.1, k]);
  return { pelvis, chest, neck, head, headUp, side, up, sl, sr, el: A.mid, er: B.mid, hl: A.end, hr: B.end, pl, pr, kl: C.mid, kr: D.mid, fl: C.end, fr: D.end };
}

/** What can be hit: rounded sticks between joints, with the name that is called out. */
export interface Part { name: string; a: V3; b: V3; r: number }
export function parts(j: Joints): Part[] {
  const foot = (f: V3, s: number): V3 => [f[0] + s * 0.03, f[1] - 0.021, f[2] + 0.07];
  return [
    { name: 'Head', a: add(j.head, j.headUp, -0.022), b: add(j.head, j.headUp, 0.018), r: 0.047 },
    { name: 'Neck', a: j.neck, b: j.chest, r: 0.03 },
    { name: 'Chest', a: add(j.sl, j.up, -0.035), b: add(j.sr, j.up, -0.035), r: 0.05 },
    { name: 'Belly', a: add(j.pelvis, j.up, 0.19), b: add(j.pelvis, j.up, 0.05), r: 0.082 },
    { name: 'Backside', a: j.pl, b: j.pr, r: 0.062 },
    { name: 'Left shoulder', a: j.sl, b: add(j.sl, sub(j.el, j.sl), 0.35), r: 0.034 },
    { name: 'Right shoulder', a: j.sr, b: add(j.sr, sub(j.er, j.sr), 0.35), r: 0.034 },
    { name: 'Left elbow', a: add(j.sl, sub(j.el, j.sl), 0.35), b: add(j.el, sub(j.hl, j.el), 0.45), r: 0.026 },
    { name: 'Right elbow', a: add(j.sr, sub(j.er, j.sr), 0.35), b: add(j.er, sub(j.hr, j.er), 0.45), r: 0.026 },
    { name: 'Left hand', a: add(j.el, sub(j.hl, j.el), 0.45), b: j.hl, r: 0.024 },
    { name: 'Right hand', a: add(j.er, sub(j.hr, j.er), 0.45), b: j.hr, r: 0.024 },
    { name: 'Left thigh', a: j.pl, b: j.kl, r: 0.044 },
    { name: 'Right thigh', a: j.pr, b: j.kr, r: 0.044 },
    { name: 'Left leg', a: j.kl, b: j.fl, r: 0.031 },
    { name: 'Right leg', a: j.kr, b: j.fr, r: 0.031 },
    { name: 'Left foot', a: j.fl, b: foot(j.fl, -1), r: 0.022 },
    { name: 'Right foot', a: j.fr, b: foot(j.fr, 1), r: 0.022 },
  ];
}

// ---------------------------------------------------------------- poses

const STAND: Pose = { px: 0, py: 0.525, pz: 0, lean: 0, bend: 0.03, yaw: 0, headLean: 0, headBend: 0, hl: [-0.185, 0.43, 0.05], hr: [0.185, 0.43, 0.05], fl: [-0.085, 0.039, 0], fr: [0.085, 0.039, 0], elbow: 0.25, knee: 0.9 };
/** fists in front of the chest, elbows in */
function guard(p: Pose, spread = 0.055, _drop = 0, out = 0.13): Pose {
  // fists at the chin, forearms upright, like a boxer
  const j = solve(p), c = add(j.chest, j.up, 0.035);
  return { ...p, elbow: 0.93, hl: add(add(c, j.side, -spread), [0, 0, out]), hr: add(add(c, j.side, spread), [0, 0, out]) };
}
/** arms folded against the chest, elbows down: as narrow as an upright body gets with the arms down */
function tight(p: Pose): Pose {
  const j = solve(p), c = add(j.chest, j.up, -0.045);
  return { ...p, elbow: 1, hl: add(add(c, j.side, 0.03), [0, 0, 0.12]), hr: add(add(c, j.side, -0.03), [0, 0, 0.135]) };
}
const from = (o: Partial<Pose>): Pose => ({ ...STAND, ...o });

export const POSES = {
  stand: STAND,
  ready: from({ py: 0.507, bend: 0.07, hl: [-0.232, 0.5, 0.09], hr: [0.232, 0.5, 0.09], fl: [-0.125, 0.039, 0], fr: [0.125, 0.039, 0.02], elbow: 0.12, knee: 0.8 }),
  duck: guard(from({ py: 0.3, pz: -0.1, bend: 0.72, headBend: 0.35, fl: [-0.12, 0.039, 0], fr: [0.12, 0.039, 0], knee: 0.62 }), 0.05, 0.06, 0.1),
  squat: guard(from({ py: 0.215, pz: -0.09, bend: 0.86, headBend: 0.55, fl: [-0.115, 0.039, 0], fr: [0.115, 0.039, 0], knee: 0.66 }), 0.045, 0.05, 0.08),
  tuck: guard(from({ py: 0.17, pz: -0.08, bend: 1.08, headBend: 0.95, fl: [-0.09, 0.039, 0], fr: [0.09, 0.039, 0], knee: 0.8 }), 0.05, 0.02, 0.05),
  leanLeft: tight(from({ px: -0.13, py: 0.475, lean: -0.5, headLean: -0.42, bend: 0.1, fl: [-0.17, 0.039, 0], fr: [0.03, 0.039, 0], knee: 0.85 })),
  stepLeft: tight(from({ px: -0.285, py: 0.515, lean: -0.02, bend: 0.05, fl: [-0.345, 0.039, 0], fr: [-0.225, 0.039, 0], knee: 1 })),
  lungeLeft: guard(from({ px: -0.24, py: 0.34, pz: -0.04, lean: -0.28, headLean: -0.25, bend: 0.45, headBend: 0.2, fl: [-0.34, 0.039, 0], fr: [0.08, 0.039, 0], knee: 0.35 }), 0.05, 0.06, 0.1),
  lowLeft: tight(from({ px: -0.29, py: 0.225, pz: -0.08, lean: -0.04, bend: 0.84, headBend: 0.5, fl: [-0.355, 0.039, 0], fr: [-0.225, 0.039, 0.02], knee: 0.92 })),
  thin: from({ py: 0.53, bend: 0, hl: [-0.03, 1.17, 0], hr: [0.03, 1.17, 0], fl: [-0.045, 0.039, 0], fr: [0.045, 0.039, 0], elbow: 0.55, knee: 1 }),
  side: from({ py: 0.53, bend: 0.02, yaw: 1.2, hl: [-0.05, 0.43, -0.06], hr: [0.05, 0.43, 0.08], fl: [-0.02, 0.039, -0.04], fr: [0.03, 0.039, 0.05], elbow: 0.9, knee: 1 }),
  star: from({ py: 0.5, hl: [-0.4, 0.98, 0], hr: [0.4, 0.98, 0], fl: [-0.23, 0.039, 0], fr: [0.23, 0.039, 0], elbow: 0.1, knee: 0.35 }),
  wide: from({ py: 0.52, hl: [-0.46, 0.82, 0], hr: [0.46, 0.82, 0], fl: [-0.12, 0.039, 0], fr: [0.12, 0.039, 0], elbow: 0.1 }),
  /** sat down hard, legs out, arms anywhere: after a hit */
  floored: from({ py: 0.09, pz: -0.2, lean: 0.12, bend: -0.28, headLean: 0.3, headBend: 0.25, hl: [-0.33, 0.1, -0.2], hr: [0.38, 0.22, -0.05], fl: [-0.21, 0.05, 0.24], fr: [0.27, 0.05, 0.2], elbow: 0.1, knee: 0.5 }),
  knocked: from({ py: 0.47, pz: -0.16, lean: 0.35, bend: -0.45, headLean: 0.5, headBend: -0.3, hl: [-0.36, 0.86, 0.12], hr: [0.44, 0.92, 0.1], fl: [-0.12, 0.039, 0.06], fr: [0.2, 0.12, 0.12], elbow: 0.1, knee: 0.7 }),
  cheer: from({ py: 0.53, bend: -0.08, headBend: -0.12, hl: [-0.24, 1.14, 0], hr: [0.24, 1.14, 0], fl: [-0.12, 0.039, 0], fr: [0.12, 0.039, 0], elbow: 0.15 }),
  /** in the air over something on the floor */
  jump: from({ py: 0.71, bend: 0.12, hl: [-0.3, 0.86, 0.1], hr: [0.3, 0.86, 0.1], fl: [-0.09, 0.235, -0.06], fr: [0.09, 0.235, -0.06], elbow: 0.2, knee: 0.95 }),
  crouchToJump: guard(from({ py: 0.4, pz: -0.05, bend: 0.42, headBend: 0.05, fl: [-0.1, 0.039, 0], fr: [0.1, 0.039, 0], knee: 0.85 })),
  /** flat on the floor, head towards the camera */
  flat: from({ py: 0.075, pz: -0.28, bend: 1.46, headBend: 1.1, hl: [-0.17, 0.045, 0.28], hr: [0.17, 0.045, 0.28], fl: [-0.09, 0.05, -0.74], fr: [0.09, 0.05, -0.74], elbow: 0.05, knee: 0.05 }),
  handUp: from({ hl: [-0.19, 1.12, 0.06], elbow: 0.2 }),
} satisfies Record<string, Pose>;
export type PoseName = keyof typeof POSES;

const m3 = (v: V3): V3 => [-v[0], v[1], v[2]];
/** the same pose to the other side */
export const mirror = (p: Pose): Pose => ({ ...p, px: -p.px, lean: -p.lean, yaw: -p.yaw, headLean: -p.headLean, hl: m3(p.hr), hr: m3(p.hl), fl: m3(p.fr), fr: m3(p.fl) });

// ---------------------------------------------------------------- moving from pose to pose

const KEYS = ['px', 'py', 'pz', 'lean', 'bend', 'yaw', 'headLean', 'headBend', 'elbow', 'knee'] as const;
const LIMBS = ['hl', 'hr', 'fl', 'fr'] as const;
export const pack = (p: Pose): number[] => [...KEYS.map((k) => p[k]), ...LIMBS.flatMap((k) => p[k])];
export function unpack(n: ArrayLike<number>): Pose {
  const p = {} as Pose;
  KEYS.forEach((k, i) => (p[k] = n[i]));
  LIMBS.forEach((k, i) => (p[k] = [n[10 + i * 3], n[11 + i * 3], n[12 + i * 3]]));
  return p;
}
/** Every number follows its target on a spring: quick, with a little overshoot, never a jump. */
export class Mover {
  now = pack(POSES.stand); speed = this.now.map(() => 0); goal = pack(POSES.stand);
  stiffness = 13; damping = 0.72;
  to(p: Pose, stiffness = 13, damping = 0.72) { this.goal = pack(p); this.stiffness = stiffness; this.damping = damping; }
  set(p: Pose) { this.now = pack(p); this.goal = pack(p); this.speed.fill(0); }
  step(dt: number) {
    for (let left = Math.min(dt, 0.1); left > 0; left -= 1 / 240) {
      const h = Math.min(left, 1 / 240), w = this.stiffness;
      for (let i = 0; i < this.now.length; i++) {
        // feet are quicker than the trunk, so steps read as steps
        const k = i >= 16 ? w * 1.35 : w;
        this.speed[i] += (k * k * (this.goal[i] - this.now[i]) - 2 * this.damping * k * this.speed[i]) * h;
        this.now[i] += this.speed[i] * h;
      }
    }
  }
  pose() { return unpack(this.now); }
}
