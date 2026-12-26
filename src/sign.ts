/** Obstacles as warning signs: black on yellow, the steel and the way out. */
import type { Bar } from './judge.ts';
import { parts, solve, type Pose } from './body.ts';

/** svg drawing in body heights, x -0.62..0.62, y 0..1.32 */
export function figure(bars: Bar[], pose: Pose | null, o: { ink?: string; paper?: string; body?: string; steel?: string } = {}) {
  const ink = o.ink ?? '#141414', paper = o.paper ?? '#ffc400', body = o.body ?? ink, steel = o.steel ?? ink;
  const p = pose ? parts(solve(pose)) : [], f = (n: number) => +n.toFixed(3);
  const stick = (grow: number, c: string) => p.map((q) => `<path d="M${f(q.a[0])} ${f(q.a[1])}L${f(q.b[0] + 0.0001)} ${f(q.b[1])}" stroke="${c}" stroke-width="${f(q.r * 2 + grow)}"/>`).join('');
  return `<g transform="translate(.62 1.32) scale(1 -1)" fill="none" stroke-linecap="round"><g stroke-linecap="butt">${bars.map((b) => `<path d="M${f(b.x1)} ${f(b.y1)}L${f(b.x2)} ${f(b.y2)}" stroke="${steel}" stroke-width="${f(b.w)}"/>`).join('')}</g>${stick(0.045, paper)}${stick(0, body)}</g>`;
}
export function sign(bars: Bar[], pose: Pose | null, title = '') {
  return `<svg class="sign" viewBox="-.09 -.09 1.42 1.5" role="img" aria-label="${title}"><rect x="-.09" y="-.09" width="1.42" height="1.5" rx=".12" fill="#141414"/><rect x="-.06" y="-.06" width="1.36" height="1.44" rx=".095" fill="#ffc400"/><clipPath id="c"><rect x="0" y="0" width="1.24" height="1.32"/></clipPath><g clip-path="url(#c)">${figure(bars, pose)}</g></svg>`;
}
