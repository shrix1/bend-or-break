/** The testing hall and its three moods: day shift, furnace, blackout. */
import * as THREE from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { draw, type N, rgb, T } from './gfx.ts';
import { darkSteel, YELLOW } from './steel.ts';

export const LANE = 1.4;
const hazard = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, s: number) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = '#e9b400'; g.fillRect(x, y, w, h); g.fillStyle = '#17171a'; for (let i = -h; i < w + h; i += s * 2) { g.beginPath(); g.moveTo(x + i, y + h); g.lineTo(x + i + h, y); g.lineTo(x + i + h + s, y); g.lineTo(x + i + s, y + h); g.fill(); } g.restore(); };
const quadrant = (g: CanvasRenderingContext2D, x: number, y: number, r: number, a = '#e9b400', b = '#16171a') => { g.fillStyle = b; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.fillStyle = a; g.beginPath(); g.arc(x, y, r * 0.93, 0, 7); g.fill(); g.fillStyle = b; for (const k of [0, Math.PI]) { g.beginPath(); g.moveTo(x, y); g.arc(x, y, r * 0.93, k, k + Math.PI / 2); g.fill(); } };

export interface Mood { env: number; key: number; keyHex: number; rim: number; rimHex: number; lamps: number; door: number; fog: number; near: number; far: number; heat: number; exposure: number; floor: number }
export const MOODS: Mood[] = [
  { env: 0.42, key: 2.5, keyHex: 0xfff1dc, rim: 30, rimHex: 0xd2e6ff, lamps: 2.6, door: 0, fog: 0x8f9a9f, near: 8, far: 40, heat: 0, exposure: 0.92, floor: 1 },
  { env: 0.2, key: 2.2, keyHex: 0xffe0b8, rim: 60, rimHex: 0xff8a3c, lamps: 1.4, door: 1, fog: 0x53301c, near: 7, far: 30, heat: 0, exposure: 1.08, floor: 1 },
  { env: 0.07, key: 1.15, keyHex: 0xbcd0ff, rim: 46, rimHex: 0x7fa6ff, lamps: 0.05, door: 0.08, fog: 0x080b10, near: 6, far: 24, heat: 1, exposure: 1.18, floor: 1 },
];

export class Hall {
  readonly root = new THREE.Group();
  readonly key = new THREE.DirectionalLight(0xffffff, 3); readonly rims: THREE.SpotLight[] = []; readonly glow: THREE.PointLight[] = [];
  private readonly lamps: N = T.uniform(1); private readonly door: N = T.uniform(0);
  private readonly fog: N = T.uniform(new THREE.Color()); private readonly near: N = T.uniform(8); private readonly far: N = T.uniform(34);
  private readonly sides: N[] = [T.uniform(1), T.uniform(1)];
  mood: Mood = { ...MOODS[0] };
  /** the soft mirror in the floor, and the material it lies in: Gfx.build prepares both */
  mirror!: N; floorSkin!: THREE.Material;
  /** how much of the coloured floor light each lane gets: full on dummies, little on real skin, which looks sunburnt otherwise */
  readonly soft: [number, number] = [1, 1];

  constructor(private readonly scene: THREE.Scene, colours: [number, number]) {
    scene.fogNode = T.fog(this.fog, T.rangeFogFactor(this.near, this.far));
    scene.background = null; scene.backgroundNode = this.fog;
    this.floor(colours); this.walls(); this.roof(); this.clutter(); this.lights(colours);
    scene.add(this.root);
  }
  private add(g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, shadow = true) { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; this.root.add(o); return o; }

  private concrete(tone: number, scale = 1) {
    const p = T.positionWorld.mul(scale), big = T.mx_fractal_noise_float(p.mul(0.55), 4), mid = T.mx_fractal_noise_float(p.mul(3.1), 3), fine = T.mx_noise_float(p.mul(38));
    return { colour: rgb(tone).mul(T.float(0.9).add(big.mul(0.2)).add(mid.mul(0.1)).add(fine.mul(0.05))), big, mid, fine };
  }
  private floor(colours: [number, number]) {
    const S = 9, px = 2304, k = px / S;
    const paint = draw(px, px, (g) => {
      const X = (x: number) => (x + S / 2) * k, Z = (z: number) => (z + 5) * k;
      g.clearRect(0, 0, px, px);
      [-1, 1].forEach((s, i) => {
        const c = s * LANE, w = 1.1, a = -0.62, b = 0.72, t = 0.12;
        hazard(g, X(c - w), Z(a), 2 * w * k, t * k, 0.09 * k); hazard(g, X(c - w), Z(b - t), 2 * w * k, t * k, 0.09 * k); hazard(g, X(c - w), Z(a), t * k, (b - a) * k, 0.09 * k); hazard(g, X(c + w - t), Z(a), t * k, (b - a) * k, 0.09 * k);
        g.fillStyle = `#${colours[i].toString(16).padStart(6, '0')}`; g.fillRect(X(c - w), Z(0.86), 2 * w * k, 0.62 * k);
        g.fillStyle = '#f3efe4'; g.font = `900 ${0.62 * k}px BOB`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.save(); g.translate(X(c), Z(1.17)); g.scale(2.1, 0.86); g.fillText(String(i + 1), 0, 0.03 * k); g.restore();
      });
      g.fillStyle = '#ece8dc'; for (let z = -5; z < 4; z += 0.62) g.fillRect(X(-0.035), Z(z), 0.07 * k, 0.36 * k);
      for (const s of [-1, 1]) { g.fillStyle = '#e9b400'; g.fillRect(X(s * 3.55 - 0.05), 0, 0.1 * k, px); }
      // wheel marks and scrapes
      g.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 900; i++) { const x = Math.random() * px, y = Math.random() * px; g.globalAlpha = Math.random() * 0.5; g.fillRect(x, y, Math.random() * 26, 1 + Math.random() * 2); }
    });
    const mirror: N = T.reflector({ resolutionScale: 0.5, bounces: false }); mirror.target.rotateX(-Math.PI / 2); this.root.add(mirror.target);
    const m = new THREE.MeshStandardNodeMaterial({ metalness: 0 }); this.mirror = mirror; this.floorSkin = m;
    const c = this.concrete(0x6f7272), w = T.positionWorld, uv = T.vec2(w.x.add(S / 2).div(S), T.float(1).sub(w.z.add(5).div(S)));
    const on = uv.x.greaterThan(0.001).and(uv.x.lessThan(0.999)).and(uv.y.greaterThan(0.001)).and(uv.y.lessThan(0.999)).select(1, 0);
    const decal = T.texture(paint, uv), cover = decal.a.mul(on).mul(T.smoothstep(-0.75, -0.2, c.mid.add(c.fine.mul(0.4))).mul(0.35).add(0.62));
    // joints between the slabs
    const slab = (q: N) => { const f = q.div(3).add(0.5).fract().sub(0.5).abs().mul(3); return T.smoothstep(0.004, 0.016, f); };
    const seam = slab(w.x.add(1.5)).mul(slab(w.z.add(0.9)));
    m.colorNode = T.mix(c.colour, decal.rgb.div(decal.a.max(0.02)), cover).mul(T.mix(0.35, 1, seam));
    const rough = T.float(0.46).add(c.big.mul(0.26)).add(c.mid.mul(0.12)).sub(cover.mul(0.08)).clamp(0.16, 0.9); m.roughnessNode = rough;
    // polished in patches: a soft mirror, smeared more along the line of sight
    const seen = T.Fn(() => {
      const sum = T.vec3(0).toVar(), j = T.interleavedGradientNoise(T.screenCoordinate.xy.add(T.frameId.mod(16).mul(3.1))).toVar(), wide = rough.mul(0.05).toVar();
      for (let i = 0; i < 9; i++) { const a = T.float(i).add(j).div(9), o = T.vec2(a.mul(37.7).sin().mul(0.45), a.sub(0.35).mul(2.1)).mul(wide); sum.addAssign(mirror.sample(mirror.uvNode.add(o)).rgb.min(6)); }
      const v = T.positionWorld.sub(T.cameraPosition).normalize(), f = T.float(1).add(v.y).clamp(0, 1).pow(4);
      return sum.div(9).mul(f.mul(0.62).add(0.05)).mul(T.smoothstep(0.85, 0.2, rough)).mul(seam);
    });
    m.emissiveNode = seen();
    const f = new THREE.Mesh(new THREE.PlaneGeometry(26, 40), m); f.rotation.x = -Math.PI / 2; f.position.z = -6; f.receiveShadow = true; this.root.add(f);
    // a raised rim of light in each player's colour
    colours.forEach((hex, i) => { const lm = new THREE.MeshBasicNodeMaterial(); lm.colorNode = rgb(hex).mul(this.sides[i]).mul(3.4); for (const z of [0.795]) this.add(new THREE.BoxGeometry(2.2, 0.03, 0.035), lm, (i ? 1 : -1) * LANE, 0.016, z, false); });
  }
  private walls() {
    const wall = new THREE.MeshStandardNodeMaterial({ roughness: 0.85 }), c = this.concrete(0x9c9d97, 0.9), w = T.positionWorld;
    const art = draw(2048, 1024, (g) => {
      // 18 x 9 metres
      const k = 2048 / 18, X = (x: number) => (x + 9) * k, Y = (y: number) => 1024 - y * k;
      quadrant(g, X(0), Y(3.1), 1.62 * k);
      g.fillStyle = '#1a1b1d'; for (let y = 0.5; y < 7; y += 0.25) { const l = y % 1 === 0 ? 0.6 : 0.3; for (const s of [-1, 1]) g.fillRect(X(s * 4.4) - (s > 0 ? 0 : l * k), Y(y), l * k, 0.05 * k); }
      g.font = `900 ${0.42 * k}px BOB`; g.textBaseline = 'middle'; for (let y = 1; y < 7; y++) { g.textAlign = 'left'; g.fillText(String(y), X(5.15), Y(y)); g.textAlign = 'right'; g.fillText(String(y), X(-5.15), Y(y)); }
      hazard(g, 0, Y(0.42), 2048, 0.42 * k, 0.32 * k);
    });
    const uv = T.vec2(w.x.add(9).div(18), w.y.div(9)), a = T.texture(art, uv);
    const pan = (q: N, s: number) => T.smoothstep(0.006, 0.02, q.div(s).fract().sub(0.5).abs().sub(0.5).abs().mul(s));
    const joint = pan(w.x, 2.4).mul(pan(w.y, 1.8)), drip = T.mx_fractal_noise_float(T.vec3(w.x.mul(2.6), w.y.mul(0.22), 0), 3);
    wall.colorNode = T.mix(c.colour, a.rgb.div(a.a.max(0.02)), a.a.mul(T.float(0.88).add(c.mid.mul(0.22)).clamp(0, 1))).mul(T.mix(0.45, 1, joint)).mul(T.float(1).sub(T.smoothstep(0.05, 0.6, drip).mul(0.24)));
    // heat behind the wall
    const g = T.smoothstep(4.2, 0, T.vec2(w.x, w.y.sub(3.1)).length()); wall.emissiveNode = rgb(0xff5a14).mul(g.mul(g)).mul(this.door).mul(1.7);
    const back = new THREE.Mesh(new THREE.PlaneGeometry(18, 9), wall); back.position.set(0, 4.5, -14.5); back.receiveShadow = true; this.root.add(back);
    const side = new THREE.MeshStandardNodeMaterial({ roughness: 0.9 }), rib = T.smoothstep(-0.2, 0.2, w.z.mul(9).sin()); side.colorNode = rgb(0x8f9493).mul(T.mix(0.55, 1, rib)).mul(T.float(0.95).add(c.big.mul(0.2)));
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(34, 9), side); p.rotation.y = -s * Math.PI / 2; p.position.set(s * 8.2, 4.5, -4); p.receiveShadow = true; this.root.add(p); }
    const post = darkSteel(0x3a4a55, 0.55, 0.35), tube = new THREE.MeshBasicNodeMaterial(); tube.colorNode = rgb(0xfff3df).mul(this.lamps).mul(1.5);
    for (const s of [-1, 1]) for (let z = -13; z <= 5; z += 4.2) {
      this.add(new RoundedBoxGeometry(0.46, 8.6, 0.05, 1, 0.008), post, s * 7.5, 4.3, z - 0.2); this.add(new RoundedBoxGeometry(0.46, 8.6, 0.05, 1, 0.008), post, s * 7.5, 4.3, z + 0.2); this.add(new THREE.BoxGeometry(0.05, 8.6, 0.38), post, s * 7.5, 4.3, z);
      this.add(new THREE.CylinderGeometry(0.035, 0.035, 2.6, 12), tube, s * 7.2, 3.1, z + 0.28, false);
    }
  }
  private roof() {
    const st = darkSteel(0x33404a, 0.6, 0.3), shade = darkSteel(0x1d2022, 0.5, 0.5), bulb = new THREE.MeshBasicNodeMaterial(); bulb.colorNode = rgb(0xfff1da).mul(this.lamps).mul(2.6);
    for (let z = -12.5; z <= 3; z += 3.9) {
      this.add(new THREE.BoxGeometry(16, 0.16, 0.2), st, 0, 6.9, z); this.add(new THREE.BoxGeometry(16, 0.12, 0.16), st, 0, 6.1, z);
      for (let x = -7.5; x < 7.6; x += 1.5) { const d = this.add(new THREE.BoxGeometry(0.07, 1.08, 0.07), st, x + 0.37, 6.5, z, false); d.rotation.z = (Math.round(x / 1.5) % 2 ? 1 : -1) * 0.76; }
      for (const x of [-4.6, 0, 4.6]) { this.add(new THREE.CylinderGeometry(0.02, 0.02, 1.1, 6), shade, x, 5.6, z + 0.6, false); this.add(new THREE.CylinderGeometry(0.1, 0.42, 0.36, 40, 1, true), shade, x, 5.0, z + 0.6, false).material.side = THREE.DoubleSide; this.add(new THREE.SphereGeometry(0.24, 24, 12, 0, 7, Math.PI / 2, Math.PI / 2), bulb, x, 4.9, z + 0.6, false); }
    }
    // travelling crane
    const crane = new THREE.MeshPhysicalNodeMaterial({ roughness: 0.45, clearcoat: 0.3 }); crane.colorNode = rgb(YELLOW).mul(T.float(0.93).add(T.mx_fractal_noise_float(T.positionWorld.mul(2), 3).mul(0.16)));
    this.add(new RoundedBoxGeometry(15.6, 0.62, 0.4, 2, 0.02), crane, 0, 5.5, -8.4); this.add(new RoundedBoxGeometry(1.1, 0.5, 0.9, 2, 0.04), shade, 2.7, 5.05, -8.4);
    this.add(new THREE.CylinderGeometry(0.02, 0.02, 1.5, 8), shade, 2.6, 4.1, -8.4); this.add(new THREE.CylinderGeometry(0.02, 0.02, 1.5, 8), shade, 2.8, 4.1, -8.4); this.add(new RoundedBoxGeometry(0.34, 0.42, 0.24, 2, 0.04), crane, 2.7, 3.3, -8.4); const hook = this.add(new THREE.TorusGeometry(0.17, 0.045, 14, 40, 4.4), shade, 2.7, 2.93, -8.4); hook.rotation.z = -2.4;
  }
  /** what is left of earlier tests: bent beams, plates, crates */
  private clutter() {
    const rust = new THREE.MeshStandardNodeMaterial({ metalness: 0.5 }), n = T.mx_fractal_noise_float(T.positionWorld.mul(4), 4); rust.colorNode = T.mix(rgb(0x4e4a47), rgb(0x8a4a25), T.smoothstep(-0.1, 0.45, n)); rust.roughnessNode = T.float(0.6).add(n.mul(0.25));
    const I = new THREE.Shape(); const a = 0.13, t = 0.022, h = 0.15; I.moveTo(-a, -h); I.lineTo(a, -h); I.lineTo(a, -h + t); I.lineTo(t, -h + t); I.lineTo(t, h - t); I.lineTo(a, h - t); I.lineTo(a, h); I.lineTo(-a, h); I.lineTo(-a, h - t); I.lineTo(-t, h - t); I.lineTo(-t, -h + t); I.lineTo(-a, -h + t); I.closePath();
    const beam = (pts: number[][], x: number, y: number, z: number, ry: number) => { const o = this.add(new THREE.ExtrudeGeometry(I, { steps: 44, extrudePath: new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2]))) }), rust, x, y, z); o.rotation.y = ry; };
    for (const s of [-1, 1]) {
      beam([[0, 0.15, 0], [1.2, 0.15, 0], [2, 0.5, 0.1], [2.5, 1.35, 0.1]], s * 6.6 - 1.2, 0, -8.2, s * 0.35); beam([[0, 0.15, 0], [1, 0.2, 0], [1.7, 0.75, 0], [2.6, 0.95, 0.1]], s * 6.4 - 1.2, 0, -7.2, s * 0.2);
      beam([[0, 0.46, 0], [1.4, 0.46, 0], [2.7, 0.5, 0.2]], s * 6.5 - 1.3, 0, -7.7, s * 0.28);
      const crate = darkSteel(0x5a6b4e, 0.7, 0.1); this.add(new RoundedBoxGeometry(1.1, 0.8, 0.9, 2, 0.03), crate, s * 6.2, 0.4, -11); this.add(new RoundedBoxGeometry(0.8, 0.6, 0.8, 2, 0.03), crate, s * 6.35, 1.1, -11.1).rotation.y = 0.3;
    }
  }
  private lights(colours: [number, number]) {
    const k = this.key; k.position.set(-2.6, 7, 5.2); k.target.position.set(0, 0.7, -0.6); k.castShadow = true; k.shadow.mapSize.set(2048, 2048); k.shadow.radius = 3.4; k.shadow.bias = -0.0004; k.shadow.normalBias = 0.02;
    Object.assign(k.shadow.camera, { left: -4.6, right: 4.6, top: 4, bottom: -4.4, near: 1, far: 16 }); this.root.add(k, k.target);
    for (const s of [-1, 1]) {
      const r = new THREE.SpotLight(0xffffff, 30, 14, 0.62, 0.7, 1.7); r.position.set(s * 3.4, 4.6, -4.4); r.target.position.set(s * LANE * 0.8, 0.9, 0); this.root.add(r, r.target); this.rims.push(r);
      const g = new THREE.PointLight(colours[s < 0 ? 0 : 1], 1.5, 3.4, 1.8); g.position.set(s * LANE, 0.16, 0.95); this.root.add(g); this.glow.push(g);
    }
  }
  /** the plates on the floor stay lit when everything else goes dark */
  floorLight(k: number) { for (const s of this.sides) s.value = k; }
  /** surroundings for reflections and soft light: a plain bright hall */
  environment(renderer: THREE.WebGPURenderer) {
    const s = new THREE.Scene(), lit = (c: number, i: number) => { const m = new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }); m.color.multiplyScalar(i); return m; };
    s.add(new THREE.Mesh(new THREE.BoxGeometry(18, 9, 30), new THREE.MeshBasicMaterial({ color: 0x565a5c, side: THREE.BackSide })));
    for (const x of [-5, 0, 5]) for (const z of [-9, -3, 3, 9]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3.6), lit(0xfff6e8, 9)); p.rotation.x = Math.PI / 2; p.position.set(x, 4.4, z); s.add(p); }
    for (const q of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(20, 3), lit(0xdfe9ff, 2.4)); p.rotation.y = Math.PI / 2; p.position.set(q * 8.8, 1.8, 0); s.add(p); }
    const f = new THREE.Mesh(new THREE.PlaneGeometry(18, 30), lit(0x6d6b66, 0.8)); f.rotation.x = -Math.PI / 2; f.position.y = -4.4; s.add(f);
    const g = new THREE.PMREMGenerator(renderer as never); this.scene.environment = g.fromScene(s, 0.03).texture;
  }
  /** 0 = day shift, 1 = furnace, 2 = blackout, and anything between */
  set(level: number) {
    const a = MOODS[Math.floor(Math.min(1.999, level))], b = MOODS[Math.min(2, Math.floor(level) + 1)], t = level - Math.floor(Math.min(1.999, level)), m = this.mood;
    for (const k of Object.keys(m) as (keyof Mood)[]) m[k] = k.endsWith('Hex') || k === 'fog' ? new THREE.Color(a[k]).lerp(new THREE.Color(b[k]), t).getHex() : a[k] + (b[k] - a[k]) * t;
    this.scene.environmentIntensity = m.env; this.key.intensity = m.key; this.key.color.set(m.keyHex); this.lamps.value = m.lamps; this.door.value = m.door;
    for (const r of this.rims) { r.intensity = m.rim; r.color.set(m.rimHex); } this.glow.forEach((g, i) => (g.intensity = (1.4 + level * 1.3) * this.soft[i]));
    this.fog.value.set(m.fog); this.near.value = m.near; this.far.value = m.far;
  }
}
