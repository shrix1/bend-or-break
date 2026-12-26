/** The steel gate a machine holds up to one player. Its bars slide and turn into any shape. */
import * as THREE from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Bar } from './judge.ts';
import { type N, rgb, T } from './gfx.ts';
import { darkSteel, hazardPaint, type Lane, MAXBARS, YELLOW } from './steel.ts';

export const GATE = { half: 0.61, top: 1.3 };
const DEEP = 0.12;
const away: Bar = { x1: 0, y1: 1.42, x2: 0.001, y2: 1.42, w: 0.02 };
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export class Frame {
  readonly root = new THREE.Group();
  readonly heat: N = T.uniform(0);
  /** the real steel stays dim until it is about to strike, so that the outline is the only thing to read */
  readonly shade: N = T.uniform(1);
  private readonly bars: THREE.Mesh[] = [];
  private readonly hub: THREE.Group;
  private from: Bar[] = []; private to: Bar[] = []; now: Bar[] = [];
  private t = 1; private span = 0.5;
  /** the outline in the air, in the plane the player stands in */
  readonly guide: THREE.Mesh;

  constructor(readonly tall: number, readonly lane: Lane) {
    const h = tall, dark = darkSteel(0x26282a, 0.42, 0.6), w = 0.085, x = GATE.half * h, y = GATE.top * h;
    const box = (sx: number, sy: number, sz: number, px: number, py: number, pz = 0, m: THREE.Material = dark) => { const b = new THREE.Mesh(new RoundedBoxGeometry(sx, sy, sz, 3, 0.012), m); b.position.set(px, py, pz); b.castShadow = b.receiveShadow = true; this.root.add(b); return b; };
    for (const s of [-1, 1]) {
      box(w, y - 0.1, 0.14, s * x, (y - 0.1) / 2 + 0.1);
      box(0.2, 0.2, 0.16, s * (x - 0.03), y - 0.03);
      box(0.13, 0.06, 0.24, s * x, 0.1);
      for (const k of [0.32, 0.62, 0.92]) for (const b of [-1, 1]) { const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.02, 6), darkSteel(0x8a8a86, 0.3, 0.9)); bolt.rotation.x = Math.PI / 2; bolt.position.set(s * x + b * 0.022, k * y, 0.074); this.root.add(bolt); }
    }
    box(2 * x + w, w * 1.15, 0.16, 0, y);
    const paint = hazardPaint(this.heat, this.shade);
    for (let i = 0; i < MAXBARS; i++) { const b = new THREE.Mesh(new RoundedBoxGeometry(1, 1, DEEP, 2, 0.01), paint); b.castShadow = b.receiveShadow = true; this.bars.push(b); this.root.add(b); this.now.push({ ...away }); }
    this.from = this.now.map((b) => ({ ...b })); this.to = this.now.map((b) => ({ ...b }));
    this.hub = new THREE.Group();
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.05, 40), dark); disc.rotation.x = Math.PI / 2; disc.position.z = DEEP / 2 + 0.012; disc.castShadow = true; this.hub.add(disc);
    for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.02, 6), darkSteel(0x9a9a94, 0.3, 0.9)); b.rotation.x = Math.PI / 2; b.position.set(Math.cos((i * Math.PI) / 3) * 0.075, Math.sin((i * Math.PI) / 3) * 0.075, DEEP / 2 + 0.045); this.hub.add(b); }
    this.root.add(this.hub);

    const gm = new THREE.MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false });
    const p = T.positionWorld.xy, d = this.lane.distance(p), e = T.fwidth(d).max(0.0015);
    const edge = T.smoothstep(T.float(0.011).add(e), T.float(0.011), d.abs()), fill = T.smoothstep(0, -0.004, d).mul(0.13);
    gm.colorNode = rgb(YELLOW).mul(1.6); gm.opacityNode = edge.add(fill).clamp(0, 1).mul(this.lane.line);
    this.guide = new THREE.Mesh(new THREE.PlaneGeometry(2 * x, y * 1.02), gm); this.guide.position.y = y * 0.51; this.guide.renderOrder = 20; this.guide.frustumCulled = false;
    this.place();
  }
  /** move the bars into a new shape; `span` seconds, 0 = at once */
  shape(bars: Bar[], span = 0.5) {
    this.from = this.now.map((b) => ({ ...b }));
    this.to = Array.from({ length: MAXBARS }, (_, i) => ({ ...(bars[i] ?? away) }));
    this.t = span ? 0 : 1; this.span = span || 1;
    if (!span) { this.now = this.to.map((b) => ({ ...b })); this.place(); }
  }
  get busy() { return this.t < 1; }
  step(dt: number) {
    if (this.t >= 1) return;
    this.t = Math.min(1, this.t + dt / this.span);
    const k = ease(this.t);
    this.now = this.now.map((_, i) => { const a = this.from[i], b = this.to[i], f = (u: number, v: number) => u + (v - u) * k; return { x1: f(a.x1, b.x1), y1: f(a.y1, b.y1), x2: f(a.x2, b.x2), y2: f(a.y2, b.y2), w: f(a.w, b.w) }; });
    this.place();
  }
  /** where the bars will be when they strike, for the outline and the stripes on the body */
  aim(bars: Bar[], laneX: number) {
    for (let i = 0; i < MAXBARS; i++) { const b = bars[i], h = this.tall; if (b) { this.lane.ends[i].set(laneX + b.x1 * h, b.y1 * h, laneX + b.x2 * h, b.y2 * h); this.lane.half[i].x = (b.w * h) / 2; } else { this.lane.ends[i].set(0, -9, 0, -9); this.lane.half[i].x = 0; } }
  }
  private place() {
    const h = this.tall; let cross: [number, number] | null = null;
    this.bars.forEach((m, i) => {
      const b = this.now[i], dx = b.x2 - b.x1, dy = b.y2 - b.y1, l = Math.hypot(dx, dy);
      m.visible = l > 0.01;
      m.position.set(((b.x1 + b.x2) / 2) * h, ((b.y1 + b.y2) / 2) * h, (i % 2) * 0.012); m.rotation.z = Math.atan2(-dx, dy); m.scale.set(b.w * h, l * h, 1);
    });
    const v = this.now.filter((b) => Math.hypot(b.x2 - b.x1, b.y2 - b.y1) > 0.3);
    for (let i = 0; i < v.length && !cross; i++) for (let k = i + 1; k < v.length && !cross; k++) cross = meet(v[i], v[k]);
    this.hub.visible = !!cross; if (cross) this.hub.position.set(cross[0] * h, cross[1] * h, 0);
  }
}
function meet(a: Bar, b: Bar): [number, number] | null {
  const ax = a.x2 - a.x1, ay = a.y2 - a.y1, bx = b.x2 - b.x1, by = b.y2 - b.y1, q = ax * by - ay * bx;
  if (Math.abs(q) < 1e-6) return null;
  const t = ((b.x1 - a.x1) * by - (b.y1 - a.y1) * bx) / q, s = ((b.x1 - a.x1) * ay - (b.y1 - a.y1) * ax) / q;
  return t > 0.08 && t < 0.92 && s > 0.08 && s < 0.92 ? [a.x1 + ax * t, a.y1 + ay * t] : null;
}
