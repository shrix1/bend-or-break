/** Small sums that need neither a screen nor a scene. */
import { pack, type Pose, unpack } from './body.ts';
export const mix = (a: Pose, b: Pose, k: number): Pose => { const x = pack(a), y = pack(b); return unpack(x.map((v, i) => v + (y[i] - v) * k)); };
export const smooth = (t: number) => t * t * (3 - 2 * t);
export const pick = <X>(a: readonly X[]): X => a[Math.floor(Math.random() * a.length)];
export { flip } from './judge.ts';
