/** Materials that belong to the machine: hazard paint, bare and glowing steel. And the rule for where steel would hit a body. */
import * as THREE from 'three/webgpu';
import { type N, rgb, T } from './gfx.ts';

export const YELLOW = 0xffc400, BLACK = 0x141414;
/** how many bars one lane can show at once, for outlines and for the white part on a body */
export const MAXBARS = 24;

/** Bars of one lane as the shaders see them: in metres, in the plane the players stand in. */
export class Lane {
  readonly ends = Array.from({ length: MAXBARS }, () => new THREE.Vector4(0, -9, 0, -9));
  readonly half = Array.from({ length: MAXBARS }, () => new THREE.Vector4());
  readonly uEnds: N = T.uniformArray(this.ends); readonly uHalf: N = T.uniformArray(this.half);
  /** 0..1: how strongly the stripes show on a body, and how strongly the outline in the air shows */
  readonly warn: N = T.uniform(0); readonly line: N = T.uniform(0);
  /** where steel is, or will be: bars in body heights, for a lane whose middle is at x and whose player is `tall` metres high */
  aim(bars: readonly { x1: number; y1: number; x2: number; y2: number; w: number }[], x: number, tall: number) {
    for (let i = 0; i < MAXBARS; i++) { const b = bars[i]; if (b) { this.ends[i].set(x + b.x1 * tall, b.y1 * tall, x + b.x2 * tall, b.y2 * tall); this.half[i].x = (b.w * tall) / 2; } else { this.ends[i].set(0, -9, 0, -9); this.half[i].x = 0; } }
  }
  /** signed distance from a point in the players' plane to the nearest bar (negative = inside) */
  distance(p: N): N {
    let d: N = T.float(9);
    for (let i = 0; i < MAXBARS; i++) {
      const e = this.uEnds.element(i), a = e.xy, ab = e.zw.sub(a), ap = p.sub(a);
      const t = ap.dot(ab).div(ab.dot(ab).max(1e-5)).clamp(0, 1);
      d = d.min(ap.sub(ab.mul(t)).length().sub(this.uHalf.element(i).x));
    }
    return d;
  }
}
/** where the line of sight to this fragment crosses the players' plane (z = 0) */
export const onPlane = (): N => { const c = T.cameraPosition, p = T.positionWorld; return c.xy.add(p.xy.sub(c.xy).mul(c.z.div(c.z.sub(p.z)))); };
/** the part of a body that steel is about to hit: solid white, breathing twice a second, with a black edge. Nothing else in the hall looks like that. */
export const danger = (d: N, warn: N): { white: N; edge: N; light: N } => ({ white: T.smoothstep(0.004, -0.004, d).mul(warn), edge: T.smoothstep(0.024, 0.016, d.abs()).mul(warn), light: T.time.mul(Math.PI * 4).cos().mul(0.3).add(0.7) });
/** black and yellow stripes that travel */
export const stripes = (p: N, width = 0.075): N => { const s = p.x.add(p.y).div(width).add(T.time.mul(1.4)).fract(); const e = T.fwidth(s).max(0.02); return T.smoothstep(T.float(0.5).sub(e), T.float(0.5).add(e), s); };

/** hazard paint on steel, worn at random; `heat` turns it into glowing metal */
export function hazardPaint(heat: N, shade: N): THREE.MeshStandardNodeMaterial {
  const m = new THREE.MeshStandardNodeMaterial({ metalness: 0, roughness: 0.5 });
  const p = T.positionLocal.mul(T.modelScale), n = T.mx_fractal_noise_float(p.mul(9), 3), fine = T.mx_noise_float(p.mul(46));
  const s = p.y.add(p.x.mul(0.9)).add(p.z.mul(0.9)).div(0.24).fract();
  const e = T.fwidth(s).max(0.01), band = T.smoothstep(T.float(0.5).sub(e), T.float(0.5).add(e), s);
  const paint = T.mix(rgb(0x15130f), rgb(YELLOW), band).mul(T.float(0.92).add(n.mul(0.16)));
  const worn = T.smoothstep(0.36, 0.5, n.add(fine.mul(0.28)));
  const steel = rgb(0x6d6a64).mul(T.float(0.8).add(fine.mul(0.4)));
  m.colorNode = T.mix(T.mix(paint, steel, worn), rgb(0x0d0a09), heat).mul(shade);
  m.roughnessNode = T.mix(T.float(0.42).add(n.mul(0.2)), T.float(0.38), worn).add(heat.mul(0.3));
  m.metalnessNode = worn.mul(0.85).mul(heat.oneMinus());
  const crust = T.smoothstep(-0.55, 0.4, T.mx_fractal_noise_float(p.mul(5).add(T.vec3(0, T.time.mul(0.05), 0)), 3).add(fine.mul(0.22)));
  const glow = T.mix(rgb(0xff2a00).mul(0.9), rgb(0xffa030).mul(5.2), crust);
  m.emissiveNode = glow.mul(heat).mul(shade.mul(shade));
  return m;
}
export function darkSteel(tone = 0x2a2c2e, rough = 0.46, metal = 0.75): THREE.MeshStandardNodeMaterial {
  const m = new THREE.MeshStandardNodeMaterial({ metalness: metal });
  const n = T.mx_fractal_noise_float(T.positionLocal.mul(6), 3);
  m.colorNode = rgb(tone).mul(T.float(1).add(n.mul(0.25)));
  m.roughnessNode = T.float(rough).add(n.mul(0.16));
  return m;
}
