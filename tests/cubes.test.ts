/** Every pattern the cubes can build: standing still is hit, there is a good way out, and no way out comes three times in a row. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { type Bar, rule, toSegment } from '../src/judge.ts';
import { catchesStanding, ways } from '../src/ways.ts';
import { parts, solve, type Pose, type V3 } from '../src/body.ts';
import { RULES } from '../src/rules.ts';
import { barsOf, CELL, cubesOf, landing, LEVELS, mirrorRuns, type Pattern, type PatternId, PATTERNS, PAUSE, SUDDEN } from '../src/modes/cubes/patterns.ts';

const all = Object.entries(PATTERNS) as [PatternId, Pattern][], MAX = 24;
/** the body as the camera of the hall sees it, flattened into the players' plane, in the lane at `x` metres (the same as Dummy.outline) */
const seen = (pose: Pose, x: number, tall: number) => { const ex = -x / tall, ey = 1.3 / tall, ez = 5.75 / tall, f = (v: V3): [V3, number] => { const k = ez / (ez - v[2]); return [[ex + (v[0] - ex) * k, ey + (v[1] - ey) * k, 0], k]; }; return parts(solve(pose)).map((p) => { const [a, k] = f(p.a), [b] = f(p.b); return { ...p, a, b, r: p.r * k }; }); };
const flip = (bars: Bar[]): Bar[] => bars.map((b) => ({ ...b, x1: -b.x1, x2: -b.x2 }));
const top = (b: Bar) => Math.max(b.y1, b.y2) + b.w / 2;

for (const [id, p] of all) test(`cubes: ${id}`, () => {
  const bars = barsOf(p.runs), out = ways(bars);
  assert.ok(catchesStanding(bars), 'whoever just stands there is hit');
  assert.ok(out.length && out[0].name === p.way && out[0].gap >= 0.02, `easiest way out is ${out[0]?.name} (${out[0]?.gap.toFixed(3)}), meant is ${p.way}`);
  assert.ok(!/left/.test(p.way), 'written for the right lane: never towards the other player');
  for (const runs of [p.runs, p.on2, p.on3]) {
    if (!runs) continue; const b = barsOf(runs); assert.ok(b.length > 0 && b.length <= MAX, `${b.length} bars`); assert.equal(runs.length, p.runs.length); runs.forEach((r, i) => assert.equal(r.n, p.runs[i].n, 'cubes neither come nor go'));
    for (const q of b) for (const x of [q.x1, q.x2]) assert.ok(Math.abs(x) + q.w / 2 <= 0.611 && top(q) <= 1.34 && Math.min(q.y1, q.y2) - q.w / 2 >= -0.001, 'inside the lane');
    // the steel one sees is where the bars are
    const c = cubesOf(runs); for (const [x, y] of c) assert.ok(Math.min(...b.map((q) => toSegment(x, y, q.x1, q.y1, q.x2, q.y2) - q.w / 2)) < 0, 'a cube without a bar'); c.forEach((m, i) => c.slice(i + 1).forEach((n) => assert.ok(Math.hypot(m[0] - n[0], m[1] - n[1]) > CELL * 0.92, 'two cubes in one place')));
  }
  assert.ok(cubesOf(p.runs).length <= 44, 'a lane has room for 44 cubes, two waves in two lanes fly at once');
  if (p.jump || p.way === 'jump') { assert.ok(p.jump && p.way === 'jump'); for (const b of bars) assert.ok(top(b) <= 0.16, 'only cubes on the floor'); }
  if (p.move === 'drop') assert.equal(ways(barsOf(p.on2!))[0].name, 'duck', 'from a crouch one can still jump');
  // the left lane: exactly the mirror image
  const left = barsOf(mirrorRuns(p.runs)), want = flip(bars); for (const [x, y] of [[0.1, 0.2], [-0.3, 0.7], [0.45, 1.1], [-0.52, 0.05], [0, 0.6]]) { const d = (l: Bar[]) => Math.min(...l.map((b) => toSegment(x, y, b.x1, b.y1, b.x2, b.y2) - b.w / 2)); assert.ok(Math.abs(d(left) - d(want)) < 1e-9); }
  // seen from the real camera the way out is still good, in both lanes
  const way = out[0].pose; assert.ok(rule(seen(way, 1.4, 1.72), bars, RULES.forgive).share <= RULES.least, 'right lane'); const mir = ways(left)[0]; assert.ok(rule(seen(mir.pose, -1.4, 1.8), left, RULES.forgive).share <= RULES.least, 'left lane');
});

test('cubes: nine levels, short words, three ideas first', () => {
  assert.equal(LEVELS.length, 9); LEVELS.forEach((l, i) => { assert.equal(l.round, Math.floor(i / 3)); assert.ok(l.short.length <= 20 && l.name.length <= 16, l.short); assert.ok(l.tasks.length >= 2 && l.tasks.length <= 3); });
  const first = LEVELS.slice(0, 3).map((l) => PATTERNS[l.tasks[0].any[0]].way); assert.deepEqual(first, ['duck', 'flat', 'jump']);
  const used = new Set([...LEVELS.flatMap((l) => l.tasks.flatMap((t) => [...t.any, ...(t.then ?? [])])), ...SUDDEN]); for (const [id] of all) assert.ok(used.has(id), `${id} never comes`);
});
test('cubes: never the same way out three times in a row, whatever is drawn', () => {
  for (const r of [0, 1, 2]) {
    const row = LEVELS.filter((l) => l.round === r).flatMap((l) => l.tasks.flatMap((t) => [t.any, ...(t.then ? [t.then] : [])])).map((ids) => new Set(ids.map((id) => PATTERNS[id].way)));
    assert.ok(row.length >= 9 && row.length <= 10); for (let i = 2; i < row.length; i++) for (const w of row[i]) assert.ok(!(row[i - 1].has(w) && row[i - 2].has(w)), `round ${r}, strike ${i + 1}: ${w} for the third time`);
  }
});
test('cubes: time to read and to get up', () => {
  for (let n = 1; n < 10; n++) for (let i = 0; i < n; i++) assert.ok(landing(i, n) > 1.1, 'from 1 on nothing changes');
  assert.ok(PAUSE * 0.88 >= 2, 'two seconds after lying on the floor'); for (const l of LEVELS) for (const t of l.tasks) if (t.then) assert.ok(t.any.every((id) => !PATTERNS[id].jump) && t.then.every((id) => PATTERNS[id].jump), 'down, then up');
  assert.match(LEVELS.find((l) => l.tasks.some((t) => t.any.some((id) => PATTERNS[id].move === 'drop')))!.short, /DROP ON 1/);
});
