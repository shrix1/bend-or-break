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

const CELL = 0.0125, X0 = -0.62, Y0 = 0.006, NX = 100, NY = 104;
/** a body as a list of points, each with the part it belongs to: work it out once, ask it many questions */
export interface Cells { xy: Float32Array; part: Uint8Array; names: string[] }
/** shrink = how much of the outline is let off all round */
export function cells(body: Part[], shrink = 0): Cells {
  const owner = new Uint8Array(NX * NY).fill(255); let n = 0;
  // later parts first, so that the first in the list wins, as if one asked them in order
  for (let k = body.length - 1; k >= 0; k--) {
    const p = body[k], r = p.r - shrink; if (r <= 0) continue; const [ax, ay] = p.a, [bx, by] = p.b, dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, rr = r * r;
    const c0 = Math.max(0, Math.ceil((Math.min(ax, bx) - r - X0) / CELL)), c1 = Math.min(NX - 1, Math.floor((Math.max(ax, bx) + r - X0) / CELL)), r0 = Math.max(0, Math.ceil((Math.min(ay, by) - r - Y0) / CELL)), r1 = Math.min(NY - 1, Math.floor((Math.max(ay, by) + r - Y0) / CELL));
    for (let i = r0; i <= r1; i++) for (let c = c0; c <= c1; c++) { const x = X0 + c * CELL, y = Y0 + i * CELL, t = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l)) : 0, ex = x - ax - t * dx, ey = y - ay - t * dy; if (ex * ex + ey * ey < rr) { const q = i * NX + c; if (owner[q] === 255) n++; owner[q] = k; } }
  }
  const xy = new Float32Array(n * 2), part = new Uint8Array(n); let w = 0; for (let q = 0; q < owner.length; q++) if (owner[q] !== 255) { xy[w * 2] = X0 + (q % NX) * CELL; xy[w * 2 + 1] = Y0 + Math.floor(q / NX) * CELL; part[w++] = owner[q]; }
  return { xy, part, names: body.map((b) => b.name) };
}
export function ruleCells(c: Cells, bars: readonly Bar[]): Ruling {
  const n = c.part.length, hits = new Map<number, { n: number; x: number; y: number }>(); let inside = 0, gap = 9, near = 0, at: [number, number] = [0, 0];
  for (let i = 0; i < n; i++) {
    const x = c.xy[i * 2], y = c.xy[i * 2 + 1]; let d = 9; for (const b of bars) { const e = toSegment(x, y, b.x1, b.y1, b.x2, b.y2) - b.w / 2; if (e < d) d = e; }
    if (d < gap) { gap = d; near = c.part[i]; at = [x, y]; } if (d <= 0) { inside++; const h = hits.get(c.part[i]) ?? { n: 0, x: 0, y: 0 }; h.n++; h.x += x; h.y += y; hits.set(c.part[i], h); }
  }
  let part = c.names[near] ?? '', most = 0; for (const [k, h] of hits) if (h.n > most) { most = h.n; part = c.names[k]; at = [h.x / h.n, h.y / h.n]; }
  return { share: n ? inside / n : 0, part, gap, at };
}
export const rule = (body: Part[], bars: readonly Bar[], shrink = 0): Ruling => ruleCells(cells(body, shrink), bars);
/** the same bars for the other lane */
export const flip = (bars: readonly Bar[]): Bar[] => bars.map((b) => ({ x1: -b.x2, y1: b.y2, x2: -b.x1, y2: b.y1, w: b.w }));
