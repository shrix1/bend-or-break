/**
 * The hall, two lanes, one clock, and what all modes share: stepping in, verdicts, points, the wall of steel, results.
 * A mode (src/modes) only brings obstacles and their timing. How to write one: docs/MODES.md.
 */
import * as THREE from 'three/webgpu';
import { Mover, POSES, mirror, parts, solve, type Pose } from './body.ts';
import { rule, type Bar, type Ruling } from './judge.ts';
import { Dummy } from './dummy.ts'; import { Frame, GATE } from './frame.ts'; import { Robot } from './robot.ts'; import { Lane } from './steel.ts';
import { Gfx } from './gfx.ts'; import { Hall, LANE } from './hall.ts'; import { plate } from './plate.ts';
import { Hud, LOGO } from './hud.ts'; import { Sound } from './sound.ts';
import { COLOURS, ROUNDS, RULES } from './rules.ts'; import { ways } from './ways.ts';
import type { Mode, ModeId, Outcome, Player, Side, Strike, Zone } from './types.ts';

export type { Side } from './types.ts';
export const REST = -2.35;
/** thrown into a mode when the player leaves the screen it was running on: let it pass, or clean up and throw it on */
export class Left extends Error {}
export { flip, mix, pick, smooth } from './game-math.ts'; import { flip, mix, pick, smooth } from './game-math.ts';
const KEYS: Record<string, [0 | 1, string]> = { KeyA: [0, 'left'], KeyD: [0, 'right'], KeyS: [0, 'down'], KeyW: [0, 'up'], ArrowLeft: [1, 'left'], ArrowRight: [1, 'right'], ArrowDown: [1, 'down'], ArrowUp: [1, 'up'] };
const NONE: Zone = { bars: [] }, MIX: ModeId[] = ['steel', 'cubes', 'sabers'];
/** take something away for good, with everything it holds on the graphics card */
const scrap = (o: THREE.Object3D) => { o.removeFromParent(); o.traverse((x) => { if (!(x instanceof THREE.Mesh)) return; x.geometry.dispose(); const m = x.material as THREE.MeshStandardNodeMaterial; m.map?.dispose(); m.dispose(); }); };

export interface Choice { mode: ModeId | 'mix' | 'any'; /** which rounds: all three, or one */ rounds: (0 | 1 | 2)[]; solo: boolean }
export interface Shot { side: 0 | 1; hit: boolean; canvas: HTMLCanvasElement }
interface Eyes { players(solo: boolean): void; sides(solo: boolean): [Player | null, Player | null]; ready: boolean }

export class Game {
  readonly gfx = new Gfx(); hall!: Hall; hud!: Hud; readonly sound = new Sound(); readonly sides: Side[] = [];
  readonly modes = {} as Record<ModeId, Mode>;
  /** the camera, once it is on */
  eyes: Eyes | null = null;
  /** what it is waiting for while it is on its way, else empty */
  coming = '';
  /** the mode that was chosen before somebody went to try single shapes */
  before: Choice['mode'] = 'steel';
  choice: Choice = { mode: 'steel', rounds: [0, 1, 2], solo: false };
  screen = 'start'; onScreen: (s: string) => void = () => {};
  /** seconds; stands still while the game is paused or a verdict freezes the picture */
  clock = 0;
  /** the mood of the hall: 0 day shift, 1 furnace, 2 blackout with glowing steel; moves there by itself */
  mood = 0; dark = 0;
  /** 0..1: outline of the danger in the air, white danger on the body */
  outline = 0; warn = 0;
  /** camera of the scene: closer, and towards one side */
  push = 0; look = 0; shake = 0; slow = 1;
  private run = 0; private waits: { at: number; run: number; ok: () => void; no: (e: Error) => void }[] = []; private jobs: { run: number; step: (dt: number) => boolean }[] = []; private hooks: { run: number; f: (dt: number) => void }[] = [];
  /** when the last obstacle struck */ private struckAt = 0; private taught = false;
  /** lamps each side has won: 0, 1, 2 = first, second, third round; 3 = sudden death */
  private won: number[][] = [[], []]; private hold = 0; private now = { mood: 0, dark: 0, push: 0, look: 0 };
  /** drawn a few times at the start, then hidden */
  private warm!: THREE.Mesh; private drawn = 0; private readonly plates = new THREE.Group(); private hung = 0; readonly shots: Shot[] = [];
  private keys: [Set<string>, Set<string>] = [new Set(), new Set()]; private live = [-99, -99]; private active: Mode | null = null; wish: string | null = null; private dist = 5.75;

  async init(canvas: HTMLCanvasElement, host: HTMLElement, make: (g: Game) => Mode[], webgl = false) {
    await this.gfx.init(canvas, webgl);
    const { scene } = this.gfx; this.hall = new Hall(scene, COLOURS); this.hall.environment(this.gfx.renderer); this.hall.set(0); this.hud = new Hud(host); scene.add(this.plates);
    ([-1, 1] as const).forEach((s, k) => {
      const i = k as 0 | 1, tall = i ? 1.72 : 1.8, lane = new Lane(), x = s * LANE, dummy = new Dummy(tall, COLOURS[i], String(i + 1), lane), gate = new Frame(tall, lane), arm = new Robot(i ? 'BREAK' : 'BEND');
      dummy.root.position.x = x; gate.guide.position.x = x; arm.root.position.set(s * 3.3, 0, -3.1); scene.add(dummy.root, gate.root, gate.guide, arm.root);
      this.sides.push({ i, s, x, tall, lane, dummy, move: new Mover(), person: null, gate, arm, rig: 'gate', z: REST, y: 0, lift: 0, dim: false, pts: RULES.start, hits: 0, clean: 0, zone: NONE, out: false });
    });
    for (const m of make(this)) { this.modes[m.id] = m; m.init(); }
    // a first plate is built and drawn behind the loading screen, so that the first hit of a match does not stutter
    this.warm = plate([{ x1: -0.6, y1: 0.8, x2: 0.6, y2: 0.8, w: 0.08 }], [0, 0.8], 1.8, '1', (g) => { g.fillStyle = '#e23a22'; g.fillRect(60, 60, 260, 300); }); this.warm.position.set(0, 0.2, -6); scene.add(this.warm);
    this.reset(); this.step(0.016);
  }

  // ------------------------------------------------------------ time
  /** seconds on the game clock. Throws Left when the screen changes meanwhile. */
  wait(s: number) { const run = this.run; return new Promise<void>((ok, no) => this.waits.push({ at: this.clock + s, run, ok, no })); }
  /** f(0..1) every frame for s seconds */
  tween(s: number, f: (k: number) => void, ease = smooth) { const run = this.run; let t = 0; return new Promise<void>((ok) => { this.jobs.push({ run, step: (dt) => { t = Math.min(1, t + dt / s); f(ease(t)); if (t >= 1) ok(); return t >= 1; } }); }); }
  /** f(dt) every frame until the returned function is called or the screen changes */
  frame(f: (dt: number) => void) { const h = { run: this.run, f }; this.hooks.push(h); return () => { const k = this.hooks.indexOf(h); if (k >= 0) this.hooks.splice(k, 1); }; }
  /** run something beside the main line; it ends quietly when the screen changes */
  aside(f: () => Promise<unknown>) { f().catch((e) => { if (!(e instanceof Left)) throw e; }); }

  // ------------------------------------------------------------ screens
  async go(screen: string) {
    this.run++; for (const w of this.waits.splice(0)) w.no(new Left()); this.jobs.length = 0; this.hooks.length = 0; for (const o of this.plates.children) (o.userData.land as () => void)?.();
    this.active?.leave(); this.active = null; this.screen = screen; this.wish = null; this.onScreen(screen);
    this.hud.clear(); this.slow = 1; this.hold = 0; this.dark = 0; this.outline = this.warn = 0; this.push = this.look = 0; this.sound.beat = 0; this.sound.music(null);
    for (const p of this.sides) { p.out = false; p.dim = false; p.lift = 0; p.rig = 'gate'; p.gate.root.visible = true; p.zone = NONE; p.move.to(POSES.ready); p.person?.up(); const z = p.z, y = p.y; void this.tween(0.5, (k) => { p.z = z + (REST - z) * k; p.y = y * (1 - k); }); }
    try { await ({ start: () => this.start(), join: () => this.join(), play: () => this.play(), result: () => this.result() } as Record<string, () => Promise<void>>)[screen](); } catch (e) { if (!(e instanceof Left)) throw e; }
  }
  private reset() { this.sides.forEach((p) => { p.pts = RULES.start; this.hud.points(p.i, p.pts, true); }); this.won = [[], []]; this.hud.lamps(this.won); }
  private clearWall() { for (const o of [...this.plates.children]) scrap(o); this.hung = 0; this.shots.length = 0; }
  /** the first two rounds count one each, the third two */
  private score(i: number) { return this.won[i].reduce((n, r) => n + (r === 2 ? 2 : 1), 0); }
  /** who plays: people if the camera sees them, dummies otherwise */
  private seats() { const seen = this.eyes?.ready ? this.eyes.sides(this.choice.solo) : [null, null]; this.sides.forEach((p, i) => { const q = seen[i]; if (p.person && p.person !== q) p.person.root.visible = false; p.person = q; p.dummy.root.visible = !q; this.hall.soft[i] = q ? 0.36 : 1; if (q) q.root.visible = true; }); this.sides[1].dummy.tint(this.choice.solo ? 0x8f9396 : COLOURS[1]); this.hud.names(this.choice.solo ? ['YOU', 'DUMMY'] : ['', '']); }
  setSolo(solo: boolean) { this.choice.solo = solo; this.eyes?.players(solo); this.seats(); }
  /** the camera came on, or went away. Nobody is dropped into the middle of a running match: they step in first. */
  cameraReady() { this.eyes?.players(this.choice.solo); this.seats(); this.hud.hands(!!this.eyes); if (this.screen === 'play' && this.eyes) void this.go('join'); else if (this.screen !== 'start' && !this.eyes) void this.go('start'); }

  private async start() {
    if (this.choice.mode === 'any') this.choice.mode = this.before; this.hud.board(false); this.mood = 0; this.clearWall(); this.reset(); this.seats(); this.sides.forEach((p) => { p.dummy.struck.value = 0; p.gate.shape([{ x1: -0.6, y1: 1.28, x2: 0.6, y2: 0.44, w: 0.08 }, { x1: 0.6, y1: 1.28, x2: -0.6, y2: 0.44, w: 0.08 }], 0.6); p.move.to(POSES.stand); });
    this.hud.extra(LOGO + this.hud.menu(this.choice, !!this.eyes?.ready, Object.keys(this.modes)), 'title live'); this.sound.play('title');
    // whoever stands far from the keyboard starts with a raised hand
    await this.wait(3.2); await this.gesture(() => this.sides.some((p) => p.person?.present() && p.person.hand() === 'both'), 1.2);
    void this.go('join');
  }
  private async join() {
    this.hud.board(false); this.mood = 0; this.reset(); this.clearWall(); this.seats(); const who = this.sides.filter((p) => !(this.choice.solo && p.i === 1));
    for (let said = '', t = 0; this.coming && t < 30; t += 0.1) { if (said !== this.coming) { said = this.coming; this.hud.extra(this.hud.say(said), 'join'); } await this.wait(0.1); } this.seats();
    if (this.eyes?.ready) await this.joinPeople(who); else {
      who.forEach((p) => { const q = POSES.stand, d = p.s * 1.15, at = (v: [number, number, number]): [number, number, number] => [v[0] + d, v[1], v[2]]; p.move.set({ ...q, px: d, hl: at(q.hl), hr: at(q.hr), fl: at(q.fl), fr: at(q.fr) }); p.move.to(POSES.stand, 3.2, 1); });
      this.hud.extra(who.map((p) => this.hud.ghost(p.i)).join('') + this.hud.say('STEP INTO YOUR OUTLINE'), 'join'); await this.wait(2); this.hud.extra(this.hud.say('HAND UP TO START'), 'join'); await this.wait(0.5); who.forEach((p) => p.move.to(p.i ? mirror(POSES.handUp) : POSES.handUp)); this.sound.play('clear'); await this.wait(1);
    }
    void this.go('play');
  }
  /** wait until something has been true for `s` seconds without a break */
  private async gesture(is: () => boolean, s: number) { for (let from = performance.now(); ; ) { await this.wait(0.05); if (!is()) from = performance.now(); else if (performance.now() - from > s * 1000) return; } }
  /** set by the camera part: guides people into their places. Resolves when everybody stands well and has raised a hand. */
  joinPeople: (who: Side[]) => Promise<void> = async () => {};

  private async play() {
    this.reset(); this.clearWall(); this.hud.board(true); const { mode, rounds } = this.choice;
    if (mode === 'any') { if (!this.taught) await this.teach(); this.hud.board(false); const steel = this.modes.steel as Mode & { practice(): Promise<void> }; this.enter(steel); await steel.practice(); return; }
    if (!this.taught) await this.teach();
    // a full match goes from easy to hard; a mix has one round of each mode, at the chosen level if there is one
    const plan = mode === 'mix' ? MIX.map((id, k) => ({ id, r: (rounds.length > 1 ? k : rounds[0]) as 0 | 1 | 2, k })) : rounds.map((r) => ({ id: mode as ModeId, r, k: r as number }));
    for (const { id, r, k } of plan) {
      const m = this.modes[id]; this.enter(m); if (k !== plan[0].k) this.sides.forEach((p) => { p.pts = RULES.start; this.hud.points(p.i, p.pts); });
      this.mood = r; this.sound.beat = 0; this.hud.level(r * 3 + 1, ROUNDS[r]);
      const last = k === 2 && plan.length > 1; this.hud.banner(last ? 'FINAL ROUND' : plan.length > 1 ? `ROUND ${k + 1}` : id.toUpperCase(), mode === 'mix' ? id.toUpperCase() : ROUNDS[r], 'round'); this.sound.play('title'); this.sound.say(last ? 'Final round' : `Round ${plan.length > 1 ? k + 1 : 1}`); await this.wait(1.8); this.hud.banner(); await this.wait(0.25);
      const end = await m.round(r); this.sound.beat = 0; this.sound.music(null); if (end?.ko) await this.knockout();
      const [a, b] = this.sides, w = a.pts === b.pts ? [a, b] : a.pts > b.pts ? [a] : [b];
      for (const p of w) { this.won[p.i].push(k); p.move.to(POSES.cheer); this.hud.call(p.i, 'info', 'ROUND'); } this.hud.lamps(this.won); this.sound.play('win'); await this.wait(2); for (const p of w) { this.hud.call(p.i, ''); p.move.to(POSES.ready); }
    }
    if (this.score(0) === this.score(1)) await this.suddenDeath();
    void this.go('result');
  }
  /** once per visit: the one rule of the game, tried out on the own body before it costs anything */
  private async teach() {
    const people = this.sides.filter((p) => p.person); this.taught = !!people.length; if (!people.length) return;
    const zone: Zone = { bars: [{ x1: -0.6, y1: 1.28, x2: 0.6, y2: 0.44, w: 0.08 }, { x1: 0.6, y1: 1.28, x2: -0.6, y2: 0.44, w: 0.08 }] }; this.hud.board(false); for (const p of people) this.show(p, zone); this.outline = this.warn = 1;
    this.hud.banner('WHITE = HIT', 'MOVE UNTIL IT IS GONE', 'top'); this.sound.play('shape'); this.sound.say('White means hit. Move until it is gone.'); await this.wait(2.4);
    const free = people.map(() => 0); for (let t = 0; t < 9 && free.some((f) => f < 0.35); t += 0.05) { await this.wait(0.05); people.forEach((p, i) => { if (free[i] >= 0.35) return; free[i] = p.person!.present() && !p.person!.touches(zone) ? free[i] + 0.05 : 0; if (free[i] >= 0.35) { this.hud.call(p.i, 'clear', 'GOOD'); this.sound.play('clear', 0, p.s * 0.6); } }); }
    this.outline = this.warn = 0; this.hud.banner(); await this.wait(0.9); this.quiet(); for (const p of people) this.show(p, null); this.hud.board(true); await this.wait(0.3);
  }
  private enter(m: Mode) { if (this.active === m) return; this.active?.leave(); this.active = m; m.enter(); }
  /** equal at the end: one strike at a time, until only one of the two is hit */
  private async suddenDeath() {
    this.mood = 2; this.sound.beat = 0; this.hud.banner('SUDDEN DEATH', 'UNTIL ONLY ONE IS HIT', 'round'); this.sound.play('ko'); this.sound.say('Sudden death'); await this.wait(2.3); this.hud.banner(); this.sound.beat = 3;
    for (let n = 0; n < 6; n++) { this.sides.forEach((p) => (p.pts = Math.max(p.pts, 60))); const { hit: [a, b] } = await this.active!.sudden(); if (a !== b) { this.won[a ? 1 : 0].push(3); return; } }
  }
  /** title of a level, big enough for three metres: at most about 20 letters below */
  async levelTitle(n: number, r: 0 | 1 | 2, name: string, short: string) { this.hud.level(n, ROUNDS[r]); this.mood = r; this.sound.beat = 0; this.hud.banner(name.toUpperCase(), short, 'level'); this.sound.play('title'); this.sound.say(name); await this.wait(2); this.hud.banner(); this.sound.beat = r + 1; await this.wait(0.2); }

  // ------------------------------------------------------------ obstacles
  /** what a lane has to dodge: outline in the air and white danger on the body. Call every frame if it moves. */
  show(p: Side, zone: Zone | null) { p.zone = zone ?? NONE; p.lane.aim(p.zone.bars, p.x, p.tall); }
  /**
   * Zero. Freezes, asks the camera (or the dummy) what touched, then gives points, calls, photos and steel plates.
   * Resolves when the verdict is on the screen; wait about 1.3 s before the next obstacle if there was a freeze.
   */
  async strike(k: Strike): Promise<Outcome> {
    const at = performance.now(), since = this.struckAt, run = this.run, eye = this.gfx.camera.position, worth = k.worth ?? 1, freeze = k.freeze ?? 0.36; this.shake = Math.max(this.shake, freeze ? 1 : 0.45); this.hold = freeze; if (freeze) { this.warn = 1; for (const p of this.sides) p.person?.hold(freeze + 0.32); }
    this.struckAt = at; const bodies = this.sides.map((p) => p.dummy.outline(eye)); // the dummy is judged as it stands at zero
    const rulings = await Promise.all(this.sides.map(async (p, i): Promise<Ruling> => (p.person ? p.person.ruling(k.zones[i], at) : rule(bodies[i], k.zones[i].bars, RULES.forgive))));
    if (run !== this.run) throw new Left(); await this.wait(0.001);
    const hit = rulings.map((r) => r.share > RULES.least) as [boolean, boolean]; let ko = false;
    this.sides.forEach((p, i) => {
      const r = rulings[i]; k.then?.(p, r, hit[i]);
      if (hit[i]) {
        p.hits++; p.pts = Math.max(k.last ? 0 : RULES.floor, p.pts - RULES.hit * worth); const part = r.part.replace(/^(Left|Right) /, '').toUpperCase(); this.hud.call(p.i, 'hit', `&minus;${RULES.hit * worth}`, part); this.sound.say(part);
        if (p.person) p.person.struck(); else { p.dummy.struck.value = 1; void this.tween(0.5, (t) => (p.dummy.struck.value = 1 - t)); this.aside(() => this.fall(p, freeze > 0)); }
        this.keep(p, k.zones[i].bars, true, bodies[i]); this.aside(() => this.hang(p, bodies[i], k.zones[i].bars, r.at)); this.sound.play('hit', 0, p.s * 0.6); ko ||= p.pts === 0;
      } else if (p.person && at - since > 1400 && !p.person.tall(since + 100)) {
        // staying down from one obstacle to the next gets through nearly everything: it costs nothing, but it pays nothing
        this.hud.call(p.i, 'info', 'STAND UP'); this.sound.say('stand up'); this.sound.play('pick', 0, p.s * 0.6);
      } else { p.clean++; p.pts += RULES.clear * worth; /* the bar is full at 200, the number goes on: two very good players must not end equal */ this.hud.call(p.i, 'clear', `+${RULES.clear * worth}`, r.gap < 0.03 ? 'CLOSE!' : 'CLEAR'); this.sound.play('clear', 0, p.s * 0.6); this.keep(p, k.zones[i].bars, false, bodies[i]); }
      this.hud.points(p.i, p.pts);
    });
    // people see the picture they were judged by, with the white part, before anything moves on
    if (freeze && this.sides.some((p) => p.person)) await this.wait(0.3);
    return { hit, ko };
  }
  /** take the calls off the screen */
  quiet() { this.hud.call(0, ''); this.hud.call(1, ''); }

  // ------------------------------------------------------------ dummies
  /** is a person (camera or keyboard) in charge of this lane? */
  human(p: Side) { return !!p.person || this.keyed(p); }
  private keyed(p: Side) { return this.clock - this.live[p.i] < 9 && !(this.choice.solo && p.i === 1); }
  /**
   * Let the dummy in this lane deal with a zone that strikes in `s` seconds: usually right, sometimes late or lazy. Does nothing if a person plays here.
   * `chance` 0..1 overrides how good it is; the default follows the round and keeps matches close.
   */
  dodge(p: Side, zone: Zone, s: number, chance?: number) {
    if (p.person) return; if (this.keyed(p)) { this.steer(p); return; }
    const other = this.sides[1 - p.i], base = chance ?? [0.86, 0.74, 0.64][Math.min(2, Math.round(this.mood))], good = Math.random() < base + (p.pts < other.pts - 25 ? 0.2 : 0) - (p.pts > other.pts + 25 ? 0.25 : 0), found = ways(zone.bars), way = found[0]?.pose ?? POSES.squat, air = found[0]?.name === 'jump';
    this.aside(async () => {
      if (air) { await this.wait(Math.max(0, s - 0.62)); if (this.human(p)) return; p.move.to(POSES.crouchToJump, 16, 0.9); await this.wait(good ? 0.42 : 0.62); p.move.to(POSES.jump, 24, 0.85); await this.wait(0.34); p.move.to(POSES.ready, 15, 0.8); return; }
      const lead = Math.min(s * 0.45, 0.9); await this.wait(lead * (0.5 + Math.random() * 0.5)); if (this.human(p)) return;
      if (s > 1.6) { p.move.to(mix(POSES.ready, way, good ? 0.6 : 0.3), 10, 0.75); await this.wait(0.6); if (this.human(p)) return; }
      let pose = way; if (!good) for (let k = 0.86; k > 0.2; k -= 0.06) { pose = mix(POSES.ready, way, k); if (rule(parts(solve(pose)), zone.bars, RULES.forgive).share > RULES.least * 2.5) break; }
      p.move.to(pose, s < 1.2 ? 17 : 12.5, 0.76);
    });
  }
  /** which hand is up: 0 = left side of the picture, 1 = right side, null = none (keys left/right count as well) */
  raised(p: Side): 0 | 1 | null { if (p.person) { const h = p.person.hand(); return h === 'left' ? 0 : h === 'right' ? 1 : null; } const k = this.keys[p.i], h = k.has('left') ? 0 : k.has('right') ? 1 : null; if (h !== null) this.raise(p, h); return h; }
  raise(p: Side, h: number) { if (!p.person) p.move.to(h ? mirror(POSES.handUp) : POSES.handUp); }
  /** back to a relaxed stance (dummies only) */
  relax() { for (const p of this.sides) if (!p.out && !p.person) { if (this.keyed(p)) this.steer(p); else p.move.to(POSES.ready); } }
  key(code: string, down: boolean) { const k = KEYS[code]; if (!k) return false; const p = this.sides[k[0]]; if (down) this.keys[k[0]].add(k[1]); else this.keys[k[0]].delete(k[1]); this.live[k[0]] = this.clock; if (!p.out && !p.person) this.steer(p); return true; }
  release() { this.keys.forEach((k) => k.clear()); }
  /** keyboard: down = as low as this obstacle needs, sideways = step or lean, up = hands up, or a jump if something is on the floor */
  private steer(p: Side) {
    const has = (k: string) => this.keys[p.i].has(k), w = ways(p.zone.bars, 0.005), way = (...n: string[]) => w.find((x) => n.includes(x.name))?.pose; let pose: Pose = POSES.ready; const side = has('left') ? 'left' : has('right') ? 'right' : '', turn = (q: Pose) => (side === 'right' ? mirror(q) : q);
    if (has('down') && side) pose = turn(POSES.lowLeft); else if (has('down')) pose = way('duck', 'squat', 'tuck', 'flat') ?? POSES.squat; else if (side) pose = way(`step ${side}`, `lean ${side}`) ?? turn(POSES.stepLeft);
    else if (has('up')) { if (p.zone.jump) { p.move.to(POSES.jump, 24, 0.85); this.aside(async () => { await this.wait(0.36); if (!p.out) p.move.to(POSES.ready, 15, 0.8); }); return; } pose = POSES.thin; }
    p.move.to(pose, 15, 0.8);
  }
  private async fall(p: Side, long: boolean) { const away = Math.random() < 0.5 ? POSES.knocked : mirror(POSES.knocked); p.out = true; p.move.to(away, 26, 0.6); await this.wait(long ? 0.42 : 0.3); if (long) { p.move.to(away === POSES.knocked ? POSES.floored : mirror(POSES.floored), 13, 0.62); await this.wait(1.1); } p.out = false; if (this.keyed(p)) this.steer(p); else p.move.to(POSES.ready, long ? 9 : 14, 0.8); }

  // ------------------------------------------------------------ photos, plates, knock-out
  /** photo of the moment: the real picture for people, a silhouette for dummies, the steel on top where it touched */
  private keep(p: Side, bars: Bar[], hit: boolean, body: ReturnType<Dummy['outline']>) {
    const c = document.createElement('canvas'), k = 300; c.width = 1.24 * k; c.height = 1.32 * k; const g = c.getContext('2d')!; g.fillStyle = '#17191c'; g.fillRect(0, 0, c.width, c.height);
    const sticks = (style: string) => { g.save(); g.setTransform(k, 0, 0, -k, 0.62 * k, c.height); g.strokeStyle = style; g.lineCap = 'round'; for (const b of bars) { g.lineWidth = b.w; g.beginPath(); g.moveTo(b.x1, b.y1); g.lineTo(b.x2 + 1e-4, b.y2); g.stroke(); } g.restore(); }; sticks('#ffc400');
    const l = document.createElement('canvas'); l.width = c.width; l.height = c.height; const q = l.getContext('2d')!; if (p.person) p.person.draw(q, k, true, ''); else { q.setTransform(k, 0, 0, -k, 0.62 * k, c.height); q.strokeStyle = `#${COLOURS[p.i].toString(16).padStart(6, '0')}`; q.lineCap = 'round'; for (const b of body) { q.lineWidth = b.r * 2; q.beginPath(); q.moveTo(b.a[0], b.a[1]); q.lineTo(b.b[0] + 1e-4, b.b[1]); q.stroke(); } }
    g.drawImage(l, 0, 0);
    if (hit) { q.setTransform(k, 0, 0, -k, 0.62 * k, c.height); q.globalCompositeOperation = 'source-in'; const m = document.createElement('canvas'); m.width = c.width; m.height = c.height; const w = m.getContext('2d')!; w.setTransform(k, 0, 0, -k, 0.62 * k, c.height); w.strokeStyle = '#fff'; w.lineCap = 'round'; for (const b of bars) { w.lineWidth = b.w; w.beginPath(); w.moveTo(b.x1, b.y1); w.lineTo(b.x2 + 1e-4, b.y2); w.stroke(); } w.setTransform(1, 0, 0, 1, 0, 0); w.globalCompositeOperation = 'destination-in'; if (p.person) { const s = document.createElement('canvas'); s.width = c.width; s.height = c.height; p.person.draw(s.getContext('2d')!, k, false, '#fff'); w.drawImage(s, 0, 0); } else w.drawImage(l, 0, 0); g.globalAlpha = 0.86; g.drawImage(m, 0, 0); }
    this.shots.push({ side: p.i, hit, canvas: c }); if (this.shots.length > 60) this.shots.splice(this.shots.findIndex((s) => !s.hit), 1);
  }
  /** the outline of the hit, stamped out of steel and bent, flies to the wall */
  private async hang(p: Side, body: ReturnType<Dummy['outline']>, bars: Bar[], at: [number, number]) {
    const colour = `#${COLOURS[p.i].toString(16).padStart(6, '0')}`, m = plate(bars, at, p.tall, String(p.i + 1), (g, k) => { if (p.person) p.person.draw(g, k, false, colour); else { g.save(); g.setTransform(k, 0, 0, -k, 0.62 * k, 1.3 * k); g.lineCap = 'round'; for (const [grow, c] of [[0.02, '#101113'], [-0.004, colour]] as const) { g.strokeStyle = c; for (const b of body) { g.lineWidth = b.r * 2 + grow; g.beginPath(); g.moveTo(b.a[0], b.a[1]); g.lineTo(b.b[0] + 1e-4, b.b[1]); g.stroke(); } } g.restore(); } });
    const n = this.hung++, slot = n % 14, old = this.plates.children.find((o) => o.userData.slot === slot); if (old) scrap(old); m.userData.slot = slot;
    const row = Math.floor(slot / 7), order = [3, 4, 2, 5, 1, 6, 0][slot % 7], tx = (order - 3) * 1.12 + (row % 2) * 0.5, to = new THREE.Vector3(tx, 1.95 - row * 1.55, -9.4 + row * 0.25), from = new THREE.Vector3(p.x, 0, 0.25), tilt = Math.sin(slot * 7) * 0.08; this.plates.add(m);
    m.userData.land = () => { m.visible = true; m.position.copy(to); m.scale.setScalar(0.72); m.rotation.set(0, 0, tilt); }; m.position.copy(from); m.visible = false;
    await this.wait(0.45); m.visible = true; await this.tween(0.95, (t) => { m.position.lerpVectors(from, to, t); m.position.y += Math.sin(t * Math.PI) * 1.9; m.rotation.y = (1 - t) * 6.28 * p.s; m.scale.setScalar(1 - 0.28 * t); }); this.sound.play('plate', 0, tx / 6); await this.tween(1.2, (t) => { m.rotation.z = Math.sin(t * 16) * 0.12 * (1 - t) + tilt; }, (t) => t);
  }
  private async knockout() {
    const [a, b] = this.sides, lost = a.pts === 0 ? a : b, both = a.pts === 0 && b.pts === 0, w = lost === a ? b : a; this.slow = 0.3; this.sound.play('ko'); this.look = lost.x * 0.3; this.push = 0.9; this.quiet(); for (const p of this.sides) if (p.pts === 0) p.person?.knocked();
    await this.wait(0.24); this.hud.banner(both ? 'DOUBLE K.O.' : 'K.O.', '', both ? 'ko long' : 'ko'); this.sound.say(both ? 'Double K O' : 'K O'); await this.wait(0.3); this.slow = 1; await this.wait(1.2); if (!both) w.move.to(POSES.cheer); this.sound.play('win'); await this.wait(1.5); this.hud.banner(); this.push = this.look = 0; for (const p of this.sides) p.person?.up(); await this.wait(0.6);
  }

  // ------------------------------------------------------------ the end
  private async result() {
    if (!this.score(0) && !this.score(1)) this.won = [[0, 2], [1]]; const draw = this.score(0) === this.score(1), w = this.score(0) >= this.score(1) ? 0 : 1, win = this.sides[w], lose = this.sides[1 - w], solo = this.choice.solo, name = draw ? 'DRAW: BOTH WIN' : solo ? (w ? 'THE DUMMY WINS' : 'YOU WIN') : `PLAYER ${w + 1} WINS`;
    this.mood = 0; this.hud.board(false); this.sides.forEach((p) => (p.lift = 1.5)); win.move.to(POSES.cheer); lose.move.to(draw ? POSES.cheer : lose.s < 0 ? POSES.floored : mirror(POSES.floored)); this.push = 0.25; this.sound.play('win'); this.sound.say(name.toLowerCase()); this.hud.banner(name, '', draw ? 'win' : `win w${w + 1}`); await this.wait(3); this.hud.banner();
    const hits = this.shots.filter((s) => s.hit), clear = this.shots.filter((s) => !s.hit), seven = [...hits.slice(-4), ...clear.slice(-3)].slice(0, 7); this.hud.photos(seven, `${name} &nbsp;${this.score(w)} : ${this.score(1 - w)}`, draw ? 'w0' : `w${w + 1}`); this.sound.play('pick');
    await this.wait(2); lose.move.to(POSES.ready, 6, 0.9); await this.wait(2);
    // people decide when they have seen enough; dummies go on by themselves
    const people = this.sides.filter((p) => p.person); if (!people.length) { await this.wait(7); void this.go('start'); return; }
    await this.gesture(() => people.every((p) => p.person!.hand() === 'both'), 1.5); this.sound.play('clear'); void this.go('play');
  }

  // ------------------------------------------------------------ every frame
  step(real: number) {
    const dt0 = Math.min(real, 0.1) * this.slow; let dt = dt0; if (this.hold > 0) { this.hold -= real; dt = 0; }
    this.clock += dt; for (const w of this.waits.filter((x) => x.at <= this.clock)) { this.waits.splice(this.waits.indexOf(w), 1); if (w.run === this.run) w.ok(); else w.no(new Left()); }
    for (const j of [...this.jobs]) if (j.run !== this.run || j.step(dt)) { const k = this.jobs.indexOf(j); if (k >= 0) this.jobs.splice(k, 1); }
    for (const h of [...this.hooks]) if (h.run === this.run) h.f(dt);
    const near = (a: number, b: number, r: number) => a + (b - a) * (1 - Math.exp(-dt0 * r)), n = this.now; n.mood = near(n.mood, this.mood, 2.6); n.dark = near(n.dark, this.dark, 16); n.push = near(n.push, this.push, 3.2); n.look = near(n.look, this.look, 3.2); this.shake = Math.max(0, this.shake - real * 3.6);
    this.hall.set(n.mood); this.gfx.u.exposure.value = this.hall.mood.exposure * (1 - n.dark * 0.96); this.hall.floorLight(1 + n.dark * 26);
    const t = performance.now() / 1000;
    for (const p of this.sides) {
      if (p.person) p.person.step(dt); else { p.move.step(dt); const q = p.move.pose(), sway = p.out ? 0 : 0.004; q.px += Math.sin(t * 1.3 + p.i * 2) * sway; q.lean += Math.sin(t * 0.9 + p.i) * sway * 2.2; q.py += Math.sin(t * 2.3 + p.i * 1.4) * 0.0022; p.dummy.pose(q); }
      p.gate.step(dt); p.gate.heat.value = this.hall.mood.heat; p.gate.shade.value = near(p.gate.shade.value, p.dim ? 0.42 : 1, 9);
      if (p.rig === 'gate') { p.y += (0 - p.y) * 0; const up = (p.gate.root.userData.up = near(p.gate.root.userData.up ?? 0, p.lift, 3)); p.gate.root.position.set(p.x, p.y + up, p.z); p.arm.hold(new THREE.Vector3(p.x, GATE.top * p.tall + p.y + up, p.z)); }
      p.lane.line.value = near(p.lane.line.value, this.outline, 14); p.lane.warn.value = near(p.lane.warn.value, this.warn, 18);
    }
    if (this.warm.visible && ++this.drawn > 6) this.warm.visible = false; // it stays, hidden: with it the graphics card keeps what all plates need
    const c = this.gfx.camera, k = this.shake ** 2 * 0.05; c.position.set(Math.sin(t * 0.31) * 0.035 + n.look * 0.5 + (Math.random() - 0.5) * k, 1.3 + Math.sin(t * 0.43) * 0.014 + (Math.random() - 0.5) * k, this.dist - n.push); c.lookAt(n.look, 1.13, -0.4); c.rotateZ((Math.random() - 0.5) * k * 0.3);
    this.sound.tick();
  }
  size(w: number, h: number, scale: number) {
    const need = 2 * (LANE + GATE.half * 1.8 + 0.16), wide = need / (w / h), tall = Math.max(wide, 3.12); this.gfx.camera.fov = (Math.atan(tall / 2 / this.dist) * 360) / Math.PI; this.gfx.size(w, h, scale);
    const c = this.gfx.camera, v = new THREE.Vector3(), css = this.hud.root.style; c.position.set(0, 1.3, this.dist); c.lookAt(0, 1.13, -0.4); c.updateMatrixWorld(); const at = (x: number, y: number) => { v.set(x, y, 0).project(c); return [(v.x * 0.5 + 0.5) * 100, (0.5 - v.y * 0.5) * 100]; };
    this.sides.forEach((p) => { const [x, foot] = at(p.x, 0), top = at(p.x, p.tall)[1], n = p.i + 1; css.setProperty(`--x${n}`, `${x}%`); css.setProperty(`--foot${n}`, `${foot}%`); css.setProperty(`--head${n}`, `${top}%`); css.setProperty(`--tall${n}`, `${foot - top}cqh`); });
  }
}
