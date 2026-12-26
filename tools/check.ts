/** Proof for the obstacle set: standing always fails, the intended way works with room to spare, and no single pose is good for everything. */
import { POSES, mirror, parts, solve, type Pose, type PoseName } from '../src/body.ts'; import { rule } from '../src/judge.ts'; import { LEVELS, SHAPES, type ShapeId } from '../src/course.ts'; import { RULES } from '../src/rules.ts';
const right = (n: PoseName): Pose => (n.endsWith('Left') ? mirror(POSES[n]) : POSES[n]);
const body = (p: Pose) => parts(solve(p));
const all: [string, Pose][] = [['ready', POSES.ready], ['flat', POSES.flat], ['duck', POSES.duck], ['squat', POSES.squat], ['tuck', POSES.tuck], ['thin', POSES.thin], ['side-on', POSES.side], ...(['leanLeft', 'stepLeft', 'lungeLeft', 'lowLeft'] as const).flatMap((n) => [[n.replace('Left', ' out'), mirror(POSES[n])], [n.replace('Left', ' in'), POSES[n]]] as [string, Pose][])];
const pass = new Map<string, Set<string>>(); let bad = 0;
for (const [id, s] of Object.entries(SHAPES)) {
  const hit = (p: Pose) => rule(body(p), s.bars, RULES.forgive).share, stand = { share: Math.min(hit(POSES.stand), hit(POSES.ready)) }, way = rule(body(right(s.way)), s.bars);
  const ok = all.map(([n, p]) => [n, rule(body(p), s.bars).gap] as const).filter(([n]) => hit(all.find((x) => x[0] === n)![1]) <= RULES.least).sort((a, b) => b[1] - a[1]);
  for (const [n] of ok) pass.set(n, (pass.get(n) ?? new Set()).add(id));
  const fail = stand.share < RULES.least * 2 || way.gap < 0.025; bad += +fail;
  console.log(`${fail ? 'BAD ' : 'ok  '} ${id.padEnd(9)} standing ${(stand.share * 100).toFixed(0).padStart(2)}% in steel | ${s.way.padEnd(9)} room ${(way.gap * 180).toFixed(0).padStart(3)} cm ${way.gap < 0.02 ? `(${way.part})` : ''} | also: ${ok.filter(([n]) => n !== s.way.replace('Left', ' out')).map(([n, g]) => `${n} ${(g * 180).toFixed(0)}`).slice(0, 5).join(', ')}`);
}
const used = LEVELS.flatMap((l) => l.strikes);
console.log('\nalways the same pose, share of the 27 strikes it survives:');
for (const [n, set] of [...pass].sort((a, b) => used.filter((u) => b[1].has(u)).length - used.filter((u) => a[1].has(u)).length)) console.log(`  ${n.padEnd(10)} ${used.filter((u) => set.has(u)).length} of ${used.length}`);
const moves = new Map<string, number>(); for (const u of used) moves.set(SHAPES[u as ShapeId].move, (moves.get(SHAPES[u as ShapeId].move) ?? 0) + 1); console.log('moves asked for:', [...moves].map(([m, n]) => `${m} ${n}`).join(', '));
process.exitCode = bad ? 1 : 0;
