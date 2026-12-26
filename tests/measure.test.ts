// The referee and the measuring for people, on made-up camera pictures: a body model drawn as a mask, the way the tracker hands it over.
import test from 'node:test'; import assert from 'node:assert/strict';
import { mirror, parts, POSES, solve, type Pose } from '../src/body.ts'; import { advise, handsUp, height, J, JUMP, lift, measure, outside, rest, ruleSeen, type Seen, type Fit, stands, wentDown } from '../src/camera/measure.ts'; import { toSegment } from '../src/judge.ts'; import { SHAPES } from '../src/course.ts'; import { RULES } from '../src/rules.ts'; import { flip, mix } from '../src/game-math.ts';

const FIT: Fit = { h: 0.6, x: 0.45, floor: 0.9 };
/** what the camera would see of a pose */
function picture(p: Pose, f = FIT, box: [number, number, number, number] = [0, 0, 1.013, 1]): Seen {
  const j = solve(p), body = parts(j), gw = 90, gh = 88, mask = new Uint8Array(gw * gh), joints = new Float32Array(99), put = (k: number, v: readonly number[]) => { joints[k * 3] = f.x + v[0] * f.h; joints[k * 3 + 1] = f.floor - v[1] * f.h; joints[k * 3 + 2] = joints[k * 3 + 1] < 0.985 ? 0.95 : 0.2; };
  for (let r = 0; r < gh; r++) for (let c = 0; c < gw; c++) { const x = (box[0] + ((c + 0.5) / gw) * box[2] - f.x) / f.h, y = (f.floor - (box[1] + ((r + 0.5) / gh) * box[3])) / f.h; if (body.some((q) => toSegment(x, y, q.a[0], q.a[1], q.b[0], q.b[1]) < q.r)) mask[r * gw + c] = 255; }
  put(J.nose, [j.head[0], j.head[1], 0]); put(J.earL, [j.head[0] - 0.04, j.head[1] + 0.005]); put(J.earR, [j.head[0] + 0.04, j.head[1] + 0.005]); put(J.shL, [j.sl[0], j.sl[1] - 0.02]); put(J.shR, [j.sr[0], j.sr[1] - 0.02]); put(J.elL, j.el); put(J.elR, j.er); put(J.wrL, j.hl); put(J.wrR, j.hr); put(J.inL, j.hl); put(J.inR, j.hr); put(J.hipL, [j.pl[0], j.pl[1] - 0.015]); put(J.hipR, [j.pr[0], j.pr[1] - 0.015]); put(J.knL, j.kl); put(J.knR, j.kr); put(J.anL, j.fl); put(J.anR, j.fr); put(J.heL, j.fl); put(J.heR, j.fr); put(J.toL, [j.fl[0] - 0.03, j.fl[1] - 0.02]); put(J.toR, [j.fr[0] + 0.03, j.fr[1] - 0.02]);
  return { at: 0, joints, box, mask, gw, gh };
}
const hit = (p: Pose, id: keyof typeof SHAPES, f = FIT) => ruleSeen(picture(p, f), f, SHAPES[id].bars).share > RULES.least;

test('height is measured within 5 percent, wherever somebody stands', () => {
  for (const f of [FIT, { h: 0.5, x: 0.5, floor: 0.82 }, { h: 0.75, x: 0.4, floor: 0.97 }]) { const m = measure(picture(POSES.stand, f)); assert.ok(m.upright, 'upright'); assert.ok(Math.abs(m.h / f.h - 1) < 0.05, `h ${m.h} instead of ${f.h}`); assert.ok(Math.abs(m.floor - f.floor) < 0.03 * f.h + 0.02); assert.ok(Math.abs(m.x - f.x) < 0.02); }
});
test('height is still right when the legs are not in the picture', () => { const f = { h: 0.95, x: 0.5, floor: 1.38 }, m = measure(picture(POSES.stand, f)); assert.ok(!m.feet); assert.ok(m.upright); assert.ok(Math.abs(m.h / f.h - 1) < 0.08, `h ${m.h}`); });
test('nobody is measured while ducking, lying or leaning', () => { for (const n of ['squat', 'tuck', 'flat', 'leanLeft', 'duck'] as const) assert.equal(measure(picture(POSES[n])).upright, false, n); });
test('every steel shape: standing is hit, the way out is clear, in camera pictures too', () => {
  for (const [id, s] of Object.entries(SHAPES) as [keyof typeof SHAPES, (typeof SHAPES)[keyof typeof SHAPES]][]) { const way = s.way.endsWith('Left') ? mirror(POSES[s.way]) : POSES[s.way]; assert.ok(hit(POSES.stand, id), `${id}: standing has to be hit`); assert.ok(!hit(way, id), `${id}: ${s.way} has to be clear`); }
});
test('both lanes get the same task', () => { const f = { ...FIT, x: 1.33 }, box: [number, number, number, number] = [0.765, 0, 1.013, 1]; for (const s of Object.values(SHAPES)) { const way = s.way.endsWith('Left') ? POSES[s.way] : POSES[s.way], seen = picture(way, f, box); assert.ok(ruleSeen(seen, f, flip(s.bars)).share <= RULES.least); } });
test('tall and short people get the same ruling', () => { for (const h of [0.45, 0.6, 0.8]) { const f = { h, x: 0.5, floor: 0.95 }; assert.ok(hit(POSES.stand, 'beam', f)); assert.ok(!hit(POSES.duck, 'beam', f)); } });
test('touching by less than the forgiven margin is no hit, more is', () => { const beam = (y: number) => [{ x1: -0.6, y1: y, x2: 0.6, y2: y, w: 0.08 }], s = picture(POSES.stand); let top = 0; for (let y = 1.2; y > 0.9; y -= 0.002) if (ruleSeen(s, FIT, beam(y)).share > RULES.least) { top = y; break; } assert.ok(top > 0.98 && top < 1.03, `first hit with the beam at ${top.toFixed(3)}`); });
test('the part that is called out is the part that was hit', () => { assert.match(ruleSeen(picture(POSES.stand), FIT, [{ x1: -0.6, y1: 0.95, x2: 0.6, y2: 0.95, w: 0.08 }]).part, /Head|Neck/); assert.match(ruleSeen(picture(POSES.wide), FIT, [{ x1: -0.45, y1: 0.2, x2: -0.45, y2: 1.2, w: 0.08 }]).part, /Left hand/); });
test('a jump is seen with and without feet in the picture', () => { const s = picture(POSES.jump); assert.ok(lift(s, FIT) > JUMP); assert.ok(lift(picture(POSES.stand), FIT) < JUMP * 0.5); for (const n of ['handUp', 'cheer', 'ready', 'thin', 'crouchToJump'] as const) assert.ok(lift(picture(POSES[n]), FIT) < JUMP * 0.6, `${n} is no jump`); const f = { h: 0.95, x: 0.5, floor: 1.38 }; assert.ok(lift(picture(POSES.jump, f), f) > JUMP); assert.ok(lift(picture(POSES.stand, f), f) < JUMP * 0.5); });
test('stretching with both feet on the floor is no jump, whatever somebody did while waiting', () => {
  const wait = picture(mix(POSES.stand, POSES.duck, 0.22)), f: Fit = { ...FIT }; f.rest = rest(wait, f); const tall = picture(POSES.stand); assert.ok((rest(tall, f).hip - f.rest.hip) > 0.02, 'the test itself'); assert.ok(lift(tall, f) < JUMP, `stretching gives ${lift(tall, f).toFixed(3)}`); assert.ok(lift(picture(POSES.jump), f) > JUMP);
});
test('halfway up counts as standing up, staying down does not', () => { for (const n of ['stand', 'ready', 'leanLeft', 'stepLeft', 'thin'] as const) assert.ok(stands(picture(POSES[n]), FIT), n); assert.ok(stands(picture(mix(POSES.stand, POSES.squat, 0.4)), FIT), 'knees bent'); for (const n of ['squat', 'tuck', 'flat', 'lowLeft'] as const) assert.ok(!stands(picture(POSES[n]), FIT), n); });
test('beside the lane is out, crouched or not; every honest way out is inside', () => {
  const at = (p: Pose, x: number) => outside(picture(p, { ...FIT, x: FIT.x + x * FIT.h }), FIT), side = (p: Pose) => outside(picture(p), FIT);
  for (const n of ['stand', 'duck', 'squat', 'tuck'] as const) for (const x of [0.75, 0.85, 0.95]) assert.ok(at(POSES[n], x) && at(POSES[n], -x), `${n} at ${x}`);
  for (const n of ['stepLeft', 'leanLeft', 'lowLeft', 'thin', 'squat', 'flat'] as const) assert.ok(!side(POSES[n]) && !side(mirror(POSES[n])), n); assert.ok(!at(POSES.flat, 0.5));
});
test('hands: left, right, both, none', () => { assert.equal(handsUp(picture(POSES.handUp), FIT.h), 'left'); assert.equal(handsUp(picture(mirror(POSES.handUp)), FIT.h), 'right'); assert.equal(handsUp(picture(POSES.cheer), FIT.h), 'both'); for (const p of ['stand', 'ready', 'duck', 'squat', 'stepLeft'] as const) assert.equal(handsUp(picture(POSES[p]), FIT.h), null, p); });
test('advice: one clear thing at a time', () => {
  const m = (h: number, x: number, floor: number) => ({ h, x, floor, upright: true, feet: true }), A = 16 / 9;
  assert.equal(advise(m(0.55, 0.6, 0.9), 120, 0, A / 2, 'left'), 'ok'); assert.equal(advise(m(0.55, 0.6, 0.9), 10, 0, A / 2, 'left'), 'dark'); assert.equal(advise(null, 120, 0, A / 2, 'left'), 'nobody'); assert.equal(advise(m(0.95, 0.5, 0.85), 120, 0, A / 2, 'left'), 'up'); assert.equal(advise(m(1.1, 0.5, 1.5), 120, 0, A / 2, 'left'), 'back');
  assert.equal(advise(m(0.3, 0.5, 0.7), 120, 0, A / 2, 'left'), 'closer'); assert.equal(advise(m(0.55, 0.1, 0.9), 120, 0, A / 2, 'left'), 'middle'); assert.equal(advise(m(0.55, 0.85, 0.9), 120, 0, A / 2, 'left'), 'apart'); assert.equal(advise(m(0.55, 0.89, 0.9), 120, 0, A, 'both'), 'ok');
});
test('whoever lies down below the picture counts as lying there, whoever walks away does not', () => {
  const f: Fit = { ...FIT }; f.rest = rest(picture(POSES.stand, f), f); const film = (a: Pose, b: Pose, s: number, upTo: number, side = 0) => Array.from({ length: 30 }, (_, i) => i * 66).filter((t) => t / 1000 <= s * upTo).map((t) => { const k = t / 1000 / s, q = { ...picture(mix(a, b, k), { ...f, x: f.x + side * k * f.h }), at: t }; return { s: q as Seen, f }; }).slice(-9);
  assert.ok(lift(picture(POSES.flat, f), f) <= 0, 'lying is no jump'); assert.ok(height(picture(POSES.stand, f), f) > 0.97); assert.ok(height(picture(POSES.flat, f), f) < 0.4);
  for (const [s, upTo] of [[0.6, 0.45], [0.6, 0.8], [1.2, 0.6], [2.5, 0.7]]) assert.ok(wentDown(film(POSES.stand, POSES.flat, s, upTo)), `down in ${s} s, out of sight after ${upTo * 100} percent of the way`);
  assert.equal(wentDown(film(POSES.stand, POSES.stand, 1, 1)), false, 'standing'); assert.equal(wentDown(film(POSES.stand, POSES.stand, 1, 1, -1)), false, 'walked out of the picture'); assert.equal(wentDown(film(POSES.stand, POSES.duck, 1.5, 0.35)), false, 'a small bow'); assert.equal(wentDown([]), false);
});
