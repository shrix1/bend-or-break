/**
 * Cubes: small steel cubes with an X fly out of the depth of the hall and stand as a pattern in front of the players exactly at zero.
 * Above: duck. In the middle: lie down. On the floor: jump. What they build is in cubes/patterns.ts, what they look like in cubes/things.ts.
 */
import * as THREE from 'three/webgpu';
import { type Game, pick, smooth } from '../game.ts';
import { toSegment } from '../judge.ts';
import type { Mode, Outcome, Ruling, Side, Zone } from '../types.ts';
import { barsOf, CELL, cubesOf, landing, LEVELS, mirrorRuns, type Pattern, PATTERNS, PAUSE, type Run, SUDDEN, type Task } from './cubes/patterns.ts';
import { FLYING, GATE_Z, SHELF, STORED, Things } from './cubes/things.ts';

/** metres per second on the way in; edge of a cube in body heights (a little less than the room it takes) */
const SPEED = 4.3, EDGE = 0.138, START = -SHELF.z - 0.25, FALL = 0.42;
interface Cube { slot: number; run: number; /** metres it hangs behind the others at first */ lag: number; /** shelf place it comes from */ cell: number; from: [number, number]; axis: THREE.Vector3; spin: number; seed: number; at: THREE.Vector3; out: boolean; passed: boolean }
interface Wave { p: Side; /** when it is in the players' plane, on the game clock */ t0: number; pattern: Pattern; runs: Run[]; on2: Run[]; on3: Run[]; /** rain: seconds before zero at which each column is down */ land: number[]; cubes: Cube[]; locked: number; /** broken off: everything falls */ dropped: number }
const clamp = (x: number) => Math.max(0, Math.min(1, x)), lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const cellAt = (i: number, k: number): [number, number] => [(i ? 1 : -1) * (SHELF.x + (k % SHELF.wide) * SHELF.gap), SHELF.y + Math.floor(k / SHELF.wide) * SHELF.gap];

export class Cubes implements Mode {
  readonly id = 'cubes' as const;
  private things!: Things; private waves: Wave[] = []; private readonly free: number[] = [];
  /** shelves: 1 = the cube is there, below = on its way back; and how awake it is */
  private readonly shelf = [0, 1].map(() => Array.from({ length: STORED / 2 }, () => ({ here: 1, wake: 0, turn: (Math.random() - 0.5) * 0.16, seed: Math.random() })));
  /** launchers: recoil and its speed, and how far they are in their places */
  private readonly kick = [0, 1].map(() => ({ z: 0, v: 0, up: 0 })); private place = 0; private readonly from = [new THREE.Vector3(), new THREE.Vector3()];
  /** strikes with something on the floor: the moment the launchers count down to, or null */
  private charge: { t0: number; from: number } | null = null;
  private stop: (() => void) | null = null; private song = { t0: 0, bpm: 120 }; private heard = 0; private clicks = 0;
  private readonly q = new THREE.Quaternion(); private readonly roll = new THREE.Quaternion(); private readonly v = new THREE.Vector3();
  constructor(private readonly g: Game) {}

  init() { this.things = new Things(this.g.gfx.scene, this.g.sides); for (let i = FLYING; i-- > 0; ) this.free.push(i); }
  enter() {
    const g = this.g; this.things.show(true); this.place = 0; this.charge = null; this.clearWaves();
    g.sides.forEach((p, i) => { p.rig = 'free'; p.gate.shape([], 0); p.gate.root.visible = false; this.from[i].copy(p.arm.target); Object.assign(this.kick[i], { z: 0, v: 0, up: 0 }); });
    void g.tween(1.1, (k) => (this.place = k)); this.stop = g.frame((dt) => this.step(dt)); this.step(0);
  }
  leave() { const g = this.g; this.stop?.(); this.stop = null; this.clearWaves(); this.things.show(false); for (const p of g.sides) { g.show(p, null); p.rig = 'gate'; p.gate.root.visible = true; } g.hud.double(false); }

  // ------------------------------------------------------------ the course of a round
  async round(r: 0 | 1 | 2): Promise<Outcome | void> {
    const g = this.g; this.song = g.sound.music('cubes');
    for (const [k, v] of LEVELS.slice(r * 3, r * 3 + 3).entries()) {
      await g.levelTitle(r * 3 + k + 1, r, v.name, v.short);
      for (const [n, task] of v.tasks.entries()) {
        const end = r === 2 && k === 2 && n === v.tasks.length - 1;
        if (end) { g.hud.double(true); g.hud.banner('LAST STRIKE', 'COUNTS DOUBLE', 'level'); g.sound.play('title'); g.sound.say('Last strike'); await g.wait(1.7); g.hud.banner(); await g.wait(0.2); }
        const o = await this.attack(task, { worth: end ? 2 : 1, last: k === 2 }); if (o.ko) return o;
      }
    }
  }
  /** no song here: the machine beats once a second */
  sudden() { this.song = { t0: this.g.sound.time() + 0.7, bpm: 120 }; return this.attack({ any: SUDDEN }, { last: true }); }

  /** one strike, or two waves right behind each other */
  private async attack(task: Task, o: { worth?: number; last?: boolean }): Promise<Outcome> {
    const g = this.g, beat = this.count(), list = [task.any, ...(task.then ? [task.then] : [])].map((ids) => PATTERNS[pick(ids)]);
    // one count more to get down to the floor
    await this.onBeat(); const lead = (list[0].way === 'flat' ? 1.7 : 0.7) * beat, t0 = g.clock + lead + 3 * beat, zeros = list.map((_, k) => t0 + k * PAUSE * beat);
    const waves = list.map((v, k) => g.sides.map((p) => this.send(p, v, zeros[k], beat)));
    let now = 0; const show = g.frame(() => { for (const p of g.sides) { const w = waves[now][p.i]; g.show(p, this.zone(w)); } });
    try {
      g.outline = g.warn = 1; g.sound.play('shape'); let end: Outcome = { hit: [false, false], ko: false };
      for (const [k, v] of list.entries()) {
        now = k; const zero = zeros[k], final = waves[k].map((w): Zone => ({ bars: barsOf(w.runs), jump: v.jump })); if (k) { g.outline = g.warn = 1; g.relax(); }
        if (v.jump && v.move !== 'drop') this.charge = { t0: zero, from: k ? 2 : 3 };
        // a row that will fall is dodged where it is, until it falls
        g.sides.forEach((p, i) => g.dodge(p, v.move === 'drop' ? { bars: barsOf(waves[k][i].on2) } : final[i], zero - g.clock));
        for (let n = k ? 2 : 3; n > 0; n--) {
          await this.until(zero - n * beat); g.hud.tick(n); g.sound.play('count', 3 - n); g.sound.say(String(n)); if (n === 3) g.sound.play('rush');
          if (n > 1) continue;
          if (v.move === 'drop') { this.charge = { t0: zero, from: 1 }; g.sides.forEach((p, i) => g.dodge(p, final[i], beat, 0.86)); }
          if (v.jump) { g.sound.play('charge'); g.sound.say('Jump'); for (const p of g.sides) g.hud.call(p.i, 'info', 'JUMP'); } else { await this.until(zero - 0.9); g.sound.play('rush'); }
          await this.until(zero - 0.3); g.sound.play('wind');
        }
        await this.until(zero); g.hud.tick(''); g.outline = 0; g.sound.play('strike'); for (const w of waves[k]) w.t0 = g.clock;
        end = await g.strike({ zones: [final[0], final[1]], worth: o.worth, last: o.last && k === list.length - 1, freeze: 0.34, then: (p, r, hit) => this.after(waves[k][p.i], r, hit) });
        // an empty lane after the last wave: from here on the camera measures people again
        if (k === list.length - 1) { show(); for (const p of g.sides) g.show(p, null); }
        g.outline = g.warn = 0; this.charge = null; if (end.ko) { for (const w of this.waves) w.dropped = g.clock; g.hud.double(false); return end; }
        if (k < list.length - 1) g.aside(async () => { await g.wait(1); g.quiet(); });
      }
      await g.wait(1.2); g.relax(); g.quiet(); g.hud.double(false); await g.wait(0.45); return end;
    } finally { show(); this.charge = null; }
  }
  /** seconds from one figure to the next: two beats of the song */
  private count() { const s = 120 / this.song.bpm; return s > 0.88 && s < 1.2 ? s : 1; }
  private async onBeat() { const b = 60 / this.song.bpm, t = (((this.song.t0 - this.g.sound.time() - 0.7 * this.count()) % b) + b) % b; await this.g.wait(t); }
  private until(t: number) { return this.g.wait(Math.max(0, t - this.g.clock)); }

  // ------------------------------------------------------------ waves
  private send(p: Side, pattern: Pattern, t0: number, beat: number): Wave {
    const turn = (r: Run[]) => (p.s < 0 ? mirrorRuns(r) : r), runs = turn(pattern.runs), on2 = turn(pattern.on2 ?? pattern.runs), on3 = turn(pattern.on3 ?? pattern.on2 ?? pattern.runs), rain = pattern.move === 'rain', n = runs.length;
    const land = runs.map((_, i) => (rain ? landing(i, n) * beat : 9)), cells = this.shelf[p.i].map((c, i) => [c.here === 1 && !c.wake ? Math.random() : 9, i]).sort((a, b) => a[0] - b[0]), all = cubesOf(runs), way = Math.random() < 0.5 ? -1 : 1; let used = 0;
    const cubes = runs.flatMap((r, k) => Array.from({ length: cubesOf([r]).length }, (): Cube => {
      const i = used++, [x, y] = all[i], cell = rain ? -1 : cells[i][1], wave = clamp(0.5 + way * x * 0.8 + (y - 0.6) * 0.25), a = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, (Math.random() - 0.5) * 0.4).normalize(); if (cell >= 0) this.shelf[p.i][cell].wake = 0.01;
      return { slot: this.free.pop()!, run: k, lag: rain ? 0 : wave * 2.7 + Math.random() * 0.7, cell, from: cell >= 0 ? cellAt(p.i, cell) : [0, 0], axis: a, spin: (Math.random() < 0.5 ? -1 : 1) * (4 + Math.random() * 4), seed: Math.random(), at: new THREE.Vector3(0, -9, 0), out: false, passed: false };
    }));
    const w: Wave = { p, t0, pattern, runs, on2, on3, land, cubes, locked: 0, dropped: 0 }; this.waves.push(w); return w;
  }
  private clearWaves() { for (const w of this.waves) for (const c of w.cubes) { this.things.hide(c.slot); this.free.push(c.slot); } this.waves = []; for (const s of this.shelf) for (const c of s) { c.here = 1; c.wake = 0; } }
  /** where the pattern stands `s` seconds before zero */
  private runsAt(w: Wave, s: number): Run[] {
    const { move } = w.pattern, b = this.count();
    if (move === 'shrink') { const k = clamp((3 * b - s) / 0.3), j = clamp((2 * b - s) / 0.3), a = smooth(k), c = smooth(j); return s > 3 * b ? w.on3 : w.runs.map((r, i) => ({ ...r, x: lerp(lerp(w.on3[i].x, w.on2[i].x, a), r.x, c), y: lerp(lerp(w.on3[i].y, w.on2[i].y, a), r.y, c) })); }
    if (move === 'drop') { const t = clamp((b - s) / FALL); return t <= 0 ? w.on2 : w.runs.map((r, i) => ({ ...r, y: lerp(w.on2[i].y, r.y, t * t) })); }
    return w.runs;
  }
  /** what the lane has to dodge right now: always the place of the cubes themselves */
  private zone(w: Wave): Zone {
    const s = w.t0 - this.g.clock; let runs = this.runsAt(w, s); if (w.pattern.move === 'rain') runs = runs.filter((_, i) => s < w.land[i] + 0.3);
    return { bars: barsOf(runs), jump: w.pattern.jump && runs.every((r) => r.y < CELL) };
  }
  /** the verdict is in: whatever touched the body breaks on it. With people it may come late, when the cubes are already on their way out: they break where the body is. */
  private after(w: Wave, r: Ruling, hit: boolean) {
    if (!hit) return; const { p } = w, body = p.person ? [] : p.dummy.outline(this.g.gfx.camera.position), near = w.cubes.map((c) => { const x = (c.at.x - p.x) / p.tall, y = c.at.y / p.tall; return { c, d: Math.min(Math.hypot(x - r.at[0], y - r.at[1]) - 0.1, ...body.map((b) => toSegment(x, y, b.a[0], b.a[1], b.b[0], b.b[1]) - b.r)) }; }).sort((a, b) => a.d - b.d);
    near.filter((n, i) => (i < 1 && n.d < 0.25) || (i < 7 && n.d < CELL * 0.45)).forEach(({ c }, i) => { if (!c.out) { c.out = true; this.things.hide(c.slot); } this.things.shatter(c.at.x, c.at.y, Math.min(0.1, c.at.z), EDGE * p.tall, p.x + r.at[0] * p.tall * 0.5, p.tall * 0.45, i < 4 ? 20 : 12); }); this.g.sound.play('shatter', 0, p.s * 0.6);
  }

  // ------------------------------------------------------------ every picture
  private step(dt: number) {
    const g = this.g, t = this.things, beat = this.count(); t.heat.value = g.hall.mood.heat; this.heard = Math.max(0, this.heard - dt);
    for (const w of [...this.waves]) if (!this.move(w, dt)) { for (const c of w.cubes) { t.hide(c.slot); this.free.push(c.slot); } this.waves.splice(this.waves.indexOf(w), 1); }
    // shelves: a cube wakes up, leaves, and later another one takes its place
    this.shelf.forEach((s, i) => s.forEach((c, k) => {
      if (c.here < 1) c.here = Math.min(1, c.here + dt * 0.5); if (c.wake && c.here === 1) c.wake = Math.min(1, c.wake + dt * 2.4); const [x, y] = cellAt(i, k), k2 = smooth(clamp(c.here * 4 - 3)), slot = FLYING + (i * STORED) / 2 + k;
      if (c.here <= 0.75) { t.hide(slot); return; } this.q.setFromAxisAngle(this.v.set(0, 1, 0), c.turn); t.put(slot, x, y, SHELF.z - (1 - k2) * 0.4, this.q, 0.27 * (0.4 + 0.6 * k2), c.seed, 0.02 + c.wake * 1.2, 0, 0, 0, 0.62 * (1 - c.wake));
    }));
    // launchers: recoil on a spring; before a jump they stamp the count into the floor
    g.sides.forEach((p, i) => {
      const k = this.kick[i], gate = t.gates[i], pulse = t.pulses[i], top = 1.33 * p.tall, c = this.charge; k.v += (-k.z * 190 - k.v * 15) * dt; k.z += k.v * dt; gate.glow.value += (0.12 - gate.glow.value) * (1 - Math.exp(-dt * 7));
      let up = 0, on = 0; if (c) { const s = (c.t0 - g.clock) / beat; if (s < c.from + 0.9 && s > 0) { const f = s % 1, low = s < c.from; up = 0.5 * (f < 0.2 ? 1 - (1 - f / 0.2) ** 2 : 1 - smooth((f - 0.2) / 0.8)); if (low) { on = 0.75 + 0.45 * (1 - s / 3); pulse.at.value = 1 - f; } } else if (s <= 0) { on = 1.3; pulse.at.value = 1; } }
      if (k.up > 0.12 && up < 0.05 && c) { g.shake = Math.max(g.shake, 0.4); g.sound.play('plate', 0, p.s * 0.5); gate.glow.value = 1; for (const s of [-1, 1]) t.sparks(p.x + s * 0.65 * p.tall, GATE_Z + 0.4, 5, 0.5); } if (up > 0.05 || !c) k.up = up; else k.up = Math.min(k.up, up);
      pulse.on.value += (on - pulse.on.value) * (1 - Math.exp(-dt * (on ? 14 : 6)));
      const e = smooth(this.place), y = up + (1 - e) * 4.6; gate.root.position.set(p.x, y, GATE_Z + k.z); this.v.set(p.x, top + 0.05 + up, GATE_Z + k.z - 0.24).lerp(this.from[i], 1 - e); p.arm.hold(this.v);
    });
    t.step(dt);
  }
  /** one wave, one picture further. False when nothing of it is left. */
  private move(w: Wave, dt: number): boolean {
    const g = this.g, t = this.things, { p } = w, s = w.t0 - g.clock, h = p.tall, places = cubesOf(this.runsAt(w, s)), rain = w.pattern.move === 'rain', near = clamp(1 - s / 3.4), beat = this.count(), tick = s > 0 && s < 3 * beat ? Math.exp(-(1 - ((s / beat) % 1)) * 7) : 0; let alive = false, over = 0;
    // after zero they rush on past the camera
    const past = -s, gone = past > 0 ? 3.4 * past + 17 * past * past : 0, fallen = w.dropped ? g.clock - w.dropped : 0;
    w.cubes.forEach((c, i) => {
      if (c.out) return; const [x, y, a] = places[i], fx = p.x + x * h, fy = y * h;
      if (fallen) { // broken off: they drop where they are
        const v = c.at; if (v.y < -5 || fallen > 2.2) { t.hide(c.slot); return; } alive = true; v.y = Math.max(EDGE * h * 0.5, v.y - fallen * 9.8 * dt); this.q.setFromAxisAngle(c.axis, Math.min(fallen, 0.6) * c.spin * 0.4); t.put(c.slot, v.x, v.y, v.z, this.q, EDGE * h * clamp((2.2 - fallen) * 3), c.seed, 0.5 * clamp(1 - fallen)); return;
      }
      const deep = SPEED * s + c.lag * smooth(clamp((s - 0.8) / 1.7)); let X = fx, Y = fy, z = -deep, settle = clamp((s - 0.6) / 2.6), size = EDGE * h;
      if (s <= 0) { z = gone; if (z > 5.3) { t.hide(c.slot); c.out = true; return; } }
      else if (rain) { const d = s - w.land[c.run] + (i % 8) * 0.012; if (d > 0) Y += 15 * d * d; settle = 0; if (Y > 7) { alive = true; t.hide(c.slot); return; } if (deep > 13.6) { alive = true; t.hide(c.slot); return; } }
      else {
        if (deep > START) { alive = true; t.hide(c.slot); return; } const cell = this.shelf[p.i][c.cell]; if (cell.here === 1 && cell.wake) { cell.here = -0.6; cell.wake = 0; }
        // out of the shelf, in a high arc over the wall of steel, down through the launcher
        const u = clamp((deep + GATE_Z) / (START + GATE_Z)), b = smooth(u); X = lerp(fx, c.from[0], b); Y = lerp(fy, c.from[1], b) + 1.5 * 6.75 * u * u * (1 - u); size *= 1 + 0.1 * u;
      }
      alive = true; c.at.set(X, Y, z); if (!c.passed && s > 0 && deep < -GATE_Z) { c.passed = true; over++; }
      this.q.setFromAxisAngle(c.axis, c.spin * settle ** 1.5); this.roll.setFromAxisAngle(this.v.set(0, 0, 1), a); this.q.multiply(this.roll);
      const shine = s > 0 ? clamp((s - 0.25) * 2) * (0.3 + 0.35 * near) : clamp(z * 0.5) * 0.7; t.put(c.slot, X, Y, z, this.q, size, c.seed, 0.12 + 0.88 * near ** 1.7, s > 0 ? tick * 0.3 * near : 0, s > 0 ? 1.5 : Math.min(2.4, z), shine);
    });
    // through the launcher: its lamps answer. Then every run clicks into its place.
    if (over) { const k = this.kick[p.i]; k.v -= Math.min(1.2, over * 0.22); t.gates[p.i].glow.value = 1; }
    if (rain) { w.land.forEach((l, i) => { if (s < l && s > 0 && w.locked === i) { w.locked++; g.shake = Math.max(g.shake, 0.32); this.click(i, p, true); t.sparks(p.x + w.runs[i].x * h, -SPEED * l, 5); } }); }
    else if (s > 0) { const k = Math.min(w.runs.length, Math.floor(clamp((1.45 - s) / 0.7) * (w.runs.length + 0.99))); if (k > w.locked) { w.locked = k; this.click(k, p); } }
    if (w.pattern.move === 'drop' && s > 0 && s < beat - FALL && w.locked < 99) { w.locked = 99; g.shake = Math.max(g.shake, 0.5); this.click(0, p, true); t.sparks(p.x, -SPEED * s, 12, 1.6 * h * 0.6); }
    return alive;
  }
  private click(k: number, p: Side, heavy = false) { if (heavy) this.g.sound.play('plate', 0, p.s * 0.5); if (this.heard > 0) return; this.heard = 0.05; this.g.sound.play('cube', Math.min(10, k), p.s * 0.4); }
}
