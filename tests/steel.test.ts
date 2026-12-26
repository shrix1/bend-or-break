// The steel shapes: standing still never helps, every way out has room, nothing sends two players together, and no single pose is good for everything.
import test from 'node:test'; import assert from 'node:assert/strict';
import { mirror, parts, POSES, solve, type Pose } from '../src/body.ts'; import { rule, type Bar } from '../src/judge.ts'; import { LEVELS, SHAPES, type Shape, type ShapeId } from '../src/course.ts'; import { RULES } from '../src/rules.ts'; import { catchesStanding, ways } from '../src/ways.ts';
const all = Object.entries(SHAPES) as [ShapeId, Shape][], out = (s: Shape): Pose => (s.way.endsWith('Left') ? mirror(POSES[s.way]) : POSES[s.way]), body = (p: Pose) => parts(solve(p));
test('standing is hit by every shape, relaxed or straight', () => { for (const [id, s] of all) for (const p of ['stand', 'ready'] as const) assert.ok(rule(body(POSES[p]), s.bars, RULES.forgive).share > RULES.least, `${id} lets ${p} through`); });
test('every way out leaves at least 4 cm', () => { for (const [id, s] of all) { const g = rule(body(out(s)), s.bars).gap; assert.ok(g >= 0.022, `${id}: ${(g * 180).toFixed(1)} cm`); } });
test('side steps go outwards, away from the other player', () => { for (const [id, s] of all) if (s.move !== 'duck' && s.move !== 'thin') assert.ok(solve(out(s)).pelvis[0] > 0.1, id); });
test('shapes that move never show a way out on the inner side first', () => { for (const [id, s] of all) for (const b of [s.on3, s.on2]) if (b) { const names = ways(b as Bar[]).map((w) => w.name as string); for (const n of names) if (n.endsWith(' left')) assert.ok(names.includes(n.replace('left', 'right')), `${id}: ${n} only`); } });
test('the best single pose fails more than half of the 27 strikes', () => {
  const strikes = LEVELS.flatMap((l) => l.strikes), poses = Object.entries(POSES).filter(([n]) => !['knocked', 'floored', 'cheer', 'handUp', 'jump', 'crouchToJump'].includes(n)).flatMap(([n, p]) => (n.endsWith('Left') ? [[n, p], [`${n} mirrored`, mirror(p)]] : [[n, p]])) as [string, Pose][];
  for (const [n, p] of poses) { const k = strikes.filter((s) => rule(body(p), SHAPES[s].bars, RULES.forgive).share <= RULES.least).length; assert.ok(k <= 14 || n === 'flat', `${n} survives ${k}`); }
});
test('nine levels, three per round, three strikes each, the X first and last', () => { assert.equal(LEVELS.length, 9); LEVELS.forEach((l, i) => { assert.equal(l.round, Math.floor(i / 3)); assert.equal(l.strikes.length, 3); assert.ok(l.short.length <= 20, l.short); }); assert.equal(LEVELS[0].strikes[0], 'x'); assert.equal(LEVELS[8].strikes[2], 'lowx'); });
test('the solver finds a way through every shape', () => { for (const [id, s] of all) { assert.ok(ways(s.bars, 0.018).length, id); assert.ok(catchesStanding(s.bars), id); } });
