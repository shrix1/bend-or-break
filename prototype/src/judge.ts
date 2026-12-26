/** Does the body touch the steel? The same question the real game asks of the camera silhouette. */
import type { Part } from './body.ts';

export interface Bar { x1: number; y1: number; x2: number; y2: number; w: number }

export function toSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number) {
  const dx = x2 - x1, dy = y2 - y1, l = dx * dx + dy * dy;
  const t = l ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / l)) : 0;
  return Math.hypot(px - x1 - t * dx, py - y1 - t * dy);
}

export interface Ruling {
  /** share of the visible body that is inside a bar, 0 to 1 */
  share: number;
  /** the part with most of it inside, or the one nearest to a bar */
  part: string;
  /** clear distance between body and steel in body heights; below 0 when touching */
  gap: number;
  /** where on the body, for the picture */
  at: [number, number];
}

const CELL = 0.0125;
/** shrink = how much of the outline is forgiven all round */
export function rule(body: Part[], bars: Bar[], shrink = 0): Ruling {
  let inside = 0, all = 0, gap = 9, nearest = '', at: [number, number] = [0, 0];
  const hits = new Map<string, { n: number; x: number; y: number }>();
  for (let y = 0.006; y < 1.3; y += CELL) {
    for (let x = -0.62; x < 0.62; x += CELL) {
      let name = '';
      for (const p of body) {
        if (toSegment(x, y, p.a[0], p.a[1], p.b[0], p.b[1]) < p.r - shrink) { name = p.name; break; }
      }
      if (!name) continue;
      all++;
      let d = 9;
      for (const b of bars) d = Math.min(d, toSegment(x, y, b.x1, b.y1, b.x2, b.y2) - b.w / 2);
      if (d < gap) { gap = d; nearest = name; if (d > 0) at = [x, y]; }
      if (d <= 0) {
        inside++;
        const h = hits.get(name) ?? { n: 0, x: 0, y: 0 };
        h.n++; h.x += x; h.y += y; hits.set(name, h);
      }
    }
  }
  let part = nearest, most = 0;
  for (const [n, h] of hits) if (h.n > most) { most = h.n; part = n; at = [h.x / h.n, h.y / h.n]; }
  return { share: all ? inside / all : 0, part, gap, at };
}
export const flip = (bars: Bar[]): Bar[] => bars.map((b) => ({ x1: -b.x2, y1: b.y2, x2: -b.x1, y2: b.y1, w: b.w }));
