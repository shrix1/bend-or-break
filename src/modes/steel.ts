/** Steel: the two machines hold gates up to the players. Nine levels, each with its own trick; every third shape is picked by the rival. */
import type { Bar } from '../judge.ts';
import { LEVELS, SHAPES, type Shape, type ShapeId } from '../course.ts';
import { flip, type Game, Left, pick, REST } from '../game.ts';
import type { Mode, Outcome, Side } from '../types.ts';

const MOVERS: ShapeId[] = ['drop', 'mill', 'door', 'slide', 'corner'], TIGHT: ShapeId[] = ['lowx', 'cage', 'blade', 'cupboard'];
type Trick = (typeof LEVELS)[number]['trick'];

export class Steel implements Mode {
  readonly id = 'steel' as const;
  constructor(private readonly g: Game) {}
  init() {}
  enter() { for (const p of this.g.sides) { p.rig = 'gate'; p.gate.root.visible = true; } }
  /** the gates back behind the players; whatever has already passed them goes over their heads. Needed after a knock-out as well, which leaves the gates where they struck. */
  private home() { for (const p of this.g.sides) { const z = p.z, up = z > 0.4 ? 1.5 : 0; if (z !== REST) void this.g.tween(0.5, (k) => { p.z = z + (REST - z) * k; p.y = Math.sin(Math.PI * k) * up; }); } }
  leave() { this.home(); for (const p of this.g.sides) { p.dim = false; p.gate.shape([], 0.3); this.g.show(p, null); } this.g.hud.double(false); }
  /** shapes are written for the right lane; the left one gets the mirror image */
  private bars(p: Side, b: Bar[]) { return p.s < 0 ? flip(b) : b; }

  async round(r: 0 | 1 | 2): Promise<Outcome | void> {
    const g = this.g; this.home();
    for (let l = r * 3; l < r * 3 + 3; l++) {
      const v = LEVELS[l]; await g.levelTitle(l + 1, r, v.name, v.short);
      for (let n = 0; n < 3; n++) {
        let ids: [ShapeId, ShapeId] = v.trick === 'copy' ? [v.strikes[n], v.strikes[(n + 1) % 3]] : [v.strikes[n], v.strikes[n]];
        if (n === 2 && l === 8) { g.hud.double(true); g.hud.banner('LAST STRIKE', 'COUNTS DOUBLE', 'level'); g.sound.play('title'); g.sound.say('Last strike'); await g.wait(1.7); g.hud.banner(); await g.wait(0.2); } else if (n === 2) ids = await this.choose(l);
        let o = await this.strike(ids, v.trick, { picked: n === 2, last: l % 3 === 2 }); if (o.ko) return o;
        if (v.trick === 'double' && n === 0) { n++; o = await this.strike([v.strikes[n], v.strikes[n]], v.trick, { second: true, last: l % 3 === 2 }); if (o.ko) return o; }
      }
    }
  }
  sudden() { this.home(); const id = pick([...TIGHT, 'door'] as ShapeId[]); return this.strike([id, id], undefined, { last: true }); }

  /** all shapes on the wall: choose one and it comes at you, as often as you like */
  async practice(): Promise<void> {
    const g = this.g, ids = Object.keys(SHAPES) as ShapeId[]; let at = 0;
    for (;;) {
      const people = g.sides.filter((p) => p.person); g.mood = 0; g.wish = null; g.hud.wall(ids, !!people.length); g.hud.point(ids[at]); g.sound.play('pick');
      // one hand moves the frame to its side, both take the shape; the mouse works as well. Dummies get one by chance.
      for (let t = 0, held = 0, next = 0.25, was = '', free = false; !g.wish && (people.length || t < 9); t += 0.05) {
        await g.wait(0.05); const h = people.map((p) => p.person?.hand()).find((x) => x) ?? ''; if (h !== was) { was = h; next = 0.25; held = 0; } if (!h) { free = true; continue; } if (!free && t < 4) continue; held += 0.05; // hands that are still up from stepping in choose nothing
        if (h === 'both') { if (held > 0.4) g.wish = ids[at]; } else if (held > next) { next += 0.4; at = (at + (h === 'left' ? ids.length - 1 : 1)) % ids.length; g.hud.point(ids[at]); g.sound.play('pick'); }
      }
      const id = (g.wish as ShapeId | null) ?? pick(ids); at = ids.indexOf(id); g.hud.taken(id); g.sound.play('pick', 1); await g.wait(0.55); g.hud.extra(); g.mood = MOVERS.includes(id) ? 1 : TIGHT.includes(id) ? 2 : 0; await g.wait(0.3);
      g.sides.forEach((p) => (p.pts = 100)); await this.strike([id, id], undefined, {});
    }
  }

  /** each player picks what the other one gets: raise the hand on that side */
  private async choose(l: number): Promise<[ShapeId, ShapeId]> {
    const g = this.g, v = LEVELS[l], pool = [...new Set(LEVELS.filter((x) => x.round === v.round).flatMap((x) => x.strikes))].filter((x) => x !== v.strikes[2] && SHAPES[x].move !== SHAPES[v.strikes[2]].move), two: [ShapeId, ShapeId] = [v.strikes[2], pick(pool)];
    g.hud.double(true); g.hud.banner('PICK FOR YOUR RIVAL', '', 'top'); g.sound.play('pick'); g.sound.say('Pick for your rival'); g.hud.cards([1, -1].map((s) => two.map((id) => [s < 0 ? flip(SHAPES[id].bars) : SHAPES[id].bars, SHAPES[id].name] as [Bar[], string])));
    const got = g.sides.map(() => (Math.random() < 0.5 ? 0 : 1)); await g.wait(0.6);
    const fly = await Promise.all(g.sides.map(async (p, i) => {
      if (g.human(p)) { let held = 0; for (let t = 0; t < 3.6 && held < 0.35; t += 0.05) { await g.wait(0.05); const h = g.raised(p); if (h === null) held = 0; else { held = h === got[i] ? held + 0.05 : 0.05; got[i] = h; } } } else { await g.wait(i ? 0.55 : 0.15); g.raise(p, got[i]); }
      const f = g.hud.chosen(i, got[i]); await g.wait(0.6); g.sound.play('pick', 1, p.s * 0.6); return f;
    }));
    fly.forEach((f) => f()); await g.wait(0.65); g.hud.extra(); g.hud.banner(); g.relax(); return [two[got[1]], two[got[0]]];
  }

  private async strike(ids: [ShapeId, ShapeId], trick: Trick, o: { picked?: boolean; last?: boolean; second?: boolean }): Promise<Outcome> {
    const g = this.g, liar = trick === 'liar', second = !!o.second, dark = trick === 'dark', shape = ids.map((id) => SHAPES[id] as Shape), final = g.sides.map((p, i) => this.bars(p, shape[i].bars));
    // outline, white danger and steel always show the same thing
    const stop = g.frame(() => { for (const p of g.sides) g.show(p, { bars: p.gate.now }); });
    try {
      for (const p of g.sides) { const s = shape[p.i], decoy = liar ? (SHAPES[g.mood < 1.5 ? (s.move === 'duck' ? 'post' : 'beam') : s.move === 'thin' ? 'lowx' : 'cage'] as Shape) : s; p.dim = true; p.gate.shape(this.bars(p, liar ? decoy.bars : second ? s.bars : (s.on3 ?? s.bars)), second ? 0.28 : 0.45); }
      g.relax(); if (!second) await g.wait(0.01); g.sides.forEach((p, i) => g.dodge(p, { bars: final[i] }, second ? 2.3 : liar ? 2.6 : 3.6)); g.sound.play('shape'); g.outline = g.warn = 1; await g.wait(second ? 0.34 : 0.62);
      for (let n = second ? 2 : 3; n > 0; n--) {
        g.hud.tick(n); g.sound.play('count', 3 - n); g.sound.say(String(n));
        for (const p of g.sides) { const s = shape[p.i], to = n === 2 ? s.bars : n === 3 && !liar ? (s.on2 ?? null) : null; if (to && (liar || s.on2)) p.gate.shape(this.bars(p, to), 0.24); const z = p.z; void g.tween(0.16, (k) => (p.z = z + 0.36 * k)); }
        if (n === 1 && dark) { await g.wait(0.16); g.dark = 1; g.outline = g.warn = 0; g.sound.play('dark'); await g.wait(0.54); } else await g.wait(0.7);
        if (n === 1) { for (const p of g.sides) p.dim = false; g.sound.play('wind'); for (const p of g.sides) { const z = p.z; void g.tween(0.24, (k) => (p.z = z - 0.55 * k)); } }
        await g.wait(0.3);
      }
      g.hud.tick(''); g.dark = 0; await Promise.all(g.sides.map((p) => { const z = p.z; return g.tween(0.085, (k) => (p.z = z * (1 - k)), (t) => t * t); })); g.sound.play('strike');
      const end = await g.strike({ zones: [{ bars: final[0] }, { bars: final[1] }], worth: o.picked ? 2 : 1, last: o.last });
      // an empty lane: from here on the camera measures people again
      stop(); for (const p of g.sides) g.show(p, null);
      g.outline = g.warn = 0; for (const p of g.sides) if (!end.hit[p.i]) void g.tween(0.24, (k) => (p.z = 1.25 * k), (t) => 1 - (1 - t) ** 3);
      if (end.ko) { g.hud.double(false); g.aside(async () => { await g.wait(1.5); this.home(); }); return end; }
      await g.wait(trick === 'double' && !second && !o.picked ? 0.62 : 1.35);
      this.home(); g.relax(); g.quiet(); g.hud.double(false); await g.wait(0.5); return end;
    } catch (e) { if (e instanceof Left) g.dark = 0; throw e; } finally { stop(); }
  }
}
