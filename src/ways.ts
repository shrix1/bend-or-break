/** Which poses get a body past these bars? Used to prove that every obstacle can be beaten, and by the dummy to decide what to do. */
import { mirror, parts, POSES, solve, type Pose } from './body.ts';
import { type Bar, cells, ruleCells } from './judge.ts';
import { RULES } from './rules.ts';

export type WayName = 'duck' | 'squat' | 'tuck' | 'flat' | 'jump' | 'thin' | 'step left' | 'step right' | 'lean left' | 'lean right' | 'low left' | 'low right';
export interface Way { name: WayName; pose: Pose; /** free space in body heights */ gap: number; /** 1 = nothing, 5 = flat on the floor */ effort: number }
const ALL: [WayName, Pose, number][] = [
  ['duck', POSES.duck, 2], ['step left', POSES.stepLeft, 2], ['step right', mirror(POSES.stepLeft), 2], ['thin', POSES.thin, 2],
  ['lean left', POSES.leanLeft, 2.5], ['lean right', mirror(POSES.leanLeft), 2.5], ['squat', POSES.squat, 3], ['low left', POSES.lowLeft, 3.5], ['low right', mirror(POSES.lowLeft), 3.5],
  ['jump', POSES.jump, 3.6], ['tuck', POSES.tuck, 4], ['flat', POSES.flat, 5],
];
const BODY = new Map(ALL.map(([n, p]) => [n, cells(parts(solve(p)))])), STANDING = [POSES.stand, POSES.ready].map((p) => cells(parts(solve(p)), RULES.forgive));
/** all ways out, the easiest first; `room` = free space asked for, in body heights (0.02 is about 3.5 cm) */
export function ways(bars: Bar[], room = 0.02): Way[] {
  return ALL.map(([name, pose, effort]) => ({ name, pose, effort, gap: ruleCells(BODY.get(name)!, bars).gap })).filter((w) => w.gap >= room).sort((a, b) => a.effort - b.effort || b.gap - a.gap);
}
/** does somebody who just stands there get hit? */
export const catchesStanding = (bars: Bar[]) => STANDING.every((c) => ruleCells(c, bars).share > RULES.least * 2);
