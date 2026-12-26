/**
 * Sabers: the two machines carry long blades of light and cut at the players on the beat of a song.
 * No 3-2-1: the line of a cut hangs in the air and fills with light; full means the blade is there.
 * What is cut and when: sabers/moves.ts. How the arms swing: sabers/swing.ts. What glows: sabers/light.ts.
 */
import * as THREE from 'three/webgpu';
import { type Game, smooth } from '../game.ts';
import { ROUNDS } from '../rules.ts';
import type { Mode, Outcome, Side, Zone } from '../types.ts';
import { cutsFor, deal, hard, MOVES, type MoveId, SONGS, zoneFor } from './sabers/moves.ts';
import { at, type Beat, GUARD, type Key, keysFor, LONG, HILT, type P6, REST, SALUTE, arc, twin, whirl } from './sabers/swing.ts';
import { Blade, Cue, Hot, Pole, Scar, Sparks } from './sabers/light.ts';

/** the light of a blade; the lane is attacked in the colour of its rival */
const GLOW: [number, number] = [0x1f62ff, 0xff2a12];
/** how good the dummies are, per round */
const SKILL = [0.88, 0.83, 0.79];
/** the hall is darker than in the other modes: most of the light comes from the blades */
const DIM = 0.22;
/** seconds a line stays in the air after the cut */
const LINGER = 0.34;
interface Lane { blade: Blade; second: Blade; pole: Pole; cues: [Cue, Cue]; scar: Scar; hot: Hot; light: THREE.PointLight; keys: Key[] }
interface Act extends Beat { /** when its line appears */ from: number; zones: [Zone, Zone]; last: boolean; done?: boolean }

export class Sabers implements Mode {
  readonly id = 'sabers' as const;
  private lanes: Lane[] = []; private sparks!: Sparks; private readonly world = new THREE.Group();
  /** seconds since the first beat of the song; all positions follow from it */
  time = 0; private song = false; private t0 = 0;
  /** seconds per beat */ per = 0.5; private lead = 1.5;
  private explained = false; /** moves whose word has been shown and spoken since the page was opened */ private readonly told = new Set<string>();
  acts: Act[] = []; private todo: { t: number; f: () => void }[] = []; private stop: (() => void) | null = null; private flare = 0; private end: Outcome | null = null; private calls = 0; private drawn = 0; private rise = 0;
  constructor(private readonly g: Game) {}

  init() {
    const { g, world } = this; g.gfx.scene.add(world); this.sparks = new Sparks(world);
    this.lanes = g.sides.map((p) => {
      const c = GLOW[p.i], light = new THREE.PointLight(c, 0, 5.5, 1.7); light.position.set(p.x, 1.4, -1); world.add(light);
      return { blade: new Blade(c, world), second: new Blade(c, world), pole: new Pole(world), cues: [new Cue(c, world, p.x), new Cue(c, world, p.x)], scar: new Scar(c, world, p.s * 3.6), hot: new Hot(c, world, p.x), light, keys: [{ t: 0, p: REST }] };
    });
    // compiled and drawn once behind the loading screen, then hidden
    const last = this.sparks.mesh; last.onAfterRender = () => { if (++this.drawn > 2) { last.onAfterRender = () => {}; if (!this.stop) this.hide(); } };
  }
  private hide() { for (const l of this.lanes) { l.blade.show(false); l.second.show(false); l.pole.root.visible = false; for (const c of l.cues) { c.mesh.visible = false; c.power.value = c.cut.value = 0; } l.scar.mesh.visible = l.hot.mesh.visible = false; l.scar.heat.value = l.hot.power.value = 0; l.light.intensity = 0; l.blade.on = l.blade.goal = l.second.on = l.second.goal = 0; } this.sparks.clear(); }
  enter() {
    const g = this.g; this.time = 0; this.song = false; this.acts = []; this.todo = []; this.flare = 0; this.end = null; this.rise = 0;
    for (const p of g.sides) { const l = this.lanes[p.i], a = p.arm.target; p.rig = 'free'; l.keys = [{ t: 0, p: [p.s * (a.x - p.x), a.y, a.z - 0.36, 0, 0, 1] }, { t: 0.95, p: REST }]; l.blade.show(true); }
    this.stop = g.frame((dt) => this.step(dt));
  }
  leave() { const g = this.g; this.stop?.(); this.stop = null; this.hide(); g.outline = g.warn = g.dark = 0; for (const p of g.sides) { g.show(p, null); p.rig = 'gate'; p.gate.root.visible = true; p.gate.root.userData.up = 2.4; } }

  // ------------------------------------------------------------ rounds
  async round(r: 0 | 1 | 2): Promise<Outcome | void> {
    const g = this.g, song = SONGS[r]; g.mood = 2; g.dark = DIM; g.sound.beat = 0; this.end = null;
    // once per visit, and before the music: from its first beat on the clock belongs to the song
    if (!this.explained) { this.explained = true; g.hud.banner('WATCH THE LINES', 'WHEN FULL, THEY CUT', 'level'); g.sound.play('title'); g.sound.say('Watch the lines. When they are full, they cut.'); await g.wait(2.6); g.hud.banner(); await g.wait(0.2); }
    const music = g.sound.music(song.name), per = (this.per = 60 / music.bpm), score = deal(r), beats = score.map((s) => s.beat * per), over = beats[beats.length - 1]; this.lead = song.lead * per;
    // from here on the clock is the music's
    this.t0 = music.t0; this.song = true; const was = this.time; this.time = g.sound.time() - this.t0;
    this.load(score.map((s, i) => ({ t: beats[i], id: s.id, last: s.last })), SKILL[r], (p) => [{ t: this.time, p: at(this.lanes[p.i].keys, was) }, ...show(p.i, per)], (t) => [{ t: t + 0.5, p: GUARD }, { t: t + 1.1, p: SALUTE, stop: true }, { t: t + 1.7, p: SALUTE, stop: true }, { t: t + 2.5, p: REST }]);
    // the show, in the count-in: one blade, then the other; on the first beat they meet high in the middle, and part
    this.on(per * -2.8, () => this.ignite(0)); this.on(per * -2, () => this.ignite(1)); this.on(0, () => { this.sparks.burst(new THREE.Vector3(0, 2.02, -2.1), 46, 3.2, HOT); this.flare = 1; g.sound.play('zap', 0, 0); g.shake = Math.max(g.shake, 0.4); });
    for (const [k, a] of this.acts.entries()) {
      const w = MOVES[a.id].word, early = Math.min(1.45, k ? a.t - beats[k - 1] - 0.45 : 1.8); if (this.told.has(w) || early < 0.8) continue;
      this.told.add(w); this.on(a.t - early, () => { this.calls++; g.sound.say(w.toLowerCase()); g.sides.forEach((p) => g.hud.call(p.i, 'info', w)); });
    }
    for (const k of [1, 2]) this.on(beats[0] + ((over - beats[0]) * k) / 3 - 0.3, () => g.hud.level(r * 3 + 1 + k, ROUNDS[r]));
    this.on(over + 1.15, () => { for (const l of this.lanes) l.blade.goal = 0; g.sound.play('dark'); });
    while (this.time < over + 1.75 && !this.out()) await g.wait(0.03);
    // the hall's own clock again; after a knock-out the arms let go at once
    this.song = false; g.outline = g.warn = 0; for (const p of g.sides) g.show(p, null); if (this.out()) this.down(); g.quiet(); g.relax(); g.dark = 0; g.mood = r === 2 ? 1.7 : r; return this.end ?? undefined;
  }
  private out() { return !!this.end?.ko; }
  /** one slash after a 3-2-1 that everybody can see */
  async sudden(): Promise<Outcome> {
    const g = this.g, id = hard(), t = this.time + 4.1; this.end = null; this.song = false; this.per = 1; this.lead = 3.35; g.mood = 2; g.dark = DIM;
    this.load([{ t, id, last: true }], undefined, (p) => { const l = this.lanes[p.i]; return [{ t: this.time, p: at(l.keys, this.time) }, { t: this.time + 0.7, p: GUARD, stop: true }]; }, (u) => [{ t: u + 0.6, p: GUARD, stop: true }], { worth: 1, last: true });
    for (const i of [0, 1] as const) if (!this.lanes[i].blade.goal) this.on(this.time + 0.25 + i * 0.2, () => this.ignite(i));
    for (const n of [3, 2, 1]) this.on(t - n, () => { g.hud.tick(n); g.sound.play('count', 3 - n); g.sound.say(String(n)); }); this.on(t - 0.02, () => g.hud.tick(''));
    while (!this.end) await g.wait(0.03); const end = this.end as Outcome; if (end.ko) { this.down(); return end; }
    await g.wait(1.35); g.quiet(); g.relax(); await g.wait(0.45); return end;
  }
  private down() { const g = this.g; this.acts = this.acts.filter((a) => a.t < this.time); this.todo = []; for (const p of g.sides) { const l = this.lanes[p.i], now = at(l.keys, this.time); l.keys = [{ t: this.time, p: now, stop: true }, ...(now[2] > -0.6 ? [{ t: this.time + 0.35, p: [1.86, 1.9, 0.1, 0.12, 0.95, 0.2] as P6 }] : []), { t: this.time + 1.3, p: REST }]; l.blade.goal = l.second.goal = 0; } }
  private ignite(i: 0 | 1) { this.lanes[i].blade.goal = 1; this.g.sound.play('ignite', 0, i ? 0.6 : -0.6); }
  private on(t: number, f: () => void) { this.todo.push({ t, f }); this.todo.sort((a, b) => a.t - b.t); }

  /** plan everything that belongs to a list of slashes */
  private load(list: { t: number; id: MoveId; last: boolean }[], skill: number | undefined, before: (p: Side) => Key[], after: (t: number) => Key[], how: { worth?: number; last?: boolean } | null = null) {
    const g = this.g; this.todo = []; this.acts = list.map((s) => ({ ...s, from: s.t - this.lead, zones: [zoneFor(s.id, -1), zoneFor(s.id, 1)] }));
    for (const p of g.sides) this.lanes[p.i].keys = keysFor(list, p.tall, before(p), after);
    this.acts.forEach((a, k) => {
      const prev = this.acts[k - 1], next = this.acts[k + 1], jump = MOVES[a.id].way === 'jump', from = Math.max(a.from + 0.05, prev ? prev.t + (a.t - prev.t > 1.4 ? 0.45 : 0.07) : -9);
      if (jump) this.on(a.t - 1, () => g.sound.play('charge')); // rises for a second and stops short: jump
      for (const p of g.sides) { const go = () => { const left = a.t - this.time; if (p.out && left > 0.42) this.on(this.time + 0.03, go); else g.dodge(p, a.zones[p.i], left, skill); }; this.on(from, go); }
      this.on(a.t - 0.15, () => { const k = how || this.per < 0.46 ? 2 : this.per < 0.54 ? 1 : 0; g.sound.play('swing', k, -0.5); g.sound.play('swing', k, 0.5); });
      this.on(a.t, () => this.cut(a, how)); if (!next || next.t - a.t > 1.4) this.on(a.t + 0.3, () => g.relax());
    });
  }
  /** the beat: the blades are on their lines */
  private cut(a: Act, how: { worth?: number; last?: boolean } | null) {
    const g = this.g; a.done = true; this.flare = 1; for (const p of g.sides) this.lanes[p.i].scar.lines.set(cutsFor(a.id, p.s), MOVES[a.id].w, p.s * 3.6, 3.1, 1.3); if (a.id !== 'sweep') for (const p of g.sides) this.lanes[p.i].scar.heat.value = 1;
    // a picture that came far too late judges nobody
    if (this.time - a.t > 0.25) { if (how) this.end = { hit: [false, false], ko: false }; return; }
    if (a.id === 'chop' || a.id === 'slant') for (const p of g.sides) this.graze(p, 10);
    g.aside(async () => {
      const end = await g.strike({ zones: a.zones, worth: how ? how.worth : 0.5, freeze: how ? undefined : 0, last: how ? how.last : a.last, then: (p, r, hit) => { if (!hit) return; g.sound.play('zap', 0, p.s * 0.6); this.sparks.burst(new THREE.Vector3(p.x + r.at[0] * p.tall, r.at[1] * p.tall, 0.16), 34, 3.4, SPARK[p.i]); } });
      if (how || end.ko || !this.end) this.end = end; else if (!this.end.ko) this.end = end;
      const n = ++this.calls; if (how) return; await g.wait(0.72); if (n === this.calls) g.quiet();
    });
  }
  private graze(p: Side, n: number) { const b = this.lanes[p.i].blade, v = b.point(1); if (v.y < 0.32) { v.y = 0.02; this.sparks.burst(v, n, 2.6, HOT); } }

  // ------------------------------------------------------------ every picture
  private step(dt: number) {
    const g = this.g, t = (this.time = this.song ? g.sound.time() - this.t0 : this.time + dt); while (this.todo.length && this.todo[0].t <= t) this.todo.shift()!.f();
    this.flare = Math.max(0, this.flare - dt * 4.5); this.rise = Math.min(1, this.rise + dt / 0.7); const tick = performance.now() / 1000, shown = this.acts.find((a) => a.t + (a.done ? 0.11 : 0.3) > t && a.from <= t), near = this.acts.find((a) => a.t > t && a.from <= t);
    g.outline = g.warn = shown && shown.t > t - 0.02 ? 1 : 0;
    // the act whose move the arms are in
    let act: Act | undefined; for (const a of this.acts) if (!act || Math.abs(a.t - t) < Math.abs(act.t - t)) act = a; const rel = act ? t - act.t : -9;
    for (const p of g.sides) {
      const l = this.lanes[p.i], turn = (u: number, out: P6) => this.pose(p, l, u, out), breathe = 0.97 + 0.03 * Math.sin(tick * 23 + p.i * 2);
      if (this.rise < 1) { p.gate.root.visible = true; p.gate.root.position.y = smooth(this.rise) * 3.4; } else p.gate.root.visible = false;
      g.show(p, shown ? shown.zones[p.i] : null);
      l.blade.on += (l.blade.goal - l.blade.on) * (1 - Math.exp(-dt * 13)); if (Math.abs(l.blade.goal - l.blade.on) < 0.004) l.blade.on = l.blade.goal; l.blade.place(t, turn, breathe);
      p.arm.hold(hold.copy(l.blade.wrist).setZ(l.blade.wrist.z + 0.36), l.blade.root.quaternion);
      // second blade: hangs on a pole below the hand and mirrors the first
      const two = act ? arc(act.id, p.tall).twin : null, out = two ? twin(rel) : 0; l.second.on = out > 0.75 ? l.blade.on * smooth((out - 0.75) * 4) : 0; l.second.show(out > 0.01); l.pole.root.visible = out > 0.01;
      if (two && out > 0.01) { l.second.place(t, (u, o) => { turn(u, o); o[1] += two[1] * twin(u - act!.t); o[4] = -o[4]; return o; }, breathe); l.pole.set(l.blade.wrist, l.second.wrist); }
      // lines in the air
      l.cues.forEach((c, k) => { const a = this.acts.find((x, i) => i % 2 === k && x.from <= t && x.t + LINGER > t); c.mesh.visible = !!a; if (!a) return; const left = a.t - t, lead = a.t - a.from; c.lines.set(cutsFor(a.id, p.s), MOVES[a.id].w, p.x, p.tall); c.beats.value = lead / this.per; c.fill.value = Math.min(1, 1 - left / lead); c.power.value = left > 0 ? smooth(Math.min(1, (t - a.from) / 0.18)) * (a === near ? 1 : 0.34) : 0; c.cut.value = left > 0 ? 0 : 1 + left / LINGER; });
      const jump = near && MOVES[near.id].way === 'jump' ? near : null; l.hot.mesh.visible = !!jump; if (jump) { const k = 1 - (jump.t - t) / (jump.t - jump.from); l.hot.fill.value = k; l.hot.power.value = smooth(Math.min(1, (t - jump.from) / 0.2)) * (0.45 + 0.55 * k); }
      l.scar.heat.value *= Math.exp(-dt * 3.4); l.scar.mesh.visible = l.scar.heat.value > 0.01;
      // a low cut draws sparks out of the concrete
      if (act?.id === 'sweep' && rel > -0.1 && rel < 0.1) this.graze(p, 3);
      l.blade.point(0.55, l.light.position); l.light.position.y = Math.max(0.5, l.light.position.y); l.light.position.z += 0.25; l.light.intensity = l.blade.on * breathe * (4.5 + this.flare * 4) * (l.light.position.z > 0.3 ? 0.45 : 1) * Math.min(1, 0.12 + Math.abs(l.light.position.x)); // near the middle red and blue would mix to purple
    }
    this.sparks.step(dt);
  }
  /** wrist and blade of a lane in the world */
  private pose(p: Side, l: Lane, t: number, out: P6): P6 {
    at(l.keys, t, out); let act: Act | undefined; for (const a of this.acts) if (a.id === 'thrust' && Math.abs(a.t - t) < 0.7) act = a; const k = act ? whirl(t - act.t) : 0;
    if (k) { const wide = ((MOVES.thrust.w / 2) * p.tall - 0.07) / (HILT + LONG - 0.35), w = (t - act!.t) * 27, x = Math.cos(w) * wide * k, y = Math.sin(w) * wide * k; out[3] += x; out[4] += y * 0.95; out[5] += x * 0.6; const n = Math.hypot(out[3], out[4], out[5]); out[3] /= n; out[4] /= n; out[5] /= n; }
    else out[1] += Math.sin((t / this.per) * Math.PI) * 0.018;
    out[0] = p.x + p.s * out[0]; out[3] *= p.s; return out;
  }
}
const hold = new THREE.Vector3(), HOT = new THREE.Color(9, 5.2, 1.8), SPARK = [new THREE.Color(3.2, 4.6, 9), new THREE.Color(9, 3.6, 2.2)];
/** ignition: up, across to the middle, a clash on the first beat, then on guard */
const show = (i: number, b: number): Key[] => { const z = -2.12 + i * 0.05, meet: P6 = [0.5, 1.2, z, -0.925, 0.38, 0]; return [{ t: b * -2.7, p: [1.45, 0.98, -2.05, -0.1, 0.99, 0.1] }, { t: b * -1.7, p: SALUTE, stop: true }, { t: b * -0.5, p: [0.62, 1.32, z, -0.72, 0.69, 0] }, { t: 0, p: meet, vi: [-0.2, -0.2, 0, -0.4, -1.4, 0], vo: [0.4, 0.4, 0, 0.5, 1.6, 0] }, { t: b * 0.6, p: [0.62, 1.3, z, -0.8, 0.6, 0] }, { t: b * 2.6, p: GUARD, stop: true }]; };
