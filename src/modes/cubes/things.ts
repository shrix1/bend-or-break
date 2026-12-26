/** Everything one sees of the mode: the cubes and what they leave behind, the shelves they come from, the launchers in the hands of the machines, the pulse on the floor. */
import * as THREE from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { type N, rgb, T } from '../../gfx.ts';
import { darkSteel, hazardPaint, YELLOW } from '../../steel.ts';

/** cubes that can fly at once (two lanes, two waves), cubes that lie on the shelves, fragments */
export const FLYING = 176, SHELF = { wide: 7, high: 9, x: 2.55, y: 0.5, gap: 0.4, z: -13.95 }, STORED = SHELF.wide * SHELF.high * 2, SHARDS = 220;
/** where the launchers stand */
export const GATE_Z = -5.2;
const O = new THREE.Object3D(), GONE = new THREE.Matrix4().makeScale(0, 0, 0);

/** a cube of edge 1 with a raised X on every side; the attribute `mark` is 1 on the X */
function cubeShape(): THREE.BufferGeometry {
  const body = new RoundedBoxGeometry(1, 1, 1, 2, 0.075), w = 0.105, r = 0.335, s = new THREE.Shape(), k = w * Math.SQRT2;
  const pts: [number, number][] = [[0, k], [r - w * 0.7, r + w * 0.7], [r + w * 0.7, r - w * 0.7], [k, 0], [r + w * 0.7, -r + w * 0.7], [r - w * 0.7, -r - w * 0.7], [0, -k], [-r + w * 0.7, -r - w * 0.7], [-r - w * 0.7, -r + w * 0.7], [-k, 0], [-r - w * 0.7, r - w * 0.7], [-r + w * 0.7, r + w * 0.7]];
  pts.reverse().forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath();
  const x = new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.022, bevelSize: 0.022, bevelSegments: 1 }), list = [body.index ? body.toNonIndexed() : body], turn = new THREE.Matrix4();
  for (const [a, b] of [[0, 0], [0, 1], [0, 2], [0, 3], [1, 0], [-1, 0]]) { const g = x.clone(); turn.makeRotationFromEuler(new THREE.Euler((a * Math.PI) / 2, (b * Math.PI) / 2, 0, 'YXZ')); g.translate(0, 0, 0.485); g.applyMatrix4(turn); list.push(g); }
  list.forEach((g, i) => { for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal') g.deleteAttribute(n); g.setAttribute('mark', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(i ? 1 : 0), 1)); });
  return mergeGeometries(list)!;
}
/** a splinter: a box that has lost its right angles */
function shardShape(): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), p = g.attributes.position, off = [0.1, -0.3, 0.24, -0.12, 0.3, -0.05, -0.2, 0.16]; g.deleteAttribute('uv');
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = (x > 0 ? 1 : 0) + (y > 0 ? 2 : 0) + (z > 0 ? 4 : 0); p.setXYZ(i, x + off[k], y + off[(k + 3) % 8], z * 0.7 + off[(k + 5) % 8]); }
  g.computeVertexNormals(); return g;
}
/** per cube: how bright the X is, a number that makes it different from the others, white light on top, how much shade it stands in */
const extra = (g: THREE.BufferGeometry, n: number) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('extra', a); return a; };

function rubber(heat: N): THREE.Material {
  const m = new THREE.MeshStandardNodeMaterial(), P = T.positionGeometry, mark = T.attribute('mark', 'float'), e = T.attribute('extra', 'vec4'), q = P.mul(5).add(e.y.mul(19)), n = T.mx_fractal_noise_float(q, 2), fine = T.mx_noise_float(q.mul(7));
  const a = P.abs(), hi = a.x.max(a.y).max(a.z), lo = a.x.min(a.y).min(a.z), mid = a.x.add(a.y).add(a.z).sub(hi).sub(lo);
  // edges have lost their rubber; next to the X the steel is warm
  const bare = T.smoothstep(0.415, 0.47, mid.add(n.mul(0.05))), away = mid.sub(lo).div(Math.SQRT2);
  const skin = T.mix(rgb(0x1c1d1f).mul(T.float(1).add(n.mul(0.35)).add(fine.mul(0.2))), rgb(0x77736b).mul(T.float(0.85).add(fine.mul(0.4))), bare), paint = rgb(YELLOW).mul(T.float(0.94).add(n.mul(0.14)));
  m.colorNode = T.mix(skin, T.mix(paint, rgb(0x1a0d08), heat), mark).mul(e.w.oneMinus());
  m.roughnessNode = T.mix(T.mix(T.float(0.62).add(n.mul(0.2)), T.float(0.34), bare), T.float(0.45), mark); m.metalnessNode = bare.mul(0.8).mul(mark.oneMinus());
  const crust = T.smoothstep(-0.5, 0.45, T.mx_fractal_noise_float(q.mul(0.7).add(T.vec3(0, T.time.mul(0.12), 0)), 2).add(fine.mul(0.2)));
  const cold = rgb(YELLOW).mul(e.x.mul(e.x).mul(0.62)), hot = T.mix(rgb(0xff2600).mul(1.5), rgb(0xffa437).mul(6), crust).mul(e.x.mul(0.5).add(0.13));
  const soak = T.exp(away.sub(0.1).max(0).mul(-17)).mul(rgb(0xff3300)).mul(e.x).mul(0.42).mul(heat).mul(bare.mul(0.6).oneMinus());
  m.emissiveNode = T.mix(soak, T.mix(cold, hot, heat), mark).add(T.vec3(1, 0.93, 0.8).mul(e.z).mul(T.mix(0.06, 2.2, mark)));
  return m;
}

export interface Shard { life: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; size: number; spin: number; axis: THREE.Vector3; turn: number; hot: number }

export class Things {
  readonly heat: N = T.uniform(0);
  readonly cubes: THREE.InstancedMesh; readonly light: THREE.InstancedBufferAttribute;
  private readonly trails: THREE.InstancedMesh; private readonly trailLight: THREE.InstancedBufferAttribute;
  private readonly bits: THREE.InstancedMesh; private readonly bitLight: THREE.InstancedBufferAttribute; private readonly shards: Shard[] = []; private nextShard = 0;
  /** one launcher per side; `glow` lights its lamps */
  readonly gates: { root: THREE.Group; glow: N }[] = [];
  /** the pulse on the floor: how strong, how far it has come (0 launcher, 1 player), arrows in the air */
  readonly pulses: { on: N; at: N; group: THREE.Group }[] = [];
  private readonly solid = new THREE.Group();

  constructor(scene: THREE.Scene, lanes: { x: number; tall: number }[]) {
    const shape = cubeShape(), many = (g: THREE.BufferGeometry, m: THREE.Material, n: number, shadow = true) => { const o = new THREE.InstancedMesh(g, m, n); o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < n; i++) o.setMatrixAt(i, GONE); o.frustumCulled = false; o.castShadow = o.receiveShadow = shadow; o.count = 0; scene.add(o); return o; };
    this.light = extra(shape, FLYING + STORED); this.cubes = many(shape, rubber(this.heat), FLYING + STORED);
    // a trail of light: four sides of a long box that fades to the back
    const tube = new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), keep: number[] = [], p0 = tube.attributes.position, n0 = tube.attributes.normal; for (let i = 0; i < p0.count; i++) if (Math.abs(n0.getZ(i)) < 0.5) keep.push(p0.getX(i), p0.getY(i), p0.getZ(i) - 0.5);
    const trail = new THREE.BufferGeometry(); trail.setAttribute('position', new THREE.Float32BufferAttribute(keep, 3)); this.trailLight = extra(trail, FLYING);
    const tm = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }), tp = T.positionGeometry, te = T.attribute('extra', 'vec4'), tail = tp.z.add(1).clamp(0, 1), corner = tp.x.abs().min(tp.y.abs()).mul(2);
    tm.colorNode = T.mix(rgb(YELLOW), rgb(0xff5a14), this.heat).mul(te.x).mul(tail.mul(tail)).mul(T.smoothstep(0.35, 1, corner)); this.trails = many(trail, tm, FLYING, false);
    const chip = shardShape(), cm = new THREE.MeshStandardNodeMaterial({ metalness: 0.2 }), ce = T.attribute('extra', 'vec4'); this.bitLight = extra(chip, SHARDS); cm.colorNode = T.mix(rgb(0x1d1e20), rgb(YELLOW), ce.y); cm.roughnessNode = T.float(0.55); cm.emissiveNode = T.mix(rgb(YELLOW), rgb(0xff7a1e), this.heat.mul(0.7).add(0.3)).mul(ce.x); this.bits = many(chip, cm, SHARDS);
    for (let i = 0; i < SHARDS; i++) this.shards.push({ life: 0, x: 0, y: -9, z: 0, vx: 0, vy: 0, vz: 0, size: 0, spin: 0, axis: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), turn: 0, hot: 0 });

    // ---- launchers, shelves
    const dark = darkSteel(0x26282a, 0.42, 0.6), zero = T.uniform(0), one = T.uniform(1), paint = hazardPaint(zero, one), box = (x: number, y: number, z: number, px: number, py: number, pz: number, r = 0.02) => { const g = new RoundedBoxGeometry(x, y, z, 2, r); g.translate(px, py, pz); return g; };
    const add = (to: THREE.Object3D, parts: THREE.BufferGeometry[], m: THREE.Material, shadow = true) => { const o = new THREE.Mesh(mergeGeometries(parts)!, m); o.castShadow = o.receiveShadow = shadow; o.frustumCulled = false; to.add(o); return o; };
    lanes.forEach((l) => {
      const root = new THREE.Group(), glow = T.uniform(0.2), half = 0.63 * l.tall, top = 1.33 * l.tall, D: THREE.BufferGeometry[] = [], Y: THREE.BufferGeometry[] = [], L: THREE.BufferGeometry[] = [];
      for (const s of [-1, 1]) {
        D.push(box(0.2, top - 0.1, 0.42, s * (half + 0.1), top / 2, 0), box(0.4, 0.14, 0.8, s * (half + 0.16), 0.07, 0), box(0.12, 0.5, 0.5, s * (half + 0.24), top * 0.33, 0), box(0.12, 0.36, 0.5, s * (half + 0.24), top * 0.68, 0));
        Y.push(box(0.15, top * 0.17, 0.03, s * (half + 0.1), top * 0.115, 0.215, 0.008)); L.push(box(0.022, top - 0.3, 0.05, s * (half + 0.0), top / 2, 0.16, 0.006), box(0.022, top - 0.3, 0.05, s * (half + 0.0), top / 2, -0.12, 0.006));
        for (let k = 0; k < 5; k++) { const b = new THREE.CylinderGeometry(0.024, 0.024, 0.03, 6).toNonIndexed(); b.rotateX(Math.PI / 2); b.translate(s * (half + 0.1), 0.16 + (k * (top - 0.34)) / 4, 0.222); D.push(b); }
      }
      D.push(box(2 * half + 0.52, 0.24, 0.5, 0, top + 0.02, 0), box(0.62, 0.34, 0.3, 0, top + 0.05, -0.12)); L.push(box(2 * half - 0.1, 0.022, 0.05, 0, top - 0.105, 0.16, 0.006));
      const lamp = new THREE.MeshBasicNodeMaterial(); lamp.colorNode = T.mix(rgb(0xffb21a), rgb(0xff5a14), this.heat).mul(glow.mul(5).add(0.25));
      add(root, D.map((g) => (g.index ? g.toNonIndexed() : g)), dark); add(root, Y, paint); add(root, L, lamp, false); root.position.set(l.x, 0, GATE_Z); scene.add(root); this.gates.push({ root, glow });

      // the pulse: a wave of light runs along the lane to the player's feet, arrows rise behind the player
      const group = new THREE.Group(), on = T.uniform(0), at = T.uniform(0), w = T.positionWorld, u = w.x.sub(l.x).abs(), front = T.mix(GATE_Z, 0.1, at), d = front.sub(w.z), side = T.smoothstep(1.06, 0.98, u), hue = T.mix(rgb(YELLOW), rgb(0xff6a1a), this.heat), fm = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
      const arrow = (v: N, soft: N) => { const f = v.fract(); return T.smoothstep(0, soft, f).mul(T.smoothstep(T.float(0.5).add(soft), 0.5, f)); };
      fm.colorNode = hue.mul(on).mul(side).mul(T.smoothstep(-0.02, 0.05, d).mul(T.exp(d.max(0).mul(-1.5))).mul(arrow(w.z.negate().sub(u.mul(0.55)).div(0.62).add(at.mul(8.5)), T.float(0.06)).mul(1.5).add(0.5)).add(T.smoothstep(0.95, 1.04, u).mul(0.7)));
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(2.12, 6.05), fm); floor.rotation.x = -Math.PI / 2; floor.position.set(l.x, 0.014, GATE_Z + 3.02); floor.renderOrder = 2; floor.frustumCulled = false; group.add(floor);
      const am = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), v = w.y.sub(u.sub(0.76).abs().mul(-0.75)).sub(T.time.mul(0.62)).div(0.34); am.colorNode = hue.mul(on).mul(arrow(v, T.float(0.07))).mul(T.smoothstep(0.3, 0.24, u.sub(0.76).abs())).mul(T.smoothstep(1.15, 0.1, w.y)).mul(1.2);
      const air = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.2), am); air.position.set(l.x, 0.6, -0.32); air.renderOrder = 3; air.frustumCulled = false; group.add(air); scene.add(group); this.pulses.push({ on, at, group });
    });
    const S: THREE.BufferGeometry[] = []; for (const s of [-1, 1]) { const w = SHELF.wide * SHELF.gap, h = SHELF.high * SHELF.gap, x = s * (SHELF.x + w / 2 - SHELF.gap / 2), y0 = SHELF.y - SHELF.gap / 2; for (let k = 0; k <= SHELF.high; k++) S.push(box(w + 0.1, 0.035, 0.46, x, y0 + k * SHELF.gap, SHELF.z, 0.006)); for (let k = 0; k <= SHELF.wide; k++) S.push(box(0.035, h + 0.06, 0.46, x + (k - SHELF.wide / 2) * SHELF.gap, y0 + h / 2, SHELF.z, 0.006)); S.push(box(w + 0.24, 0.16, 0.6, x, y0 + h + 0.08, SHELF.z), box(w + 0.24, 0.24, 0.6, x, y0 - 0.12, SHELF.z)); }
    add(this.solid, S, darkSteel(0x3a4148, 0.5, 0.45)); scene.add(this.solid);
    // drawn a few times behind the loading screen (picture, shadow, mirror), so that every material is ready; then away until the mode begins
    this.show(true); this.awake = false; let drawn = 0; this.solid.children[0].onAfterRender = () => { if (!this.awake && ++drawn > 6) this.show(false); };
  }
  private awake = false;
  show(on: boolean) {
    this.awake = on; this.cubes.count = on ? FLYING + STORED : 0; this.trails.count = on ? FLYING : 0; this.bits.count = on ? SHARDS : 0; this.solid.visible = on; for (const g of this.gates) g.root.visible = on; for (const p of this.pulses) { p.group.visible = on; p.on.value = 0; }
    if (!on) { for (const s of this.shards) s.life = 0; for (let i = 0; i < FLYING; i++) this.hide(i); }
  }
  /** place one cube: metres, turn, edge, brightness of the X, white light, length and light of its trail, shade */
  put(i: number, x: number, y: number, z: number, q: THREE.Quaternion, size: number, seed: number, glow: number, white = 0, trail = 0, shine = 0, shade = 0) {
    O.position.set(x, y, z); O.quaternion.copy(q); O.scale.setScalar(size); O.updateMatrix(); this.cubes.setMatrixAt(i, O.matrix); this.light.setXYZW(i, glow, seed, white, shade);
    if (i < FLYING) { if (trail > 0.02) { O.quaternion.identity(); O.scale.set(size * 0.96, size * 0.96, trail); O.updateMatrix(); this.trails.setMatrixAt(i, O.matrix); this.trailLight.setX(i, shine); } else this.trails.setMatrixAt(i, GONE); }
  }
  hide(i: number) { this.cubes.setMatrixAt(i, GONE); if (i < FLYING) this.trails.setMatrixAt(i, GONE); }
  /** a cube breaks: chips fly away from (ox, oy), some of them glow */
  shatter(x: number, y: number, z: number, size: number, ox: number, oy: number, n = 13) {
    for (let k = 0; k < n; k++) {
      const s = this.shards[this.nextShard++ % SHARDS], r = () => Math.random() - 0.5; s.x = x + r() * size; s.y = y + r() * size; s.z = z + r() * size;
      const dx = s.x - ox + r() * 0.3, dy = s.y - oy + r() * 0.3, l = Math.hypot(dx, dy) || 1, f = 2.2 + Math.random() * 3.4; s.hot = k % 5 === 1 ? 1 : 0;
      s.life = 0.9 + Math.random() * 0.8; s.vx = (dx / l) * f; s.vy = (dy / l) * f + 1.2; s.vz = 0.5 + Math.random() ** 2 * 7; s.size = size * (s.hot ? 0.1 + Math.random() * 0.12 : k % 3 ? 0.1 + Math.random() * 0.14 : 0.24 + Math.random() * 0.12); s.spin = 6 + Math.random() * 16;
    }
  }
  /** sparks from the floor */
  sparks(x: number, z: number, n: number, wide = 0.1) { for (let k = 0; k < n; k++) { const s = this.shards[this.nextShard++ % SHARDS]; s.life = 0.35 + Math.random() * 0.3; s.x = x + (Math.random() - 0.5) * wide; s.y = 0.03; s.z = z; s.vx = (Math.random() - 0.5) * 2.4; s.vy = 1 + Math.random() * 2; s.vz = Math.random() * 2; s.size = 0.012 + Math.random() * 0.016; s.spin = 9; s.hot = 2; } }
  step(dt: number) {
    for (let i = 0; i < SHARDS; i++) {
      const s = this.shards[i]; if (s.life <= 0) { this.bits.setMatrixAt(i, GONE); continue; }
      if (s.z > 3.4) { s.life = 0; this.bits.setMatrixAt(i, GONE); continue; } s.life -= dt; s.vy -= 9.8 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; s.turn += s.spin * dt; const low = s.size * 0.4; if (s.y < low) { s.y = low; s.vy = Math.abs(s.vy) * 0.34; s.vx *= 0.7; s.vz *= 0.7; s.spin *= 0.6; }
      O.position.set(s.x, s.y, s.z); O.quaternion.setFromAxisAngle(s.axis, s.turn); O.scale.setScalar(s.size * Math.min(1, s.life * 4)); O.updateMatrix(); this.bits.setMatrixAt(i, O.matrix); this.bitLight.setXYZW(i, s.hot * Math.min(1, s.life) * 1.5, s.hot ? 1 : 0, 0, 0);
    }
    for (const m of [this.cubes, this.trails, this.bits]) m.instanceMatrix.needsUpdate = true; this.light.needsUpdate = this.trailLight.needsUpdate = this.bitLight.needsUpdate = true;
  }
}
