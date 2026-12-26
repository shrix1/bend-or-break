/** After a hit the machine stamps the player's outline out of sheet steel, bent where the bar caught it, and hangs it on the wall. */
import * as THREE from 'three/webgpu';
import type { Part } from './body.ts';
import type { Bar } from './judge.ts';
import { draw } from './gfx.ts';

const W = 1.24, H = 1.3;
export function plate(body: Part[], bars: Bar[], at: [number, number], tall: number, colour: number, number: string): THREE.Mesh {
  const hex = `#${colour.toString(16).padStart(6, '0')}`;
  const map = draw(384, 402, (g) => {
    const k = 384 / W; g.setTransform(k, 0, 0, -k, 192, 402); g.lineCap = 'round';
    const run = (grow: number, c: string) => { g.strokeStyle = c; for (const p of body) { g.lineWidth = p.r * 2 + grow; g.beginPath(); g.moveTo(p.a[0], p.a[1]); g.lineTo(p.b[0] + 1e-4, p.b[1]); g.stroke(); } };
    run(0.02, '#101113'); run(-0.004, hex);
    g.globalCompositeOperation = 'source-atop'; g.lineCap = 'butt';
    for (const b of bars) { g.strokeStyle = '#141414'; g.lineWidth = b.w; g.beginPath(); g.moveTo(b.x1, b.y1); g.lineTo(b.x2, b.y2); g.stroke(); g.strokeStyle = '#ffc400'; g.setLineDash([0.05, 0.05]); g.stroke(); g.setLineDash([]); }
    g.setTransform(1, 0, 0, 1, 0, 0); const chest = body.find((p) => p.name === 'Belly')!; g.fillStyle = '#fff'; g.font = '900 44px BOB'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(number, 192 + ((chest.a[0] + chest.b[0]) / 2) * k, 402 - ((chest.a[1] + chest.b[1]) / 2) * k);
  });
  const geo = new THREE.PlaneGeometry(W * tall, H * tall, 60, 62); geo.translate(0, (H * tall) / 2, 0);
  // fold along the bar that did it
  let best: Bar | null = null, d = 9; for (const b of bars) { const dx = b.x2 - b.x1, dy = b.y2 - b.y1, l = Math.hypot(dx, dy) || 1, q = Math.abs(((at[0] - b.x1) * dy - (at[1] - b.y1) * dx) / l); if (q < d) { d = q; best = b; } }
  if (best) {
    const dx = best.x2 - best.x1, dy = best.y2 - best.y1, l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l; let nx = -uy, ny = ux; if (ny < 0 || (Math.abs(ny) < 0.05 && nx * at[0] < 0)) { nx = -nx; ny = -ny; }
    const p = geo.attributes.position, a = 0.78;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i) / tall - best.x1, y = p.getY(i) / tall - best.y1, s = x * nx + y * ny, u = x * ux + y * uy; if (s > 0) { const soft = Math.min(1, s / 0.06), ang = a * soft, c = Math.cos(ang), n = Math.sin(ang); p.setXYZ(i, (best.x1 + ux * u + nx * s * c) * tall, (best.y1 + uy * u + ny * s * c) * tall, s * n * tall); } }
    geo.computeVertexNormals();
  }
  const m = new THREE.MeshPhysicalNodeMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, metalness: 0.25, roughness: 0.34, clearcoat: 0.6, clearcoatRoughness: 0.25, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.16 });
  const mesh = new THREE.Mesh(geo, m); mesh.castShadow = true; mesh.receiveShadow = true;
  // a second skin behind it gives the sheet some thickness
  const back = new THREE.Mesh(geo, new THREE.MeshStandardNodeMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, color: 0x222222, metalness: 0.6, roughness: 0.5 })); back.position.z = -0.022; mesh.add(back);
  return mesh;
}
