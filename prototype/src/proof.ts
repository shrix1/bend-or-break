/** How many of the 27 strikes the best single pose survives; see check.ts for the full table. */
import { POSES, mirror, parts, solve, type Pose } from './body.ts'; import { rule } from './judge.ts'; import { LEVELS, SHAPES } from './course.ts'; import { RULES } from './match-rules.ts';
export function bestSinglePose(): number {
  const poses: Pose[] = Object.entries(POSES).filter(([n]) => !['knocked', 'floored', 'cheer', 'handUp'].includes(n)).flatMap(([n, p]) => (n.endsWith('Left') ? [p, mirror(p)] : [p]));
  const strikes = LEVELS.flatMap((l) => l.strikes);
  return Math.max(...poses.map((p) => { const body = parts(solve(p)); return strikes.filter((s) => rule(body, SHAPES[s].bars, RULES.forgive).share <= RULES.least).length; }));
}
