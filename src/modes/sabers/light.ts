/** Everything that glows in this mode: blades with hilt and trail, the line in the air that fills up, the scar on the wall, sparks. */
import * as THREE from 'three/webgpu';
import { type N, rgb, T } from '../../gfx.ts';
import { darkSteel, onPlane, YELLOW } from '../../steel.ts';
import { HILT, LONG, type P6 } from './swing.ts';

/** light that is added to the picture, never dimmed by the hall's haze */
function glow(side: THREE.Side = THREE.FrontSide) { const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side }); m.fog = false; return m; }
const add = (g: THREE.BufferGeometry, m: THREE.Material, to: THREE.Object3D) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; to.add(o); return o; };
const AHEAD = new THREE.Vector3(0, 0, 1), dir = new THREE.Vector3();
/** a round rod with round ends from z = 0 to z = 1; the ends keep their shape if the rod is `long` metres in the end */
function rod(r: number, long: number) { const g = new THREE.CapsuleGeometry(r, long - 2 * r, 10, 24); g.rotateX(Math.PI / 2); g.translate(0, 0, long / 2); return g; }

const STEPS = 20, SPAN = 0.15;
export class Blade {
  readonly root = new THREE.Group(); private readonly beam = new THREE.Group(); private readonly heat: N = T.uniform(0); private readonly wake: N = T.uniform(0);
  private readonly trail: THREE.Mesh; private readonly spots: THREE.BufferAttribute;
  /** 0..1: how far the blade is out, and where that is going */
  on = 0; goal = 0; readonly wrist = new THREE.Vector3(); readonly ahead = new THREE.Vector3(0, 0, 1);
  constructor(readonly colour: number, scene: THREE.Object3D) {
    // how squarely a spot of the rod faces the eye, seen along the rod: the same from the side and when the blade points at the camera
    const eye = T.modelWorldMatrixInverse.mul(T.vec4(T.cameraPosition, 1)).xy.sub(T.positionLocal.xy), face = T.normalLocal.xy.dot(eye.normalize()).abs(), end = T.normalLocal.z.abs();
    const c = rgb(colour), steel = darkSteel(0x35383b, 0.34, 0.85), black = darkSteel(0x141516, 0.6, 0.2), paint = new THREE.MeshPhysicalNodeMaterial({ roughness: 0.4, clearcoat: 0.4 }); paint.colorNode = rgb(YELLOW);
    const turned = (p: [number, number][], m: THREE.Material) => { const g = new THREE.LatheGeometry(p.map(([r, z]) => new THREE.Vector2(r, z)), 40); g.rotateX(Math.PI / 2); const o = add(g, m, this.root); o.castShadow = true; return o; };
    // hilt: a clamp on the flange, a ribbed grip, the nozzle
    turned([[0, 0.32], [0.15, 0.32], [0.15, 0.37], [0.09, 0.41], [0.062, 0.43], [0.062, 0.44]], steel); turned([[0.062, 0.43], ...Array.from({ length: 13 }, (_, i): [number, number] => [i % 2 ? 0.066 : 0.056, 0.435 + i * 0.009]), [0.062, 0.55]], black);
    turned([[0.064, 0.548], [0.079, 0.552], [0.079, 0.578], [0.064, 0.582]], paint); turned([[0.066, 0.58], [0.088, 0.6], [0.088, HILT + 0.012], [0.07, HILT + 0.022], [0.052, HILT + 0.012], [0.045, HILT - 0.03], [0, HILT - 0.03]], steel);
    const lens = new THREE.MeshBasicNodeMaterial(); lens.colorNode = T.mix(rgb(0x0a0b0c), c.mul(5).add(0.6), this.heat); const ring = add(new THREE.TorusGeometry(0.0885, 0.008, 10, 48), lens, this.root); ring.position.z = 0.618;
    // the light: a white core, a skin in its colour, a wide soft glow
    const core = new THREE.MeshBasicNodeMaterial(); core.fog = false; core.colorNode = T.mix(c.mul(4.5), T.vec3(5.5), T.smoothstep(0.35, 0.8, face.max(end))).mul(this.heat); add(rod(0.03, LONG), core, this.beam);
    const skin = glow(); skin.colorNode = c.mul(T.pow(face, 3).mul(1.7).add(T.pow(face, 9).mul(2.4))).mul(this.heat); add(rod(0.092, LONG + 0.1), skin, this.beam).position.z = -0.05;
    const air = glow(); air.colorNode = c.mul(T.pow(face, 3.4).mul(0.3)).mul(this.heat); add(rod(0.3, LONG + 0.4), air, this.beam).position.z = -0.2;
    this.beam.position.z = HILT; this.root.add(this.beam); scene.add(this.root);
    // trail: a sheet between the last places of the blade
    const n = STEPS + 1, g = new THREE.BufferGeometry(), age: number[] = [], out: number[] = [], idx: number[] = []; this.spots = new THREE.BufferAttribute(new Float32Array(n * 6), 3); this.spots.setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', this.spots);
    for (let i = 0; i < n; i++) { age.push(i / STEPS, i / STEPS); out.push(0, 1); if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1); } g.setAttribute('age', new THREE.Float32BufferAttribute(age, 1)); g.setAttribute('edge', new THREE.Float32BufferAttribute(out, 1)); g.setIndex(idx);
    const veil = glow(THREE.DoubleSide), a = T.attribute('age', 'float'), o = T.attribute('edge', 'float'), young = a.oneMinus(); veil.colorNode = c.mul(T.pow(young, 2.2).mul(T.pow(o, 3).mul(0.75).add(0.1))).add(T.vec3(1).mul(T.pow(young, 12).mul(o.mul(0.22).add(0.04)))).add(c.mul(T.smoothstep(0.93, 1, o).mul(young).mul(1.6))).mul(this.wake); this.trail = add(g, veil, scene); this.trail.renderOrder = 3;
  }
  /** `pose(t)` in world space for any moment; the trail asks for the moments that have just passed */
  place(t: number, pose: (t: number, out: P6) => P6, flicker: number) {
    const p = pose(t, now), s = this.on; this.wrist.set(p[0], p[1], p[2]); this.ahead.set(p[3], p[4], p[5]); this.root.position.copy(this.wrist); this.root.quaternion.setFromUnitVectors(AHEAD, this.ahead);
    this.beam.visible = s > 0.004; this.beam.scale.set(0.6 + 0.4 * s, 0.6 + 0.4 * s, Math.max(0.01, s)); this.heat.value = Math.min(1, s * 3) * flicker;
    // as bright as the blade is quick
    const old = pose(t - 0.04, was), fast = Math.hypot(p[0] + p[3] * 2.4 - old[0] - old[3] * 2.4, p[1] + p[4] * 2.4 - old[1] - old[4] * 2.4, p[2] + p[5] * 2.4 - old[2] - old[5] * 2.4) / 0.04; this.wake.value = s * Math.min(1, Math.max(0, fast - 2) / 14);
    this.trail.visible = this.wake.value > 0.01; if (!this.trail.visible) return;
    for (let i = 0; i <= STEPS; i++) { const q = i ? pose(t - (i / STEPS) * SPAN, was) : p, r = HILT + 0.35, e = HILT + LONG * s; this.spots.setXYZ(i * 2, q[0] + q[3] * r, q[1] + q[4] * r, q[2] + q[5] * r); this.spots.setXYZ(i * 2 + 1, q[0] + q[3] * e, q[1] + q[4] * e, q[2] + q[5] * e); } this.spots.needsUpdate = true;
  }
  point(k: number, out = new THREE.Vector3()) { return out.copy(this.ahead).multiplyScalar(HILT + LONG * k).add(this.wrist); }
  show(on: boolean) { this.root.visible = on; if (!on) this.trail.visible = false; }
}
const now: P6 = [0, 0, 0, 0, 0, 1], was: P6 = [0, 0, 0, 0, 0, 1];
/** the pole that pushes the second hilt away from the hand */
export class Pole { readonly root = new THREE.Group(); private readonly tube: THREE.Mesh; constructor(scene: THREE.Object3D) { const m = darkSteel(0x3a3d40, 0.32, 0.85); this.tube = add(new THREE.CylinderGeometry(0.04, 0.05, 1, 24).rotateX(Math.PI / 2).translate(0, 0, 0.5), m, this.root); add(new THREE.SphereGeometry(0.075, 24, 16), m, this.root); scene.add(this.root); } set(a: THREE.Vector3, b: THREE.Vector3) { const l = dir.copy(b).sub(a).length(); this.root.position.copy(a); if (l > 1e-3) this.root.quaternion.setFromUnitVectors(AHEAD, dir.divideScalar(l)); this.tube.scale.z = Math.max(0.01, l); } }

/** lines of a slash as a shader sees them: up to two, in metres */
class Lines {
  readonly a1: N = T.uniform(new THREE.Vector2(0, -9)); readonly b1: N = T.uniform(new THREE.Vector2(0, -9)); readonly a2: N = T.uniform(new THREE.Vector2(0, -9)); readonly b2: N = T.uniform(new THREE.Vector2(0, -9));
  readonly half: N = T.uniform(0.06); readonly disc: N = T.uniform(0); readonly long: N = T.uniform(2);
  set(cuts: [number, number, number, number][], w: number, x: number, k: number, y = 0) { const [p, q] = [cuts[0], cuts[1] ?? cuts[0]]; this.a1.value.set(x + p[0] * k, y + p[1] * k); this.b1.value.set(x + p[2] * k, y + p[3] * k); this.a2.value.set(x + q[0] * k, y + q[1] * k); this.b2.value.set(x + q[2] * k, y + q[3] * k); this.half.value = (w * k) / 2; const l = this.a1.value.distanceTo(this.b1.value); this.disc.value = l < 0.01 ? 1 : 0; this.long.value = Math.max(l, this.half.value); }
  /** distance from a line and how far along it, 0 at the hand */
  near(p: N, a: N, b: N): { d: N; t: N } { const ab = b.sub(a), ap = p.sub(a), t = ap.dot(ab).div(ab.dot(ab).max(1e-4)).clamp(0, 1), d = ap.sub(ab.mul(t)).length(); return { d, t: T.mix(t, d.div(this.half).clamp(0, 1), this.disc) }; }
}
/**
 * The announcement of one slash, in the players' plane, behind their backs: a glass tube along the cut that fills with light from the hand to the tip.
 * Full = the blade is there. Small marks at its sides count the beats.
 */
export class Cue {
  readonly lines = new Lines(); readonly mesh: THREE.Mesh; readonly fill: N = T.uniform(0); readonly power: N = T.uniform(0); readonly cut: N = T.uniform(0); readonly beats: N = T.uniform(3);
  constructor(colour: number, scene: THREE.Object3D, x: number) {
    const m = glow(), c = rgb(colour), p = onPlane(), r = this.lines.half, L = this.lines, ink = (a: N, b: N): N => {
      const { d, t } = L.near(p, a, b), e = T.fwidth(d).max(0.002), inside = T.smoothstep(r.add(e), r.sub(e), d), full = T.smoothstep(this.fill.add(0.008), this.fill.sub(0.008), t), q = d.div(r);
      // a wide disc is filled evenly, a line has a hot middle
      const hot = full.mul(inside).mul(T.mix(T.exp(q.mul(q).mul(-2.4)), T.smoothstep(this.fill.sub(0.5), this.fill, t).mul(0.5).add(0.16), L.disc)), edge = T.smoothstep(e.mul(2.4), e.mul(0.8), d.sub(r).abs());
      const far = d.sub(r).max(0), air = T.exp(far.mul(-9)).mul(T.mix(0.1, 0.42, full)).mul(this.fill.mul(0.7).add(0.3)).mul(inside.oneMinus());
      const head = T.exp(T.pow(T.mix(p.sub(T.mix(a, b, this.fill)).length().div(r.mul(1.5)), t.sub(this.fill).abs().mul(9), L.disc), 2).negate()).mul(T.mix(1, inside, L.disc)).mul(this.power);
      const f = this.beats.mul(t.oneMinus()), n = f.add(0.5).fract().sub(0.5).abs().div(this.beats).mul(L.long), mark = T.smoothstep(0.02, 0.012, n).mul(T.smoothstep(r.mul(2.5), r.mul(2.35), d)).mul(T.smoothstep(r.mul(1.15), r.mul(1.3), d)).mul(T.step(0.5, f)).mul(T.step(0.03, t)).mul(L.disc.oneMinus()).mul(full.mul(0.8).add(0.35));
      const core = hot.mul(T.mix(T.exp(q.mul(q).mul(-6)), T.float(0.3), L.disc)), live = c.mul(inside.mul(0.3).add(edge.mul(0.8)).add(air).add(hot.mul(3.2)).add(head.mul(1.4))).add(T.vec3(1).mul(core.mul(1.3).add(head.mul(1.5)).add(mark))).mul(this.power);
      // what the blade leaves in the air
      const w = r.mul(this.cut.mul(0.3).add(0.12)), ghost = T.exp(T.pow(T.mix(d.div(w), d.sub(r).abs().div(r.mul(0.12)), L.disc), 2).negate()); return live.add(c.mul(3).add(this.cut.mul(0.9)).mul(ghost).mul(this.cut).mul(this.cut));
    };
    m.colorNode = ink(L.a1, L.b1).max(ink(L.a2, L.b2)); this.mesh = add(new THREE.PlaneGeometry(2.9, 3.1), m, scene); this.mesh.position.set(x, 1.5, -0.06); this.mesh.renderOrder = 4;
  }
}
/** the same cut, burnt into the back wall: white, then its colour, then gone */
export class Scar {
  readonly lines = new Lines(); readonly mesh: THREE.Mesh; readonly heat: N = T.uniform(0);
  constructor(colour: number, scene: THREE.Object3D, x: number) {
    const m = glow(), c = rgb(colour), p = T.positionWorld.xy, h = this.heat, rough = T.mx_fractal_noise_float(T.positionWorld.mul(3.2), 3).mul(0.5).add(0.8), ink = (a: N, b: N): N => { const { d } = this.lines.near(p, a, b), q = T.mix(d, d.sub(this.lines.half).abs(), this.lines.disc); return c.mul(T.exp(q.mul(-1.5)).mul(0.5).add(T.exp(q.mul(-9)).mul(1.6))).mul(h).add(T.vec3(1).mul(T.exp(q.mul(-26)).mul(1.8)).mul(h.mul(h).mul(h))); };
    m.colorNode = ink(this.lines.a1, this.lines.b1).max(ink(this.lines.a2, this.lines.b2)).mul(rough); this.mesh = add(new THREE.PlaneGeometry(9, 8.8), m, scene); this.mesh.position.set(x, 4.4, -14.4);
  }
}
/** the floor inside a lane's frame gets hot: jump */
export class Hot {
  readonly mesh: THREE.Mesh; readonly power: N = T.uniform(0); readonly fill: N = T.uniform(0);
  constructor(colour: number, scene: THREE.Object3D, x: number) { const m = glow(), c = rgb(colour), w = T.positionWorld, z = w.z, u = w.x.sub(x).abs(), box = T.smoothstep(1.0, 0.9, u).mul(T.smoothstep(-0.52, -0.4, z)).mul(T.smoothstep(0.62, 0.5, z)), bar = T.smoothstep(0.42, 0.5, z.abs().mul(5).sub(this.fill.mul(3)).fract().sub(0.5).abs().oneMinus().sub(0.25)); m.colorNode = c.mul(T.exp(z.abs().mul(-3.2)).mul(1.1).add(bar.mul(0.35))).add(T.vec3(1).mul(T.exp(z.abs().mul(-16)).mul(0.7).mul(this.fill))).mul(box).mul(this.power); this.mesh = add(new THREE.PlaneGeometry(2.1, 1.3), m, scene); this.mesh.rotation.x = -Math.PI / 2; this.mesh.position.set(x, 0.014, 0.05); this.mesh.renderOrder = 2; }
}

const MANY = 160;
/** sparks fly, fall, bounce once and go out */
export class Sparks {
  readonly mesh: THREE.InstancedMesh; private next = 0; private readonly s = Array.from({ length: MANY }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), age: 9, life: 1, r: 1 })); private readonly m = new THREE.Matrix4(); private readonly q = new THREE.Quaternion(); private readonly k = new THREE.Vector3(); private live = 0;
  constructor(scene: THREE.Object3D) { const m = glow(); m.colorNode = T.vec3(1); this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), m, MANY); this.mesh.frustumCulled = false; const c = new THREE.Color(1, 1, 1), z = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < MANY; i++) { this.mesh.setColorAt(i, c); this.mesh.setMatrixAt(i, z); } this.mesh.renderOrder = 5; scene.add(this.mesh); }
  burst(at: THREE.Vector3, n: number, speed: number, colour: THREE.Color, way?: THREE.Vector3) { for (let i = 0; i < n; i++) { const j = this.next++ % MANY, s = this.s[j]; s.p.copy(at); s.v.set(Math.random() - 0.5, Math.random() - 0.35, Math.random() - 0.4).normalize().multiplyScalar(speed * (0.35 + Math.random() * 0.9)); if (way) s.v.addScaledVector(way, speed * (0.5 + Math.random() * 0.7)); s.age = 0; s.life = 0.22 + Math.random() * 0.42; s.r = 0.6 + Math.random() * 0.8; this.mesh.setColorAt(j, colour); } this.mesh.instanceColor!.needsUpdate = true; this.live = 1; }
  step(dt: number) {
    this.mesh.visible = this.live > 0; if (!this.live) return; let any = 0; const d = new THREE.Vector3();
    this.s.forEach((s, i) => { s.age += dt; const left = 1 - s.age / s.life; if (left <= 0) { this.m.makeScale(0, 0, 0); this.mesh.setMatrixAt(i, this.m); return; } any++; s.v.y -= 9.8 * dt; s.v.multiplyScalar(1 - 1.6 * dt); s.p.addScaledVector(s.v, dt); if (s.p.y < 0.01 && s.v.y < 0) { s.p.y = 0.01; s.v.y *= -0.35; s.v.x *= 0.7; s.v.z *= 0.7; }
      const v = s.v.length(); this.q.setFromUnitVectors(AHEAD, d.copy(s.v).divideScalar(v || 1)); this.k.set(0.011 * s.r * left, 0.011 * s.r * left, 0.02 + v * 0.026 * left); this.m.compose(s.p, this.q, this.k); this.mesh.setMatrixAt(i, this.m); });
    this.mesh.instanceMatrix.needsUpdate = true; this.live = any;
  }
  clear() { for (const s of this.s) s.age = 9; this.live = 0; this.mesh.visible = false; }
}
