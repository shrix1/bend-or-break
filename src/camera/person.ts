/** A person in the hall: the live cut-out, standing in the players' plane, lit by the hall, and judged from real camera pictures. */
import * as THREE from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { type N, rgb, T } from '../gfx.ts';
import { danger, darkSteel, onPlane } from '../steel.ts';
import type { Bar, Player, Ruling, Side, Zone } from '../types.ts';
import { rule } from '../judge.ts';
import { RULES } from '../rules.ts';
import { type Fit, handsUp, height, hipX, JUMP, lift, measure, type Measure, outside, rest, type Rest, ruleSeen, type Seen, stands, toLane, wentDown } from './measure.ts';

interface Shot extends Seen { cut: ImageBitmap; fit: Fit }
/** a camera picture is about this old when the browser gets it (ms) */
const SENSOR = 28;
const KEEP = 9;
/** somebody who went down below the picture counts as lying there for at most this long (ms) */
const LIES = 12000;

export class Person implements Player {
  readonly root = new THREE.Group();
  private readonly skin: THREE.Mesh; private readonly tex: THREE.Texture; private readonly wall: THREE.Group; private readonly u: { flash: N; rim: N; on: N } = { flash: T.uniform(0), rim: T.uniform(new THREE.Color(0xffffff)), on: T.uniform(0) };
  /** the newest pictures with this person in them */
  private readonly past: Shot[] = []; private readonly alive = new Set<Shot>(); private judged: Shot | null = null; private shown: Shot | null = null; /** time of the newest picture that has been looked at, with or without somebody in it */ private heard = -9e9; fit: Fit | null = null; m: Measure | null = null; private home = 0; private jolt = 0; private fallen = 0; private down = false; private frozen = false; private still = 0; private steady = 0; private tallAt = -9e9; /** how high hips, ankles and shoulders were lately while standing */ private readonly stood: Rest[] = []; private seenAt = -9e9; private readonly waiting: (() => void)[] = [];
  /** shown on the start screen before anybody has been measured */
  constructor(readonly side: Side, colour: number, scene: THREE.Scene) {
    const blank = document.createElement('canvas'); blank.width = blank.height = 4; this.tex = new THREE.Texture(blank); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.flipY = false; this.tex.generateMipmaps = false; this.tex.minFilter = THREE.LinearFilter; this.tex.needsUpdate = true;
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.82, metalness: 0, alphaTest: 0.5, side: THREE.DoubleSide }), at = T.vec2(T.uv().x, T.uv().y.oneMinus()), s = T.texture(this.tex, at), w = danger(side.lane.distance(onPlane()), side.lane.warn);
    // a soft relief out of the outline: the edges of a flat picture turn away from the viewer, so the lights of the hall wrap around the body
    const soft = T.Fn(() => { const g = T.vec2(0).toVar(), near = T.float(0).toVar(); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, d = T.vec2(Math.cos(a), Math.sin(a)), v = T.texture(this.tex, at.add(d.mul(T.vec2(0.0085, 0.0085)))).a; g.addAssign(d.mul(v)); near.addAssign(v); } return T.vec3(g.div(-4), near.div(8)); })();
    const edge = T.smoothstep(0.92, 0.5, soft.z), day = T.mix(s.rgb, T.vec3(s.rgb.dot(T.vec3(0.3, 0.6, 0.1))), 0.12);
    m.colorNode = T.vec4(T.mix(day.mul(1.1), T.vec3(1), w.white).mul(w.edge.oneMinus()), s.a);
    m.normalNode = T.transformNormalToView(T.vec3(soft.x.mul(1.5), soft.y.mul(-1.5), 1).normalize());
    m.emissiveNode = T.vec3(1.5).mul(w.white).mul(w.light).mul(w.edge.oneMinus()).add(day.mul(0.13)).add(this.u.rim.mul(edge).mul(this.side.i ? 0.32 : 0.17)).add(T.vec3(1, 0.95, 0.85).mul(this.u.flash));
    this.u.rim.value.set(colour); this.skin = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m); this.skin.castShadow = true; this.skin.receiveShadow = true; this.skin.frustumCulled = false; this.root.add(this.skin);
    // a steel barrier hides that the camera does not see the legs
    this.wall = new THREE.Group(); const plate = new THREE.Mesh(new RoundedBoxGeometry(1.5, 1, 0.06, 2, 0.015), darkSteel(0x3a3f44, 0.5, 0.5)), paint = new THREE.MeshStandardNodeMaterial({ roughness: 0.5 }), p = T.positionWorld, st = p.x.add(p.y).div(0.17).fract(); paint.colorNode = T.mix(rgb(0x141414), rgb(0xffc400), T.smoothstep(0.48, 0.52, st));
    const band = new THREE.Mesh(new RoundedBoxGeometry(1.52, 0.11, 0.075, 2, 0.015), paint), foot = [-0.6, 0.6].map((x) => { const f = new THREE.Mesh(new RoundedBoxGeometry(0.12, 0.07, 0.5, 2, 0.012), darkSteel(0x222426)); f.position.set(x, 0.035, 0); return f; }); plate.userData.part = 'plate'; band.userData.part = 'band'; this.wall.add(plate, band, ...foot); this.wall.traverse((o) => { o.castShadow = o.receiveShadow = true; }); this.wall.position.set(side.x, 0, 0.32); this.wall.visible = false; this.root.add(this.wall);
    scene.add(this.root); this.root.visible = false;
  }

  /** a new camera picture; null = nobody there */
  see(s: (Omit<Seen, 'at'> & { cut: ImageBitmap }) | null, at: number) {
    const t = at - SENSOR;
    if (s) {
      const seen: Seen = { ...s, at: t }, m = measure(seen); this.m = m; this.seenAt = performance.now();
      if (!this.fit) { this.fit = { h: m.h, x: m.x, floor: m.floor }; this.home = m.x; }
      // between obstacles the measure follows whoever stands up straight, so stepping back or forward changes nothing; during a count it holds still
      else if (m.upright && !this.side.zone.bars.length && !this.down) {
        // without legs in the picture somebody bent over looks like a short person standing: take that for true only when it lasts
        const f = this.fit, bent = !m.feet && height(seen, f) < 0.8, off = Math.abs(m.h / f.h - 1); this.steady = bent || off > 0.12 ? this.steady + 1 : 0; const k = bent ? (this.steady > 34 ? 0.3 : 0) : off < 0.12 ? 0.16 : this.steady > 7 ? 0.4 : 0.02, room = 0.24 * f.h; f.h += (m.h - f.h) * k; f.floor += (m.floor - f.floor) * k; f.x += (Math.max(this.home - room, Math.min(this.home + room, m.x)) - f.x) * 0.07; if (!bent) this.stand(rest(seen, f));
      }
      if (stands(seen, this.fit)) this.tallAt = performance.now();
      const shot: Shot = { ...seen, cut: s.cut, fit: { ...this.fit } }; this.past.push(shot); this.alive.add(shot); if (this.past.length > KEEP) this.past.shift(); if (!this.frozen && performance.now() > this.still) this.show(shot); this.tidy();
    } else this.m = null;
    this.heard = t;
    for (const f of this.waiting.splice(0)) f();
  }
  /** pictures are given back when nothing shows, judges or remembers them any more */
  private tidy() { for (const s of this.alive) if (s !== this.judged && s !== this.shown && !this.past.includes(s)) { s.cut.close(); this.alive.delete(s); } }
  private show(s: Shot) {
    this.shown = s; const old = this.tex.image as { width: number; height: number } | null; if (old && (old.width !== s.cut.width || old.height !== s.cut.height)) this.tex.dispose(); this.tex.image = s.cut as never; this.tex.needsUpdate = true;
    const f = this.down ? s.fit : (this.fit ?? s.fit), [bu, bv, bw, bh] = s.box, h = this.side.tall, [x0, y1] = toLane(f, bu, bv), [x1, y0] = toLane(f, bu + bw, bv + bh); this.skin.scale.set((x1 - x0) * h, (y1 - y0) * h, 1); this.skin.position.set(this.side.x + ((x0 + x1) / 2) * h, ((y0 + y1) / 2) * h, 0); this.skin.userData.y = this.skin.position.y;
    // legs cut off by the edge of the picture: put the barrier up to there
    const cut = y0 * h; this.wall.userData.to = cut > 0.05 ? cut + 0.07 : 0;
  }
  /** the standing height is the upper end of the last seconds: neither knees bent in wait nor a single hop may shift it */
  private stand(r: Rest) {
    this.stood.push(r); if (this.stood.length > 45) this.stood.shift(); const at = (k: keyof Rest, q: number) => { const v = this.stood.map((x) => x[k]).sort((a, b) => a - b); return v[Math.floor((v.length - 1) * q)]; };
    this.fit!.rest = { hip: at('hip', 0.7), ankle: at('ankle', 0.4), shoulder: at('shoulder', 0.7) };
  }
  /** remember where this person stands as the middle of the lane */
  settle() { const s = this.past[this.past.length - 1]; if (this.m?.upright && s) { this.fit = { h: this.m.h, x: this.m.x, floor: this.m.floor }; this.stand(rest(s, this.fit)); this.home = this.m.x; } }
  forget() { this.fit = null; this.stood.length = 0; }

  /** has this person been up on their feet since then? */
  tall(since: number) { return this.tallAt > since; }
  /** is a part of the body in there right now? */
  touches(zone: Zone) { const s = this.past[this.past.length - 1]; return !!s && this.present() && ruleSeen(s, s.fit, zone.bars).share > RULES.least; }
  present() { return performance.now() - this.seenAt < 600; }
  upright() { return !!this.m?.upright && this.present(); }
  hand() { const s = this.past[this.past.length - 1]; return s && this.present() && this.fit ? handsUp(s, this.fit.h) : null; }
  /** out of sight because this person lies on the floor */
  private sunk(at = performance.now()) { const s = this.past[this.past.length - 1]; return !!s && at - s.at < LIES && this.heard > s.at && wentDown(this.past.map((q) => ({ s: q, f: q.fit }))); }

  async ruling(zone: Zone, at: number): Promise<Ruling> {
    const to = at + (zone.jump ? 210 : 90), from = at - (zone.jump ? 90 : 45), end = performance.now() + (zone.jump ? 620 : 480);
    while (this.heard < to && performance.now() < end) await new Promise<void>((r) => { const t = setTimeout(r, 60); this.waiting.push(() => { clearTimeout(t); r(); }); });
    const people = this.past.filter((s) => s.at >= from && s.at <= to);
    if (!people.length) {
      const near = [...this.past].sort((a, b) => Math.abs(a.at - at) - Math.abs(b.at - at))[0]; if (!near) return { share: 1, part: 'NOBODY', gap: -1, at: [0, 0.5] };
      const x = hipX(near, near.fit), lane = Math.max(-0.45, Math.min(0.45, x));
      // the tracker blinked: a jump blurs the picture, and the crouch before it looks like lying down. Nobody pays for that.
      if (zone.jump && Math.abs(near.at - at) < 600) { this.keep(near); return { share: 0, part: 'FEET', gap: 0, at: [lane, 0.06] }; }
      if (this.sunk(at)) { this.keep(near); return zone.jump ? { share: 0.05, part: 'BACK', gap: -JUMP, at: [lane, 0.06] } : rule([{ name: 'Back', a: [lane - 0.12, 0.1, 0], b: [lane + 0.12, 0.1, 0], r: 0.09 }], zone.bars, RULES.forgive); }
      if (Math.abs(near.at - at) > 500) return { share: 1, part: Math.abs(x) > 0.5 ? 'OUT' : 'NOBODY', gap: -1, at: [lane, 0.5] };
      people.push(near);
    }
    // doubt goes to the player: the best of the pictures around zero counts
    let best: Ruling | null = null;
    for (const s of people) {
      let r: Ruling; const f = s.fit, x = hipX(s, f);
      if (outside(s, f)) r = { share: 1, part: 'OUT', gap: -1, at: [Math.sign(x) * 0.5, 0.5] };
      else if (zone.jump) { const up = lift(s, f); r = { share: up >= JUMP ? 0 : 0.05, part: 'FEET', gap: up - JUMP, at: [x, 0.06] }; }
      else r = ruleSeen(s, f, zone.bars);
      if (!best || r.share < best.share || (r.share === best.share && r.gap > best.gap)) { best = r; this.keep(s); }
    }
    if (performance.now() < this.still && this.judged) this.show(this.judged);
    return best!;
  }
  private keep(s: Shot) { this.judged = s; }
  /** a standing picture for `s` seconds: first the one from zero, then, as soon as it is known, the very one the verdict comes from */
  hold(s: number) { this.still = performance.now() + s * 1000; }

  draw(g: CanvasRenderingContext2D, k: number, photo: boolean, colour: string) {
    const s = this.judged ?? this.past[this.past.length - 1]; if (!s) return; const f = s.fit, [bu, bv, bw, bh] = s.box, [x0, y1] = toLane(f, bu, bv), [x1, y0] = toLane(f, bu + bw, bv + bh), H = g.canvas.height, X = (0.62 + x0) * k, Y = H - y1 * k, W = (x1 - x0) * k, h = (y1 - y0) * k;
    if (photo) { g.drawImage(s.cut, X, Y, W, h); return; }
    const c = document.createElement('canvas'); c.width = g.canvas.width; c.height = H; const q = c.getContext('2d')!; q.drawImage(s.cut, X, Y, W, h);
    // stamped in enamel: the photo stays visible in the paint
    const grey = document.createElement('canvas'); grey.width = c.width; grey.height = H; const p = grey.getContext('2d')!; p.filter = 'grayscale(1) contrast(1.5) brightness(1.25)'; p.drawImage(c, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = colour; q.fillRect(0, 0, c.width, H); if (colour !== '#fff') { q.globalCompositeOperation = 'multiply'; q.globalAlpha = 0.75; q.drawImage(grey, 0, 0); q.globalAlpha = 1; q.globalCompositeOperation = 'destination-in'; q.drawImage(s.cut, X, Y, W, h); }
    if (colour !== '#fff') { g.save(); g.filter = 'brightness(0)'; for (let a = 0; a < 8; a++) g.drawImage(c, Math.cos(a * 0.785) * 0.011 * k, Math.sin(a * 0.785) * 0.011 * k); g.restore(); } g.drawImage(c, 0, 0);
  }
  struck() { this.u.flash.value = 1.6; this.jolt = 1; }
  knocked() { this.down = true; this.frozen = true; if (this.judged) { this.show(this.judged); } }
  up() { this.down = false; this.frozen = false; }

  step(dt: number) {
    const lies = !this.down && !this.present() && this.sunk(), here = this.present() || this.frozen || lies, near = (a: number, b: number, r: number) => a + (b - a) * (1 - Math.exp(-dt * r)); this.skin.visible = here; this.u.flash.value = Math.max(0, this.u.flash.value - dt * 5); this.jolt = Math.max(0, this.jolt - dt * 3.2);
    this.fallen = near(this.fallen, this.down || lies ? 1 : 0, this.down ? 5 : 9); const j = this.jolt ** 2, t = performance.now() / 1000, y = (this.skin.userData.y as number) ?? 0, a = this.fallen * 1.32;
    // knocked over backwards around the heels
    this.skin.rotation.set(-a, 0, Math.sin(t * 46) * 0.05 * j); this.skin.position.y = y * Math.cos(a) + 0.02; this.skin.position.z = -Math.sin(a) * y - j * 0.16;
    const to = here && !this.down ? ((this.wall.userData.to as number) ?? 0) : 0, h = (this.wall.userData.h = near((this.wall.userData.h as number) ?? 0, to, 7)) as number; this.wall.visible = h > 0.03; if (this.wall.visible) for (const o of this.wall.children) { if (o.userData.part === 'plate') { o.scale.y = h; o.position.y = h / 2; } if (o.userData.part === 'band') o.position.y = h - 0.03; }
  }
}
