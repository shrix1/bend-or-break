/** A crash-test dummy: stands in for a player in this plan, and is the opponent for one player in the game. */
import * as THREE from 'three/webgpu';
import { BONE, parts as partsOf, solve, type Joints, type Part, type Pose, type V3 } from './body.ts';
import { draw, type N, rgb, T } from './gfx.ts';
import { danger, type Lane, onPlane } from './steel.ts';

type Ring = [y: number, rx: number, rz: number, z?: number, square?: number];
/** a closed smooth body through elliptical rings */
function loft(rings: Ring[], seg = 40): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [];
  // finer rings by smooth interpolation, so that shading has no edges
  const fine: Required<{ r: number[] }>['r'][] = [], K = 5;
  const at = (i: number) => rings[Math.max(0, Math.min(rings.length - 1, i))].concat([0, 2]).slice(0, 5) as number[];
  const full = rings.map((r) => [r[0], r[1], r[2], r[3] ?? 0, r[4] ?? 2]);
  const g = (i: number) => full[Math.max(0, Math.min(full.length - 1, i))]; void at;
  for (let i = 0; i < full.length - 1; i++) for (let k = 0; k < K; k++) { const t = k / K; fine.push(g(i).map((_, c) => { const [a, b, d, e] = [g(i - 1)[c], g(i)[c], g(i + 1)[c], g(i + 2)[c]]; return 0.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t * t * t); })); }
  fine.push(full[full.length - 1]);
  for (const [y, rx, rz, z, sq] of fine) for (let s = 0; s < seg; s++) { const a = (s / seg) * Math.PI * 2, c = Math.cos(a), n = Math.sin(a), p = 2 / sq; pos.push(Math.sign(c) * Math.abs(c) ** p * Math.max(rx, 1e-4), y, Math.sign(n) * Math.abs(n) ** p * Math.max(rz, 1e-4) + z); }
  for (let r = 0; r < fine.length - 1; r++) for (let s = 0; s < seg; s++) { const a = r * seg + s, b = r * seg + ((s + 1) % seg); idx.push(a, a + seg, b, b, a + seg, b + seg); }
  const lo = pos.length / 3; pos.push(0, fine[0][0], fine[0][3]); const hi = lo + 1; pos.push(0, fine[fine.length - 1][0], fine[fine.length - 1][3]);
  for (let s = 0; s < seg; s++) { idx.push(lo, s, (s + 1) % seg); const k = (fine.length - 1) * seg; idx.push(hi, k + ((s + 1) % seg), k + s); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  return geo;
}
const quadrant = () => draw(256, 256, (g) => { g.fillStyle = '#ffc400'; g.beginPath(); g.arc(128, 128, 126, 0, 7); g.fill(); g.fillStyle = '#111'; for (const a of [0, Math.PI]) { g.beginPath(); g.moveTo(128, 128); g.arc(128, 128, 118, a, a + Math.PI / 2); g.fill(); } g.lineWidth = 8; g.strokeStyle = '#111'; g.beginPath(); g.arc(128, 128, 121, 0, 7); g.stroke(); });
const digit = (t: string) => draw(256, 256, (g) => { g.fillStyle = '#fff'; g.font = '900 230px BOB'; g.fontStretch = 'normal'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 128, 142); });

export class Dummy {
  readonly root = new THREE.Group();
  private readonly bits: { mesh: THREE.Object3D; from: (j: Joints) => V3; to: (j: Joints) => V3; front?: (j: Joints) => V3 }[] = [];
  joints: Joints;
  /** 0..1 white-hot flash of the part that was hit */
  readonly struck: N = T.uniform(0); private readonly suit: N;
  tint(hex: number) { this.suit.value.set(hex); }

  constructor(readonly tall: number, colour: number, number: string, readonly lane: Lane) {
    this.suit = T.uniform(new THREE.Color(colour)); const skin = this.vinyl(rgb(0xd9cbb4)), suit = this.vinyl(this.suit, 0.36), rubber = this.vinyl(rgb(0x17181a), 0.62), glove = this.vinyl(rgb(0x34383d), 0.5), h = tall;
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, from: (j: Joints) => V3, to: (j: Joints) => V3, front?: (j: Joints) => V3) => { const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = mesh.receiveShadow = true; const g = new THREE.Group(); g.add(mesh); this.root.add(g); this.bits.push({ mesh: g, from, to, front }); return g; };
    const s = (r: Ring[]): Ring[] => r.map(([y, x, z, o = 0, q = 2]) => [y * h, x * h, z * h, o * h, q]);
    const up = (j: Joints, k: number): V3 => [j.pelvis[0] + j.up[0] * k, j.pelvis[1] + j.up[1] * k, j.pelvis[2] + j.up[2] * k];
    const facing = (j: Joints): V3 => cross(j.side, j.up);
    // trunk: hips, a black rubber waist, chest
    add(loft(s([[-0.052, 0.012, 0.012, 0, 2.2], [-0.048, 0.06, 0.05, 0, 2.4], [-0.02, 0.09, 0.066, -0.004, 2.6], [0.02, 0.094, 0.066, -0.004, 2.6], [0.055, 0.084, 0.058, 0, 2.5], [0.062, 0.05, 0.04]])), suit, (j) => j.pelvis, (j) => up(j, 0.1), facing);
    add(loft(s([[0.05, 0.072, 0.05], [0.066, 0.078, 0.055], [0.078, 0.07, 0.048], [0.09, 0.077, 0.054], [0.102, 0.07, 0.048], [0.114, 0.078, 0.055], [0.125, 0.07, 0.05]])), rubber, (j) => j.pelvis, (j) => up(j, 0.1), facing);
    const chest = add(loft(s([[0.112, 0.06, 0.046], [0.12, 0.082, 0.06, 0.004, 2.4], [0.16, 0.096, 0.071, 0.008, 2.6], [0.215, 0.108, 0.076, 0.008, 2.7], [0.262, 0.11, 0.068, 0.002, 2.7], [0.292, 0.092, 0.052, -0.004, 2.5], [0.306, 0.05, 0.038, -0.006], [0.309, 0.02, 0.02, -0.006]])), suit, (j) => j.pelvis, (j) => up(j, 0.1), facing);
    add(loft(s([[0, 0.034, 0.034], [0.02, 0.031, 0.031], [0.04, 0.031, 0.031], [0.075, 0.03, 0.03]])), rubber, (j) => j.chest, (j) => j.head, facing);
    // head: skull, jaw, a hint of a nose
    const head = add(loft(s([[-0.07, 0.014, 0.016, 0.012], [-0.064, 0.027, 0.032, 0.012], [-0.045, 0.038, 0.046, 0.008], [-0.015, 0.045, 0.054, 0.003], [0.02, 0.048, 0.057, -0.002], [0.045, 0.043, 0.05, -0.004], [0.062, 0.027, 0.032, -0.005], [0.068, 0.008, 0.01, -0.005]])), skin, (j) => j.head, (j) => [j.head[0] + j.headUp[0], j.head[1] + j.headUp[1], j.head[2] + j.headUp[2]], facing);
    const nose = new THREE.Mesh(loft(s([[-0.018, 0.003, 0.003, 0.054], [-0.015, 0.009, 0.012, 0.053], [0.004, 0.006, 0.008, 0.053], [0.018, 0.002, 0.003, 0.052]]), 20), skin); nose.castShadow = true; head.add(nose);
    const seam = new THREE.Mesh(new THREE.TorusGeometry(0.0495 * h, 0.0016 * h, 8, 60), rubber); seam.rotation.x = Math.PI / 2; seam.position.set(0, 0.022 * h, -0.002 * h); seam.scale.set(0.985, 1.17, 1); head.add(seam);
    // limbs
    const limb = (a: (j: Joints) => V3, b: (j: Joints) => V3, r: Ring[], m: THREE.Material) => add(loft(s(r), 28), m, a, b);
    const ball = (a: (j: Joints) => V3, r: number, m: THREE.Material = rubber) => add(new THREE.SphereGeometry(r * h, 28, 20), m, a, (j) => up(j, 9));
    const U = BONE.upper, F = BONE.fore, Q = BONE.thigh, K = BONE.shank;
    for (const [S, E, H, P, N1, A, sgn] of [[(j: Joints) => j.sl, (j: Joints) => j.el, (j: Joints) => j.hl, (j: Joints) => j.pl, (j: Joints) => j.kl, (j: Joints) => j.fl, -1], [(j: Joints) => j.sr, (j: Joints) => j.er, (j: Joints) => j.hr, (j: Joints) => j.pr, (j: Joints) => j.kr, (j: Joints) => j.fr, 1]] as [(j: Joints) => V3, (j: Joints) => V3, (j: Joints) => V3, (j: Joints) => V3, (j: Joints) => V3, (j: Joints) => V3, number][]) {
      ball(S, 0.036, suit); ball(E, 0.0255); ball(P, 0.047); ball(N1, 0.036); ball(A, 0.026);
      limb(S, E, [[0, 0.02, 0.02], [0.012, 0.031, 0.032], [U * 0.4, 0.032, 0.034], [U * 0.75, 0.027, 0.028], [U - 0.012, 0.025, 0.025], [U - 0.004, 0.012, 0.012]], suit);
      limb(E, H, [[0.006, 0.012, 0.012], [0.014, 0.024, 0.025], [F * 0.25, 0.027, 0.028], [F * 0.55, 0.022, 0.022], [F * 0.76, 0.017, 0.016], [F * 0.8, 0.011, 0.011]], glove);
      const hand = limb(E, H, [[F * 0.78, 0.012, 0.01], [F * 0.84, 0.021, 0.013], [F * 0.98, 0.026, 0.0145], [F * 1.12, 0.024, 0.0135], [F * 1.26, 0.017, 0.011], [F * 1.31, 0.006, 0.005]], glove);
      const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.0078 * h, 0.026 * h, 6, 12), glove); thumb.position.set(-sgn * 0.025 * h, F * 0.94 * h, 0.008 * h); thumb.rotation.z = sgn * 0.5; thumb.castShadow = true; hand.add(thumb);
      limb(P, N1, [[0.012, 0.03, 0.032], [0.03, 0.05, 0.053], [Q * 0.35, 0.05, 0.054], [Q * 0.7, 0.04, 0.043], [Q - 0.022, 0.034, 0.037], [Q - 0.01, 0.018, 0.02]], suit);
      limb(N1, A, [[0.012, 0.016, 0.018], [0.024, 0.032, 0.035, 0.002], [K * 0.3, 0.036, 0.042, -0.006], [K * 0.6, 0.028, 0.032, -0.004], [K * 0.9, 0.021, 0.024], [K - 0.008, 0.012, 0.014]], skin);
      const foot = new THREE.Group(), shoe = new THREE.Mesh(loft(s([[-0.05, 0.02, 0.012, 0, 2.6], [-0.044, 0.03, 0.019, 0, 2.8], [0.02, 0.034, 0.024, 0.002, 2.8], [0.07, 0.036, 0.018, -0.004, 2.8], [0.1, 0.028, 0.012, -0.008, 2.6], [0.112, 0.012, 0.006, -0.01]]), 28), rubber);
      shoe.rotation.x = Math.PI / 2; shoe.scale.z = 1; shoe.position.y = -0.016 * h; shoe.castShadow = true; foot.add(shoe); foot.rotation.y = sgn * 0.2;
      const holder = new THREE.Group(); holder.add(foot); this.root.add(holder);
      this.bits.push({ mesh: holder, from: A, to: (j) => { const f = A(j); return [f[0], f[1] + 1, f[2]]; } });
      this.stick(quad, 0.021, (j) => out(S(j), j, 0.0365), 0); this.stick(quad, 0.022, (j) => out(N1(j), j, 0.037), 0);
    }
    const num = new THREE.Mesh(new THREE.PlaneGeometry(0.092 * h, 0.092 * h), this.decal(digit(number))); num.position.set(0, 0.214 * h, 0.0868 * h); num.rotation.x = -0.03; chest.add(num);
    const mark = new THREE.Mesh(new THREE.CircleGeometry(0.0135 * h, 28), this.decal(quad())); mark.position.set(0, 0.041 * h, 0.0502 * h); mark.rotation.x = -0.32; head.add(mark);
    this.joints = this.pose({ px: 0, py: 0.525, pz: 0, lean: 0, bend: 0.03, yaw: 0, headLean: 0, headBend: 0, hl: [-0.185, 0.43, 0.05], hr: [0.185, 0.43, 0.05], fl: [-0.085, 0.039, 0], fr: [0.085, 0.039, 0], elbow: 0.25, knee: 0.9 });
  }
  /** a round sticker that always sits on the camera side of a joint */
  private stick(tex: () => THREE.Texture, r: number, at: (j: Joints) => V3, _tilt: number) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(r * this.tall, 28), this.decal(tex())); const g = new THREE.Group(); g.add(m); this.root.add(g);
    this.bits.push({ mesh: g, from: at, to: (j) => { const a = at(j); return [a[0], a[1] + 1, a[2]]; } });
  }
  private decal(map: THREE.Texture) { const m = new THREE.MeshStandardNodeMaterial({ map, transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); return m; }
  /** painted rubber skin that shows hazard stripes wherever steel is about to hit */
  private vinyl(tone: N, rough = 0.5) {
    const m = new THREE.MeshPhysicalNodeMaterial({ roughness: rough, metalness: 0, clearcoat: 0.25, clearcoatRoughness: 0.45 });
    const n = T.mx_fractal_noise_float(T.positionLocal.mul(14), 2), p = onPlane(), d = this.lane.distance(p);
    const w = danger(d, this.lane.warn);
    m.colorNode = T.mix(tone.mul(T.float(1).add(n.mul(0.09))), T.vec3(1), w.white).mul(w.edge.oneMinus());
    m.emissiveNode = T.vec3(1.5).mul(w.white).mul(w.light).mul(w.edge.oneMinus()).add(T.vec3(1, 0.95, 0.85).mul(T.smoothstep(0.03, -0.01, d)).mul(this.struck).mul(3));
    return m;
  }
  pose(p: Pose): Joints {
    const j = (this.joints = solve(p)), h = this.tall, Y = new THREE.Vector3(), Z = new THREE.Vector3(), X = new THREE.Vector3(), M = new THREE.Matrix4();
    for (const b of this.bits) {
      const a = b.from(j), c = b.to(j);
      Y.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]).normalize();
      if (b.front) Z.set(...b.front(j)); else Z.set(0, 0, 1);
      if (Math.abs(Z.dot(Y)) > 0.98) Z.set(0, -1, 0.2);
      X.crossVectors(Y, Z).normalize(); Z.crossVectors(X, Y);
      M.makeBasis(X, Y, Z); b.mesh.quaternion.setFromRotationMatrix(M); b.mesh.position.set(a[0] * h, a[1] * h, a[2] * h);
    }
    return j;
  }
  /** the body as the camera sees it, flattened into the players' plane; units: body heights, relative to the lane */
  outline(eye: THREE.Vector3): Part[] {
    const h = this.tall, ex = (eye.x - this.root.position.x) / h, ey = eye.y / h, ez = eye.z / h;
    const f = (v: V3): [V3, number] => { const k = ez / (ez - v[2]); return [[ex + (v[0] - ex) * k, ey + (v[1] - ey) * k, 0], k]; };
    return partsOf(this.joints).map((p) => { const [a, k] = f(p.a), [b] = f(p.b); return { name: p.name, a, b, r: p.r * k }; });
  }
}
let q: THREE.Texture | null = null;
const quad = () => (q ??= quadrant());
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const out = (p: V3, _j: Joints, r: number): V3 => [p[0], p[1], p[2] + r];
