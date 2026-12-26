/** Sabers: every slash catches somebody who stands, every slash can be beaten, every round that can come up is fair, and the blades cut where they said they would. */
import assert from 'node:assert/strict'; import test from 'node:test';
import { catchesStanding, ways } from '../src/ways.ts';
import { toSegment } from '../src/judge.ts';
import { compose, cutsFor, deal, everyRound, hard, LETTERS, MOVES, type MoveId, type Slash, SONGS, zoneFor } from '../src/modes/sabers/moves.ts';
import { at, GUARD, HILT, keysFor, LONG, type P6 } from '../src/modes/sabers/swing.ts';

const IDS = Object.keys(MOVES) as MoveId[], ROUNDS = [0, 1, 2] as const, LANES = [-1, 1] as const, sec = (r: 0 | 1 | 2, beats: number) => (beats * 60) / SONGS[r].bpm;
const easiest = (id: MoveId, s: -1 | 1 = 1) => ways(zoneFor(id, s).bars)[0], short = (l: Slash[]) => l.map((s) => `${s.beat}${s.id}`).join(' ');
const FIRST = Object.fromEntries(IDS.map((id) => [id, easiest(id)?.name])) as Record<MoveId, string>;

test('every slash hits a body that just stands there', () => { for (const id of IDS) for (const s of LANES) assert.ok(catchesStanding(zoneFor(id, s).bars), `${id} ${s}`); });
test('every slash has a way out with 0.02 of room, of the kind it says', () => {
  for (const id of IDS) for (const s of LANES) {
    const w = easiest(id, s), m = MOVES[id]; assert.ok(w && w.gap >= 0.02, id);
    if (m.way === 'down') assert.ok(['duck', 'squat'].includes(w.name), `${id}: ${w.name}`); if (m.way === 'side') assert.match(w.name, /^(step|lean) /, id); if (m.way === 'jump') assert.equal(w.name, 'jump', id);
    // whatever needs more than a duck counts as deep, so that the rests below hold
    assert.equal(!!m.deep, w.name === 'squat', `${id} deep`);
  }
});
test('slashes from the side send both players away from each other, and only there', () => {
  for (const id of IDS) if (MOVES[id].way === 'side') for (const s of LANES) { const names = ways(zoneFor(id, s).bars).map((w) => w.name), out = s > 0 ? 'right' : 'left', wrong = s > 0 ? 'left' : 'right'; assert.equal(names[0], `step ${out}`, id); assert.ok(!names.some((n) => n.endsWith(wrong)), `${id} ${s}: ${names}`); }
});
test('to jump over: only things on the floor, nothing above', () => { for (const id of IDS) { const z = zoneFor(id, 1); assert.equal(!!z.jump, MOVES[id].way === 'jump', id); if (z.jump) for (const b of z.bars) assert.ok(Math.max(b.y1, b.y2) + b.w / 2 <= 0.16, id); } });

test('phrases: only known letters, a slash on the first beat', () => { for (const s of SONGS) for (const p of s.parts.flat()) { assert.match(p, new RegExp(`^[${Object.keys(LETTERS).join('')}.]+$`)); assert.notEqual(p[0], '.', p); } });
test('every round that can come up keeps the rests', () => {
  for (const r of ROUNDS) for (const l of everyRound(r)) {
    let deep = -9; l.forEach((s, i) => {
      const t = sec(r, s.beat), gap = i ? t - sec(r, l[i - 1].beat) : 9, m = MOVES[s.id], say = `round ${r} beat ${s.beat}: ${short(l)}`;
      assert.ok(gap >= 0.85, `too close, ${say}`); if (r === 0) assert.ok(gap >= 1.6, `too fast for the easy round, ${say}`);
      if (m.deep) { assert.ok(t - deep >= 3, `two deep crouches, ${say}`); deep = t; }
      // nobody jumps out of a crouch that has only just been left
      if (m.way === 'jump') assert.ok(gap >= 1.5, `no time to jump, ${say}`);
      if (i > 1) { assert.ok(!(FIRST[l[i - 1].id] === FIRST[s.id] && FIRST[l[i - 2].id] === FIRST[s.id]), `three times ${FIRST[s.id]}, ${say}`); assert.ok(!(MOVES[l[i - 1].id].way === m.way && MOVES[l[i - 2].id].way === m.way), `three times ${m.way}, ${say}`); }
    });
  }
});
test('lines appear in time, two at most', () => {
  for (const r of ROUNDS) { const { lead, least, intro } = SONGS[r]; assert.ok(sec(r, lead) >= least, `round ${r}`); assert.ok(intro >= lead); for (const l of everyRound(r)) for (const s of l) for (const t of [s.beat - lead + 1e-6, s.beat - 1e-6]) assert.ok(l.filter((q) => q.beat - lead <= t && q.beat > t).length <= 2, `round ${r} beat ${s.beat}: ${short(l)}`); }
});
test('a round is one passage of about 45 seconds; it hits the beat where the whole tune comes in and may only end early in its last third', () => {
  for (const r of ROUNDS) for (const l of everyRound(r)) { const from = l[0].beat, to = l[l.length - 1].beat, all = sec(r, to) + 240 / SONGS[r].bpm; assert.ok(all > 42 && all < 49, `${r}: ${all}`); assert.ok(l.some((s) => s.beat === 64), `round ${r}: ${short(l)}`); for (const s of l) assert.equal(s.last, s.beat >= from + ((to - from) * 2) / 3); }
  for (const l of everyRound(2)) { const end = l[l.length - 1].beat; assert.equal(l[l.length - 1].id, 'scissors'); assert.ok(l.filter((s) => s.beat >= end - 4).length === 3, 'the last four beats are full'); }
});
test('a rematch is a different round, sudden death never repeats itself', () => {
  for (const r of ROUNDS) for (let i = 0, old = short(deal(r)); i < 40; i++) { const now = deal(r), n = short(now); assert.notEqual(n, old); old = n; } for (let i = 0, old = hard(); i < 40; i++) { const n = hard(); assert.notEqual(n, old); assert.ok(FIRST[n]); old = n; }
  assert.equal(short(compose(0, [0, 0, 0, 0, 0])), short(compose(0, [0, 0, 0, 0, 0])));
});

/** runs of three slashes, as they come up anywhere, with their distances */
function* runs(): Generator<{ t: number; id: MoveId }[]> { const seen = new Set<string>(); for (const r of ROUNDS) for (const l of everyRound(r)) for (let i = 0; i < l.length; i++) { const w = l.slice(Math.max(0, i - 1), i + 2).map((s) => ({ t: 2 + sec(r, s.beat - l[Math.max(0, i - 1)].beat), id: s.id })), key = JSON.stringify(w); if (!seen.has(key)) { seen.add(key); yield w; } } }
const TALL = [1.72, 1.8], point = (p: P6, k: number) => [p[0] + p[3] * k, p[1] + p[4] * k, p[2] + p[5] * k];
test('at the beat all of the blade is in the players\' plane, on the line that was announced', () => {
  for (const id of IDS) for (const tall of TALL) { const keys = keysFor([{ t: 2, id }], tall, [{ t: 0, p: GUARD }]), p = at(keys, 2), [x, y, tx, ty] = cutsFor(id, 1)[0].map((v) => v * tall);
    if (id === 'thrust') { const k = -p[2] / p[5], q = point(p, k); assert.ok(k > HILT && k < HILT + LONG && Math.hypot(q[0] - x, q[1] - y) < 0.02, 'the point goes through the middle of the disc'); continue; }
    for (const k of [0.06, 0.5, 0.94]) { const q = point(p, HILT + LONG * k); assert.ok(Math.abs(q[2]) < 0.01, `${id}: depth ${q[2]}`); assert.ok(toSegment(q[0], q[1], x, y, tx, ty) < 0.16 && Math.abs((q[0] - x) * (ty - y) - (q[1] - y) * (tx - x)) / Math.hypot(tx - x, ty - y) < 0.01, `${id}: off the line`); } }
});
test('before and after the beat no blade cuts through the lane, no hand and no forearm comes near a body', () => {
  for (const run of runs()) for (const tall of TALL) {
    const keys = keysFor(run, tall, [{ t: 0, p: GUARD }], (t) => [{ t: t + 1, p: GUARD }]); for (let i = 1; i < keys.length; i++) assert.ok(keys[i].t > keys[i - 1].t, `keys out of order: ${JSON.stringify(run)}`);
    for (let t = run[0].t - 1; t < run[run.length - 1].t + 1; t += 1 / 120) {
      const near = run.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a)), off = t - near.t, p = at(keys, t), a = point(p, HILT), b = point(p, HILT + LONG), what = `${run.map((s) => s.id)} at ${off.toFixed(3)} s from ${near.id}`;
      if (Math.abs(off) > 0.01 && a[2] * b[2] < 0) { const k = a[2] / (a[2] - b[2]), u = (a[0] + (b[0] - a[0]) * k) / tall, y = (a[1] + (b[1] - a[1]) * k) / tall; if (Math.abs(u) < 0.6 && y < 1.2) { const m = MOVES[near.id], [x1, y1, x2, y2] = cutsFor(near.id, 1)[0]; assert.ok(Math.abs(off) < 0.42 && toSegment(u, y, x1, y1, x2, y2) < m.w / 2 + 0.02, `blade in the lane: ${what}, ${u.toFixed(2)} ${y.toFixed(2)}`); } }
      // shoulder of the machine, its two links, the elbow is always the upper one of two (robot.ts)
      const S = [1.9, 1.24, -3.1], dx = p[0] - S[0], dz = p[2] - S[2], flat = Math.hypot(dx, dz), up = p[1] - S[1], d = Math.min(4.98, Math.hypot(flat, up)), lift = Math.atan2(up, flat) + Math.acos((2.45 ** 2 + d * d - 2.55 ** 2) / (2 * 2.45 * d)), ex = S[0] + (dx / flat) * Math.cos(lift) * 2.45, ey = S[1] + Math.sin(lift) * 2.45, ez = S[2] + (dz / flat) * Math.cos(lift) * 2.45;
      assert.ok(Math.hypot(dx, up, dz) < 4.9, `out of reach: ${what}`); for (let k = 0.2; k <= 1.001; k += 0.1) { const x = ex + (p[0] - ex) * k, y = ey + (p[1] - ey) * k, z = ez + (p[2] - ez) * k; assert.ok(!(Math.abs(z) < 0.5 && Math.abs(x) < 0.55 * tall && y < 1.15 * tall), `arm in the lane: ${what}`); }
    }
  }
});
