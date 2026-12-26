// The automatic resolution on made-up computers.
import test from 'node:test'; import assert from 'node:assert/strict'; import { Pace } from '../src/pace.ts';
/** plays `s` seconds on a computer that needs cost(scale) ms per picture; screens show at 60 a second at most, and only whole steps of it */
function play(p: Pace, now: { t: number }, s: number, cost: (scale: number) => number, whole = false) { const seen: number[] = [p.scale], end = now.t + s * 1000; while (now.t < end) { const c = cost(p.scale), ms = Math.max(16.7, whole ? Math.ceil(c / 16.7) * 16.7 : c); now.t += ms * 90; if (p.judge(ms, now.t)) seen.push(p.scale); } return seen; }
test('a fast computer keeps the sharp picture', () => assert.deepEqual(play(new Pace(1.5), { t: 0 }, 300, () => 9), [1.5]));
test('a slow computer gets fewer points until it runs smoothly, and does not swing', () => { const seen = play(new Pace(1.5), { t: 0 }, 600, (k) => 6 + 12 * k * k, true), last = seen.at(-1)!; assert.ok(last <= 1 && 6 + 12 * last * last < 21, seen.join(' ')); assert.ok(seen.length <= 10, seen.join(' ')); });
test('two steps that only help together are both taken', () => assert.ok(play(new Pace(1.5), { t: 0 }, 30, (k) => (k > 1 ? 30 : 12), true).at(-1)! <= 1));
test('held at 30 pictures a second by something else: the sharp picture comes back and stays', () => { const p = new Pace(1.5), now = { t: 0 }; assert.deepEqual(play(p, now, 60, () => 33.4), [1.5, 1.25, 1, 0.75, 1.5]); assert.deepEqual(play(p, now, 60, () => 9), [1.5]); });
test('busy for a while, then free again: sharp again', () => { const p = new Pace(1.5), now = { t: 0 }; play(p, now, 20, (k) => 10 + 14 * k * k); assert.ok(p.scale < 1.5); play(p, now, 120, () => 9); assert.equal(p.scale, 1.5); });
test('nothing is judged while loading', () => { const p = new Pace(1.5); assert.equal(p.judge(80, 1000), false); assert.equal(p.judge(80, 4000), false); assert.equal(p.judge(80, 5100), true); });
