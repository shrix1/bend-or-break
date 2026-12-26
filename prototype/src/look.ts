// test page for the pictures only: ?mood=0..2&pose=..&z=..
import * as THREE from 'three/webgpu';
import { Gfx } from './gfx.ts'; import { Hall, LANE } from './hall.ts'; import { Dummy } from './dummy.ts'; import { Frame, GATE } from './frame.ts'; import { Robot } from './robot.ts'; import { Lane } from './steel.ts'; import { POSES, mirror } from './body.ts'; import { rule } from './judge.ts';
const Q = new URLSearchParams(location.search), num = (k: string, d: number) => Number(Q.get(k) ?? d);
await document.fonts.load('900 40px BOB');
const g = new Gfx(); await g.init(document.querySelector('canvas')!);
const hall = new Hall(g.scene, [0xe23a22, 0x1f5fe0]); hall.environment(g.renderer); hall.set(num('mood', 0));
const X = [{ x1: -0.6, y1: 1.2, x2: 0.6, y2: 0.42, w: 0.07 }, { x1: 0.6, y1: 1.2, x2: -0.6, y2: 0.42, w: 0.07 }];
[-1, 1].forEach((s, i) => { const tall = i ? 1.72 : 1.8, lane = new Lane(), d = new Dummy(tall, i ? 0x1f5fe0 : 0xe23a22, String(i + 1), lane), f = new Frame(tall, lane), r = new Robot(i ? 'BREAK' : 'BEND');
  const at = s * LANE; d.root.position.x = at; f.root.position.set(at, 0, num('z', -1.6)); f.guide.position.x = at; r.root.position.set(s * 3.05, 0, -3.1); g.scene.add(d.root, f.root, f.guide, r.root);
  f.shape(X, 0); f.aim(X, at); f.heat.value = hall.mood.heat; lane.warn.value = 1; lane.line.value = num('line', 1);
  const p = (POSES as any)[Q.get(i ? 'pose2' : 'pose') ?? 'ready']; d.pose(i ? mirror(p) : p);
  r.hold(new THREE.Vector3(at, GATE.top * tall, num('z', -1.6)));
  console.log('ruling', i + 1, JSON.stringify(rule(d.outline(new THREE.Vector3(0, 1.3, 5.6)), X))); });
g.camera.position.set(0, 1.3, 5.6); g.camera.lookAt(0, 1.13, 0); g.camera.fov = 31.5;
g.size(innerWidth, innerHeight, num('dpr', 1)); await g.build(); g.u.exposure.value = hall.mood.exposure;
let n = 0; const T0 = performance.now(); g.renderer.setAnimationLoop(() => { g.render(); if (++n === 40) (window as any).ready = true; (window as any).fps = (n / (performance.now() - T0)) * 1000; });
