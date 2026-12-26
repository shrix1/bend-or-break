/** One hall, two lanes, and the run of a match. In this plan the players are dummies; in the game they are the people in front of the camera. */
import * as THREE from 'three/webgpu';
import { Mover, POSES, mirror, pack, parts, solve, unpack, type Pose } from './body.ts';
import { type Bar, flip, rule } from './judge.ts';
import { LEVELS, SHAPES, type Shape, type ShapeId } from './course.ts';
import { Dummy } from './dummy.ts'; import { Frame, GATE } from './frame.ts'; import { Robot } from './robot.ts'; import { Lane } from './steel.ts';
import { Gfx } from './gfx.ts'; import { Hall, LANE } from './hall.ts'; import { plate } from './plate.ts';
import { FULL, Hud, LOGO } from './hud.ts'; import { Sound } from './sound.ts';

export { RULES }; import { RULES } from './match-rules.ts';
export const COLOURS: [number, number] = [0xe23a22, 0x1f5fe0];
const ROUND = ['EASY', 'MEDIUM', 'HARD'], REST = -2.35;
class Left extends Error {}
const mix = (a: Pose, b: Pose, k: number): Pose => { const x = pack(a), y = pack(b); return unpack(x.map((v, i) => v + (y[i] - v) * k)); };
const smooth = (t: number) => t * t * (3 - 2 * t);
const pick = <X>(a: readonly X[]): X => a[Math.floor(Math.random() * a.length)];
export const KEYS: Record<string, [number, 'left' | 'right' | 'down' | 'up']> = { KeyA: [0, 'left'], KeyD: [0, 'right'], KeyS: [0, 'down'], KeyW: [0, 'up'], ArrowLeft: [1, 'left'], ArrowRight: [1, 'right'], ArrowDown: [1, 'down'], ArrowUp: [1, 'up'] };

interface Side { i: number; s: 1 | -1; x: number; tall: number; lane: Lane; body: Dummy; move: Mover; gate: Frame; arm: Robot; z: number; y: number; pts: number; hits: number; clean: number; live: number; keys: Set<string>; shape: Shape; bars: Bar[]; out: boolean; swing: number; lift: number; up: number; dim: boolean }

export class Match {
  readonly gfx = new Gfx(); hall!: Hall; hud!: Hud; readonly sound = new Sound(); readonly sides: Side[] = [];
  private run = 0; private clock = 0; private waits: { at: number; run: number; ok: () => void; no: (e: Error) => void }[] = []; private jobs: { run: number; step: (dt: number) => boolean }[] = [];
  private won: number[][] = [[], []]; private shake = 0; private mood = 0; private moodTo = 0; private push = 0; private pushTo = 0; private lookX = 0; private lookTo = 0; private hold = 0; private slow = 1; private readonly plates = new THREE.Group(); private hung = 0; private guideTo = 0; private warnTo = 0; private dark = 0; private darkTo = 0;
  solo = false; screen = 'start'; private until = 9; private wish: ShapeId | null = null; private last: [boolean, boolean] = [false, false]; onScreen: (s: string, level: number) => void = () => {}; private level = 0;
  readonly shots: { side: number; svg: string; what: string }[] = [];

  async init(canvas: HTMLCanvasElement, host: HTMLElement, webgl = false) {
    await this.gfx.init(canvas, webgl);
    const { scene, camera } = this.gfx; this.hall = new Hall(scene, COLOURS); this.hall.environment(this.gfx.renderer); this.hall.set(0); this.hud = new Hud(host); scene.add(this.plates);
    ([-1, 1] as const).forEach((s, i) => {
      const tall = i ? 1.7 : 1.8, lane = new Lane(), x = s * LANE, body = new Dummy(tall, COLOURS[i], String(i + 1), lane), gate = new Frame(tall, lane), arm = new Robot(i ? 'BREAK' : 'BEND');
      body.root.position.x = x; gate.guide.position.x = x; arm.root.position.set(s * 3.3, 0, -3.1); scene.add(body.root, gate.root, gate.guide, arm.root);
      this.sides.push({ i, s, x, tall, lane, body, move: new Mover(), gate, arm, z: REST, y: 0, pts: RULES.start, hits: 0, clean: 0, live: -99, keys: new Set(), shape: SHAPES.x, bars: [], out: false, swing: 0, lift: 0, up: 0, dim: false });
    });
    this.reset(); camera.position.set(0, 1.3, 5.75); this.step(0.016);
  }
  // ------------------------------------------------------------ time
  private wait(s: number) { const run = this.run; return new Promise<void>((ok, no) => this.waits.push({ at: this.clock + s, run, ok, no })); }
  private tween(s: number, f: (k: number) => void, ease = smooth) { const run = this.run; let t = 0; return new Promise<void>((ok) => { this.jobs.push({ run, step: (dt) => { t = Math.min(1, t + dt / s); f(ease(t)); if (t >= 1) ok(); return t >= 1; } }); }); }
  /** show one screen of the game */
  async go(screen: string, level = 0, until = 9) {
    this.until = until; this.wish = null;
    this.run++; for (const w of this.waits.splice(0)) if (w.run !== this.run) w.no(new Left()); this.jobs.length = 0; for (const o of this.plates.children) (o.userData.land as () => void)?.();
    this.screen = screen; this.level = level; this.onScreen(screen, level);
    this.hud.extra(); this.hud.banner(); this.hud.double(false); this.hud.tick(''); this.hud.call(0, ''); this.hud.call(1, ''); this.slow = 1; this.hold = 0; this.darkTo = 0; this.guideTo = this.warnTo = 0; this.pushTo = 0; this.lookTo = 0; this.sound.beat = 0;
    for (const p of this.sides) { p.out = false; p.dim = false; p.lift = 0; p.move.to(POSES.ready); p.body.struck.value = 0; void this.tween(0.5, ((z, y) => (k: number) => { p.z = z + (REST - z) * k; p.y = y * (1 - k); })(p.z, p.y)); }
    try { await ({ start: () => this.start(), step: () => this.stepIn(), fight: () => this.fight(level), pick: () => this.fight(level, true), ko: () => this.knockout(), result: () => this.result(), any: () => this.practice() } as Record<string, () => Promise<void>>)[screen](); } catch (e) { if (!(e instanceof Left)) throw e; }
  }
  private reset() { this.sides.forEach((p) => { p.pts = RULES.start; this.hud.points(p.i, p.pts, true); }); this.won = [[], []]; this.hud.lamps(this.won); }
  private clearWall() { this.plates.clear(); this.hung = 0; this.shots.length = 0; }
  /** lamps: easy and medium one each, hard two; 3 stands for sudden death */
  private score(i: number) { return this.won[i].reduce((n, r) => n + (r === 2 ? 2 : 1), 0); }
  private bars(p: Side, b: Bar[]) { return p.s < 0 ? flip(b) : b; }
  private wayOf(p: Side, s: Shape): Pose { const q = POSES[s.way]; return s.way.endsWith('Left') && p.s > 0 ? mirror(q) : q; }

  // ------------------------------------------------------------ screens
  private async start() {
    this.hud.board(false); this.moodTo = 0; this.clearWall(); this.reset(); this.sides.forEach((p) => { p.gate.shape(this.bars(p, SHAPES.x.bars), 0.6); p.move.to(POSES.stand); }); 
    this.hud.extra(LOGO + this.hud.menu(this.solo), 'title live'); this.sound.play('title'); 
    await this.wait(9); void this.go('step', 0, 9);
  }
  private async stepIn() {
    this.hud.board(false); this.moodTo = 0; this.reset(); this.clearWall();
    const who = this.solo ? [this.sides[0]] : this.sides, ghosts = (c = '') => who.map((p) => this.hud.ghost(p.i, c)).join('');
    who.forEach((p) => { { const q = POSES.stand, d = p.s * 1.15, at = (v: [number, number, number]): [number, number, number] => [v[0] + d, v[1], v[2]]; p.move.set({ ...q, px: d, hl: at(q.hl), hr: at(q.hr), fl: at(q.fl), fr: at(q.fr) }); } p.move.to(POSES.stand, 3.2, 1); });
    this.hud.extra(ghosts() + '<div class="say">STEP INTO YOUR OUTLINE</div>', 'join');
    await this.wait(2.1); this.hud.extra(ghosts('in') + '<div class="say">STAND STILL</div>', 'join'); for (const p of who) this.sound.play('pick', 0, p.s * 0.5);
    await this.wait(1.7); this.hud.extra('<div class="say">HAND UP TO START</div>', 'join');
    await this.wait(0.7); this.sides[0].move.to(POSES.handUp); await this.wait(0.5); if (!this.solo) this.sides[1].move.to(mirror(POSES.handUp)); this.sound.play('clear'); await this.wait(1.4);
    if (this.level < 0) void this.go('any'); else void this.go('fight', this.level, this.until);
  }
  private async title(l: number) {
    const v = LEVELS[l]; this.hud.level(l + 1, ROUND[v.round]); this.moodTo = v.round; this.sound.beat = 0;
    if (l % 3 === 0) { if (l) this.sides.forEach((p) => { p.pts = RULES.start; this.hud.points(p.i, p.pts); }); this.hud.banner(v.round === 2 ? 'FINAL ROUND' : `ROUND ${v.round + 1}`, ROUND[v.round], 'round'); this.sound.play('title'); await this.wait(1.7); this.hud.banner(); await this.wait(0.25); }
    this.hud.banner(v.name.toUpperCase(), v.short, 'level'); this.sound.play('title'); await this.wait(2.1); this.hud.banner(); this.sound.beat = v.round + 1; await this.wait(0.2);
  }
  /** all shapes on the wall: choose one and it comes at you, as often as you like */
  private async practice() {
    this.hud.board(false); this.reset(); this.clearWall(); const ids = Object.keys(SHAPES) as ShapeId[];
    for (;;) {
      this.moodTo = 0; this.wish = null; this.hud.wall(ids.map((id) => [id, SHAPES[id].bars, this.wayOf(this.sides[1], SHAPES[id]), SHAPES[id].name])); this.sound.play('pick');
      for (let t = 0; t < 7 && !this.wish; t += 0.05) await this.wait(0.05);
      const id: ShapeId = this.wish ?? pick(ids); this.hud.taken(id); this.sound.play('pick', 1); await this.wait(0.55); this.hud.extra(); this.moodTo = ['drop', 'mill', 'door', 'slide', 'corner'].includes(id) ? 1 : ['lowx', 'cage', 'blade', 'cupboard'].includes(id) ? 2 : 0; await this.wait(0.3);
      this.sides.forEach((p) => (p.pts = RULES.start)); await this.strike([id, id], 0, false);
    }
  }
  choose3(id: string) { this.wish = id as ShapeId; }
  private async fight(from: number, pickFirst = false) {
    this.reset(); if (!from) this.clearWall(); this.hud.board(true);
    for (let l = from; l < this.until; l++) {
      this.level = l; this.onScreen(pickFirst ? 'pick' : 'fight', l); const v = LEVELS[l];
      if (!pickFirst) await this.title(l); else { this.hud.level(l + 1, ROUND[v.round]); this.moodTo = v.round; await this.wait(0.7); }
      for (let n = pickFirst ? 2 : 0; n < 3; n++) {
        let ids: [ShapeId, ShapeId] = [v.strikes[n], v.strikes[n]];
        if (v.trick === 'copy') ids = [v.strikes[n], v.strikes[(n + 1) % 3]];
        if (n === 2 && l === 8) { this.hud.double(true); this.hud.banner('LAST STRIKE', 'COUNTS DOUBLE', 'level'); this.sound.play('title'); await this.wait(1.7); this.hud.banner(); await this.wait(0.2); } else if (n === 2) ids = await this.choose(l);
        if (await this.strike(ids, l, n === 2)) break;
        if (v.trick === 'double' && n < 2) { n++; if (await this.strike([v.strikes[n], v.strikes[n]], l, n === 2, true)) break; }
      }
      pickFirst = false; if (this.screen === 'pick') { this.screen = 'fight'; }
      if (l % 3 === 2) {
        const [a, b] = this.sides, w = a.pts === b.pts ? [0, 1] : a.pts > b.pts ? [0] : [1];
        for (const i of w) { this.won[i].push(v.round); this.sides[i].move.to(POSES.cheer); this.hud.call(i, 'info', 'ROUND'); } this.hud.lamps(this.won); this.sound.play('win'); await this.wait(1.9); for (const i of w) { this.hud.call(i, ''); this.sides[i].move.to(POSES.ready); }
      }
    }
    if (this.score(0) === this.score(1)) await this.suddenDeath();
    void this.go('result');
  }
  /** equal at the end: one strike at a time, until only one of the two is hit */
  private async suddenDeath() {
    this.moodTo = 2; this.sound.beat = 0; this.hud.banner('SUDDEN DEATH', 'Until only one of you is hit', 'round'); this.sound.play('ko'); await this.wait(2.2); this.hud.banner(); this.sound.beat = 3;
    for (let n = 0; n < 6; n++) { this.sides.forEach((p) => { p.pts = Math.max(p.pts, 60); }); const id = pick(['lowx', 'cage', 'blade', 'cupboard', 'door'] as ShapeId[]); await this.strike([id, id], 6, false, false, true); const [a, b] = this.last; if (a !== b) { this.won[a ? 1 : 0].push(3); return; } }
  }
  /** each player picks what the other one gets */
  private async choose(l: number): Promise<[ShapeId, ShapeId]> {
    const v = LEVELS[l], pool = [...new Set(LEVELS.filter((x) => x.round === v.round).flatMap((x) => x.strikes))].filter((x) => x !== v.strikes[2] && SHAPES[x].move !== SHAPES[v.strikes[2]].move), two: [ShapeId, ShapeId] = [v.strikes[2], pick(pool)];
    this.hud.double(true); this.hud.banner('PICK FOR YOUR RIVAL', '', 'top'); this.sound.play('pick');
    this.hud.cards([1, -1].map((s) => two.map((id) => [s < 0 ? flip(SHAPES[id].bars) : SHAPES[id].bars, null, SHAPES[id].name] as [Bar[], Pose | null, string])));
    const got = this.sides.map(() => (Math.random() < 0.5 ? 0 : 1)); await this.wait(0.7);
    const fly = await Promise.all(this.sides.map(async (p, i) => { await this.wait(i ? 0.55 : 0.15); let t = 0; if (this.manual(p)) { while (t < 2.6 && !(p.keys.has('left') || p.keys.has('right'))) { await this.wait(0.05); t += 0.05; } if (p.keys.has('left')) got[i] = 0; if (p.keys.has('right')) got[i] = 1; } p.move.to(got[i] ? mirror(POSES.handUp) : POSES.handUp); const f = this.hud.chosen(i, got[i]); await this.wait(0.75); this.sound.play('pick', 1, p.s * 0.6); return f; }));
    fly.forEach((f) => f()); await this.wait(0.65); this.hud.extra(); this.hud.banner(); this.sides.forEach((p) => p.move.to(POSES.ready));
    return [two[got[1]], two[got[0]]];
  }
  private manual(p: Side) { return this.clock - p.live < 9 && !(this.solo && p.i === 1); }
  key(code: string, down: boolean) { const k = KEYS[code]; if (!k) return false; const p = this.sides[k[0]]; if (!p) return false; if (down) p.keys.add(k[1]); else p.keys.delete(k[1]); p.live = this.clock; if (!p.out) this.steer(p); return true; }
  release() { for (const p of this.sides) p.keys.clear(); }
  /** one player plays against the dummy on the right */
  players(solo: boolean) { this.solo = solo; this.sides[1].body.tint(solo ? 0x8f9396 : COLOURS[1]); this.hud.names(solo ? ['YOU', 'DUMMY'] : ['', '']); }
  private steer(p: Side) {
    const has = (k: string) => p.keys.has(k), s = p.shape; let pose: Pose = POSES.ready; const side = has('left') ? -1 : has('right') ? 1 : 0, turn = (q: Pose) => (side > 0 ? mirror(q) : q);
    if (has('down') && side) pose = turn(POSES.lowLeft); else if (has('down')) pose = s.way === 'duck' ? POSES.duck : POSES.squat; else if (side) pose = turn(s.way === 'leanLeft' ? POSES.leanLeft : POSES.stepLeft); else if (has('up')) pose = POSES.thin;
    p.move.to(pose, 15, 0.8);
  }
  /** one obstacle for both players. True = somebody was knocked out */
  private async strike(ids: [ShapeId, ShapeId], l: number, picked: boolean, second = false, plain = false): Promise<boolean> {
    const v = plain ? { ...LEVELS[l], trick: undefined } : LEVELS[l], liar = v.trick === 'liar';
    for (const p of this.sides) {
      p.shape = SHAPES[ids[p.i]] as Shape; p.bars = this.bars(p, p.shape.bars); p.swing = 0; if (!this.manual(p)) p.move.to(POSES.ready); else this.steer(p);
      const decoy = liar ? (SHAPES[v.round === 1 ? (p.shape.move === 'duck' ? 'post' : 'beam') : p.shape.move === 'thin' ? 'lowx' : 'cage'] as Shape) : p.shape;
      p.gate.shape(this.bars(p, liar ? decoy.bars : second ? p.shape.bars : (p.shape.on3 ?? p.shape.bars)), second ? 0.28 : 0.45);
      if (!this.manual(p)) void this.act(p, liar || second);
    }
    this.sound.play('shape'); this.guideTo = 1; this.warnTo = 1; for (const p of this.sides) p.dim = true;
    await this.wait(second ? 0.34 : 0.62);
    for (let n = second ? 2 : 3; n > 0; n--) {
      this.hud.tick(n); this.sound.play('count', 3 - n);
      for (const p of this.sides) { const to = n === 2 ? p.shape.bars : n === 3 && !liar ? (p.shape.on2 ?? null) : null; if (to && (liar || p.shape.on2)) p.gate.shape(this.bars(p, to), 0.24); const z = p.z; void this.tween(0.16, (k) => (p.z = z + 0.36 * k)); }
      if (n === 1 && v.trick === 'dark') { await this.wait(0.16); this.darkTo = 1; this.guideTo = this.warnTo = 0; this.sound.play('dark'); await this.wait(0.54); } else await this.wait(0.7);
      if (n === 1) { for (const p of this.sides) p.dim = false; this.sound.play('wind'); for (const p of this.sides) { const z = p.z; void this.tween(0.24, (k) => (p.z = z - 0.55 * k)); } }
      await this.wait(0.3);
    }
    // zero
    this.hud.tick(''); this.darkTo = 0; if (v.trick === 'dark') this.dark = 0.25;
    await Promise.all(this.sides.map((p) => { const z = p.z; return this.tween(0.085, (k) => (p.z = z * (1 - k)), (t) => t * t); }));
    this.sound.play('strike'); this.shake = 1;
    const eye = this.gfx.camera.position, calls = this.sides.map((p) => { const body = p.body.outline(eye); return { p, body, r: rule(body, p.bars, RULES.forgive) }; }).map((c) => ({ ...c, hit: c.r.share > RULES.least })); this.last = [calls[0].hit, calls[1].hit];
    this.hold = 0.36; await this.wait(0.02); let ko = false;
    for (const { p, body, r, hit } of calls) {
      const worth = picked ? 2 : 1, last = l % 3 === 2;
      if (hit) { p.hits++; p.pts = Math.max(last ? 0 : RULES.floor, p.pts - RULES.hit * worth); this.hud.call(p.i, 'hit', `&minus;${RULES.hit * worth}`, r.part.replace(/^(Left|Right) /, '').toUpperCase()); p.body.struck.value = 1; void this.tween(0.5, (k) => (p.body.struck.value = 1 - k)); void this.fall(p); void this.hang(p, body, r.at); this.sound.play('hit', 0, p.s * 0.6); ko ||= p.pts === 0; }
      else { p.clean++; p.pts = Math.min(FULL, p.pts + RULES.clear * worth); this.hud.call(p.i, 'clear', `+${RULES.clear * worth}`, r.gap < 0.022 ? 'CLOSE!' : 'CLEAR'); void this.tween(0.24, (k) => (p.z = 1.25 * k), (t) => 1 - (1 - t) ** 3); this.sound.play('clear', 0, p.s * 0.6); this.keep(p, body, 'clear'); }
      this.hud.points(p.i, p.pts);
    }
    this.guideTo = 0; this.warnTo = 0;
    if (ko) { await this.wait(0.2); await this.theEnd(); return true; }
    if (v.trick === 'double' && !second && !picked) { await this.wait(0.62); } else await this.wait(1.35);
    for (const p of this.sides) { const z = p.z, up = z > 0.4 ? 1.5 : 0; void this.tween(0.5, (k) => { p.z = z + (REST - z) * k; p.y = Math.sin(Math.PI * k) * up; }); if (!this.manual(p)) p.move.to(POSES.ready); }
    this.hud.call(0, ''); this.hud.call(1, ''); this.hud.double(false); await this.wait(0.5);
    return false;
  }
  /** a stand-in player makes up its mind: usually right, sometimes late or lazy */
  private async act(p: Side, quick: boolean) {
    const run = this.run, chance = [0.86, 0.72, 0.62][LEVELS[this.level].round], other = this.sides[1 - p.i], good = Math.random() < chance + (p.pts < other.pts - 25 ? 0.2 : 0) - (p.pts > other.pts + 25 ? 0.25 : 0), way = this.wayOf(p, p.shape);
    try {
      await this.wait((quick ? 0.35 : 0.9) + Math.random() * 0.5); if (!quick && !good) { p.move.to(mix(POSES.ready, way, 0.3), 9, 0.8); await this.wait(0.8); } else if (!quick) { p.move.to(mix(POSES.ready, way, 0.62), 10, 0.75); await this.wait(0.7); }
      if (run !== this.run || this.manual(p)) return;
      let pose = way; if (!good) for (let k = 0.86; k > 0.2; k -= 0.06) { pose = mix(POSES.ready, way, k); if (rule(parts(solve(pose)), p.bars, RULES.forgive).share > RULES.least * 2.5) break; }
      p.move.to(pose, 12.5, 0.74);
    } catch (e) { if (!(e instanceof Left)) throw e; }
  }
  private async fall(p: Side) { try { const away = Math.random() < 0.5 ? POSES.knocked : mirror(POSES.knocked); p.out = true; p.move.to(away, 26, 0.6); await this.wait(0.42); p.move.to(away === POSES.knocked ? POSES.floored : mirror(POSES.floored), 13, 0.62); await this.wait(1.1); p.out = false; if (this.manual(p)) this.steer(p); else p.move.to(POSES.ready, 9, 0.8); } catch (e) { if (!(e instanceof Left)) throw e; } }
  private keep(p: Side, body: ReturnType<Dummy['outline']>, what: string) { const c = `#${COLOURS[p.i].toString(16).padStart(6, '0')}`; this.shots.push({ side: p.i, what, svg: `<svg viewBox="0 0 1.24 1.32"><g transform="translate(.62 1.32) scale(1 -1)" fill="none" stroke-linecap="round">${p.bars.map((b) => `<path d="M${b.x1} ${b.y1}L${b.x2} ${b.y2}" stroke="#ffc400" stroke-width="${b.w}" stroke-linecap="butt"/>`).join('')}${body.map((q) => `<path d="M${q.a[0].toFixed(3)} ${q.a[1].toFixed(3)}L${(q.b[0] + 1e-4).toFixed(3)} ${q.b[1].toFixed(3)}" stroke="${c}" stroke-width="${(q.r * 2).toFixed(3)}"/>`).join('')}${what === 'hit' ? `<g stroke="#fff" stroke-linecap="butt" mask="url(#h${this.shots.length}m)">${p.bars.map((b) => `<path d="M${b.x1} ${b.y1}L${b.x2} ${b.y2}" stroke-width="${b.w}"/>`).join('')}</g><mask id="h${this.shots.length}m" maskUnits="userSpaceOnUse" x="-1" y="-1" width="3" height="3"><g stroke="#fff">${body.map((q) => `<path d="M${q.a[0].toFixed(3)} ${q.a[1].toFixed(3)}L${(q.b[0] + 1e-4).toFixed(3)} ${q.b[1].toFixed(3)}" stroke-width="${(q.r * 2).toFixed(3)}"/>`).join('')}</g></mask>` : ''}</g></svg>` }); }
  /** the outline of the hit, stamped out of steel, flies to the wall */
  private async hang(p: Side, body: ReturnType<Dummy['outline']>, at: [number, number], flying = true) {
    this.keep(p, body, 'hit'); const m = plate(body, p.bars, at, p.tall, COLOURS[p.i], String(p.i + 1)), n = this.hung++, slot = n % 14, old = this.plates.children.find((o) => o.userData.slot === slot); if (old) this.plates.remove(old); m.userData.slot = slot; const row = Math.floor(slot / 7), k = slot % 7, order = [3, 4, 2, 5, 1, 6, 0][k], tx = (order - 3) * 1.12 + (row % 2) * 0.5, ty = 1.95 - row * 1.55, tz = -9.4 + row * 0.25, from = new THREE.Vector3(p.x, 0, 0.25), to = new THREE.Vector3(tx, ty, tz);
    this.plates.add(m); const land = (m.userData.land = () => { m.visible = true; m.position.copy(to); m.scale.setScalar(0.72); m.rotation.set(0, 0, Math.sin(slot * 7) * 0.08); }); if (!flying) return land();
    m.position.copy(from); m.visible = false;
    try { await this.wait(0.45); m.visible = true; await this.tween(0.95, (t) => { m.position.lerpVectors(from, to, t); m.position.y += Math.sin(t * Math.PI) * 1.9; m.rotation.y = (1 - t) * 6.28 * p.s; m.scale.setScalar(1 - 0.28 * t); }); this.sound.play('plate', 0, tx / 6); let a = 0; await this.tween(1.2, (t) => { a = Math.sin(t * 16) * 0.12 * (1 - t); m.rotation.z = a + Math.sin(slot * 7) * 0.08; }, (t) => t); } catch (e) { if (!(e instanceof Left)) throw e; }
  }
  private async theEnd() {
    const [a, b] = this.sides, lost = a.pts === 0 ? a : b, w = lost === a ? b : a; this.slow = 0.3; this.sound.beat = 0; this.sound.play('ko'); this.lookTo = lost.x * 0.3; this.pushTo = 0.9; this.hud.call(0, ''); this.hud.call(1, ''); await this.wait(0.24); this.hud.banner(a.pts === 0 && b.pts === 0 ? 'DOUBLE K.O.' : 'K.O.', '', 'ko'); await this.wait(0.3); this.slow = 1; await this.wait(1.2); w.move.to(POSES.cheer); this.sound.play('win'); await this.wait(1.4); this.hud.banner(); this.pushTo = 0; this.lookTo = 0;
    for (const p of this.sides) { const z = p.z, up = z > 0.4 ? 1.5 : 0; void this.tween(0.6, (k) => { p.z = z + (REST - z) * k; p.y = Math.sin(Math.PI * k) * up; }); p.move.to(POSES.ready); } await this.wait(0.6);
  }
  /** a hard-round strike that ends a match, for the knockout screen */
  private async knockout() {
    this.hud.board(true); this.level = 8; this.hud.level(9, 'HARD'); this.moodTo = 2; this.won = [[0], [1]]; this.hud.lamps(this.won); this.fill(7);
    const [a, b] = this.sides; a.pts = 110; b.pts = 20; this.hud.points(0, 110, true); this.hud.points(1, 20, true); await this.wait(0.5); this.sound.beat = 3;
    const act = this.act; this.act = async (p) => { try { await this.wait(1); p.move.to(mix(POSES.ready, this.wayOf(p, p.shape), 0.5)); await this.wait(0.9); p.move.to(p.i ? mix(POSES.ready, this.wayOf(p, p.shape), 0.74) : this.wayOf(p, p.shape)); } catch (e) { if (!(e instanceof Left)) throw e; } };
    this.sides.forEach((p) => (p.live = -99)); try { await this.strike(['lowx', 'lowx'], 8, false); } finally { this.act = act; }
    this.won[0].push(2); this.hud.lamps(this.won); await this.wait(0.4); void this.go('result');
  }
  /** put some earlier hits on the wall, for screens that start in the middle of a match */
  private fill(n: number) { const ids: ShapeId[] = ['x', 'fence', 'gate', 'drop', 'corner', 'door', 'mill', 'blade', 'cupboard']; while (this.hung < n) { const k = this.hung, p = this.sides[k % 3 === 1 ? 1 : 0], keep = p.bars; p.shape = SHAPES[ids[k % 9]] as Shape; p.bars = this.bars(p, p.shape.bars); const body = parts(solve(mix(POSES.ready, this.wayOf(p, p.shape), 0.25 + (k % 3) * 0.12))), r = rule(body, p.bars); void this.hang(p, body, r.at, false); if (k % 2) { const q = this.sides[(k >> 1) % 2], s = SHAPES[ids[(k + 4) % 9]] as Shape, was = q.bars; q.bars = this.bars(q, s.bars); this.keep(q, parts(solve(this.wayOf(q, s))), 'clear'); q.bars = was; } p.bars = keep; } }
  private async result() {
    // opened directly, without a match: show how a finished one looks
    if (!this.score(0) && !this.score(1)) this.won = [[0, 2], [1]]; const draw = this.score(0) === this.score(1); this.moodTo = 0; this.hud.board(false); this.fill(7); this.sides.forEach((p) => (p.lift = 1.5)); const w = this.score(0) >= this.score(1) ? 0 : 1, win = this.sides[w], lose = this.sides[1 - w];
    win.move.to(POSES.cheer); lose.move.to(draw ? POSES.cheer : lose.s < 0 ? POSES.floored : mirror(POSES.floored)); this.pushTo = 0.25; this.sound.play('win'); this.hud.banner(draw ? 'DRAW: BOTH WIN' : `PLAYER ${w + 1} WINS`, '', draw ? 'win' : `win w${w + 1}`); await this.wait(2.6); this.hud.banner();
    const score = `<div class="score ${draw ? 'w0' : `w${w + 1}`}">${draw ? 'DRAW' : `PLAYER ${w + 1} WINS`} <b>${this.score(w)} : ${this.score(1 - w)}</b></div>`, hits = this.shots.filter((s) => s.what === 'hit'), clear = this.shots.filter((s) => s.what === 'clear'), nine = [...hits.slice(-4), ...clear.slice(-3)].slice(0, 7);
    this.hud.extra(`${score}<div class="sheet">${nine.map((s, i) => `<figure class="p${s.side + 1} ${s.what}" style="--i:${i}">${s.svg}</figure>`).join('')}</div><div class="say">HANDS UP: REMATCH</div>`, 'photos');
    await this.wait(1.2); lose.move.to(POSES.ready, 6, 0.9); await this.wait(4.6); this.sides.forEach((p) => p.move.to(POSES.cheer)); await this.wait(1.6); this.clearWall(); this.reset(); void this.go('fight', 0, this.until);
  }
  // ------------------------------------------------------------ every frame
  step(real: number) {
    const dt0 = Math.min(real, 0.05) * this.slow; let dt = dt0; if (this.hold > 0) { this.hold -= real; dt = 0.0001; }
    this.clock += dt; for (const w of this.waits.filter((x) => x.at <= this.clock)) { this.waits.splice(this.waits.indexOf(w), 1); if (w.run === this.run) w.ok(); else w.no(new Left()); }
    for (const j of [...this.jobs]) if (j.run !== this.run || j.step(dt)) this.jobs.splice(this.jobs.indexOf(j), 1);
    const near = (a: number, b: number, r: number) => a + (b - a) * (1 - Math.exp(-dt0 * r)); this.mood = near(this.mood, this.moodTo, 2.6); this.dark = near(this.dark, this.darkTo, 16); this.push = near(this.push, this.pushTo, 3.2); this.lookX = near(this.lookX, this.lookTo, 3.2); this.shake = Math.max(0, this.shake - real * 3.6);
    this.hall.set(this.mood); const lit = 1 - this.dark * 0.96; this.hall.floorLight(1 + this.dark * 26); this.gfx.u.exposure.value = this.hall.mood.exposure * lit;
    const t = performance.now() / 1000;
    for (const p of this.sides) {
      p.move.step(dt); const q = p.move.pose(), sway = p.out ? 0 : 0.004; q.px += Math.sin(t * 1.3 + p.i * 2) * sway; q.lean += Math.sin(t * 0.9 + p.i) * sway * 2.2; q.py += Math.sin(t * 2.3 + p.i * 1.4) * 0.0022; p.body.pose(q);
      p.gate.step(dt); p.gate.aim(p.gate.now, p.x); p.gate.heat.value = this.hall.mood.heat; p.gate.shade.value = near(p.gate.shade.value, p.dim ? 0.42 : 1, 9); p.up = near(p.up, p.lift, 3); p.gate.root.position.set(p.x, p.y + p.up, p.z); p.arm.hold(new THREE.Vector3(p.x, GATE.top * p.tall + p.y + p.up, p.z));
      p.lane.line.value = near(p.lane.line.value, this.guideTo, 14); p.lane.warn.value = near(p.lane.warn.value, this.warnTo, 18);
    }
    const c = this.gfx.camera, k = this.shake ** 2 * 0.05; c.position.set(Math.sin(t * 0.31) * 0.035 + this.lookX * 0.5 + (Math.random() - 0.5) * k, 1.3 + Math.sin(t * 0.43) * 0.014 + (Math.random() - 0.5) * k, this.dist - this.push); c.lookAt(this.lookX, 1.13, -0.4); c.rotateZ((Math.random() - 0.5) * k * 0.3);
    this.sound.tick();
  }
  private dist = 5.75;
  size(w: number, h: number, scale: number) { const need = 2 * (LANE + GATE.half * 1.8 + 0.16), a = w / h, wide = need / a, tall = Math.max(wide, 3.12); this.dist = 5.75; this.gfx.camera.fov = (Math.atan(tall / 2 / this.dist) * 360) / Math.PI; this.gfx.size(w, h, scale);
    const c = this.gfx.camera, v = new THREE.Vector3(), css = this.hud.root.style; c.position.set(0, 1.3, this.dist); c.lookAt(0, 1.13, -0.4); c.updateMatrixWorld();
    const at = (x: number, y: number) => { v.set(x, y, 0).project(c); return [(v.x * 0.5 + 0.5) * 100, (0.5 - v.y * 0.5) * 100]; };
    this.sides.forEach((p) => { const [x, foot] = at(p.x, 0), top = at(p.x, p.tall)[1], n = p.i + 1; css.setProperty(`--x${n}`, `${x}%`); css.setProperty(`--foot${n}`, `${foot}%`); css.setProperty(`--head${n}`, `${top}%`); css.setProperty(`--tall${n}`, `${foot - top}cqh`); }); }
}
