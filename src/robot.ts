/** A big industrial arm. Two links, a turntable, a wrist that keeps the gate upright. */
import * as THREE from 'three/webgpu';
import { darkSteel, YELLOW } from './steel.ts';
import { draw, rgb, T } from './gfx.ts';

const L1 = 2.45, L2 = 2.55;
/** dog-bone plate between two joints, along +Y */
function link(len: number, r0: number, r1: number, waist: number, deep: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.absarc(0, 0, r0, Math.PI * 1.0, Math.PI * 2.0, false);
  s.bezierCurveTo(r0, len * 0.2, waist, len * 0.25, waist, len * 0.5);
  s.bezierCurveTo(waist, len * 0.75, r1, len * 0.85, r1, len);
  s.absarc(0, len, r1, 0, Math.PI, false);
  s.bezierCurveTo(-r1, len * 0.85, -waist, len * 0.75, -waist, len * 0.5);
  s.bezierCurveTo(-waist, len * 0.25, -r0, len * 0.2, -r0, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: deep, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.035, bevelSegments: 4, curveSegments: 30 });
  g.translate(0, 0, -deep / 2);
  return g;
}
const drum = (r: number, l: number, m: THREE.Material) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, l, 48), m); c.rotation.x = Math.PI / 2; c.castShadow = c.receiveShadow = true; return c; };

export class Robot {
  readonly root = new THREE.Group();
  private readonly turn = new THREE.Group(); private readonly low = new THREE.Group(); private readonly high = new THREE.Group(); private readonly wrist = new THREE.Group();
  readonly target = new THREE.Vector3();
  constructor(name: string) {
    const shell = new THREE.MeshPhysicalNodeMaterial({ roughness: 0.38, metalness: 0, clearcoat: 0.5, clearcoatRoughness: 0.3 });
    const n = T.mx_fractal_noise_float(T.positionLocal.mul(5), 3); shell.colorNode = rgb(0xdedbd2).mul(T.float(0.94).add(n.mul(0.1)));
    const dark = darkSteel(0x232527, 0.4, 0.55), cap = new THREE.MeshPhysicalNodeMaterial({ roughness: 0.4, clearcoat: 0.4 }); cap.colorNode = rgb(YELLOW);
    const mesh = (g: THREE.BufferGeometry, m: THREE.Material, to: THREE.Object3D) => { const x = new THREE.Mesh(g, m); x.castShadow = x.receiveShadow = true; to.add(x); return x; };
    mesh(new THREE.CylinderGeometry(0.72, 0.8, 0.22, 56), dark, this.root).position.y = 0.11;
    mesh(new THREE.CylinderGeometry(0.6, 0.62, 0.3, 56), shell, this.root).position.y = 0.37;
    this.root.add(this.turn);
    mesh(new THREE.CylinderGeometry(0.52, 0.56, 0.16, 56), dark, this.turn).position.y = 0.6;
    const house = mesh(link(0.52, 0.5, 0.42, 0.42, 0.62), shell, this.turn); house.position.y = 0.72;
    // shoulder
    this.low.position.set(0, 1.24, 0); this.turn.add(this.low);
    for (const z of [-0.43, 0.43]) mesh(link(L1, 0.35, 0.27, 0.19, 0.13), shell, this.low).position.z = z;
    this.low.add(drum(0.29, 1.16, dark)); const c1 = drum(0.17, 1.2, cap); this.low.add(c1);
    const ram = mesh(new THREE.CylinderGeometry(0.075, 0.075, L1 * 0.62, 24), dark, this.low); ram.position.set(-0.05, L1 * 0.47, 0); const rod = mesh(new THREE.CylinderGeometry(0.042, 0.042, L1 * 0.5, 20), darkSteel(0xb9bbb8, 0.2, 0.95), this.low); rod.position.set(-0.05, L1 * 0.68, 0);
    // elbow
    this.high.position.set(0, L1, 0); this.low.add(this.high);
    mesh(link(L2 * 0.44, 0.3, 0.2, 0.24, 0.5), shell, this.high);
    mesh(new THREE.CylinderGeometry(0.105, 0.17, L2 * 0.6, 36), shell, this.high).position.y = L2 * 0.68;
    mesh(new THREE.CylinderGeometry(0.182, 0.182, 0.1, 36), cap, this.high).position.y = L2 * 0.4;
    this.high.add(drum(0.235, 1.12, dark)); this.high.add(drum(0.135, 1.16, cap));
    const label = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.24), new THREE.MeshStandardNodeMaterial({ map: draw(512, 200, (g) => { g.fillStyle = '#16181a'; g.font = '900 170px BOB'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, 256, 108); }), transparent: true, roughness: 0.5 })); label.position.set(0, L2 * 0.2, 0.29); label.rotation.z = Math.PI / 2; this.high.add(label);
    // cables
    for (const [r, z] of [[0.028, 0.2], [0.022, 0.1], [0.022, 0.29]]) { const c = new THREE.CatmullRomCurve3([[-0.2, L1 * 0.72 - L1, z], [-0.46, -0.32, z], [-0.5, 0.18, z], [-0.33, 0.62, z], [-0.2, L2 * 0.5, z * 0.7]].map((p) => new THREE.Vector3(...(p as [number, number, number])))); mesh(new THREE.TubeGeometry(c, 40, r, 10), dark, this.high); }
    // wrist and the plate that holds the gate
    this.root.add(this.wrist);
    mesh(new THREE.SphereGeometry(0.15, 32, 24), dark, this.wrist);
    const neck = mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.3, 32), shell, this.wrist); neck.rotation.x = Math.PI / 2; neck.position.z = 0.14;
    const plate = mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.06, 40), cap, this.wrist); plate.rotation.x = Math.PI / 2; plate.position.z = 0.3;
    this.root.traverse((o) => { o.frustumCulled = false; });
  }
  /** the end of the arm: hang tools in here, +z points to the camera */
  get hand() { return this.wrist; }
  /** put the plate behind this point (world space); `turn` tips the tool that hangs on the wrist */
  hold(p: THREE.Vector3, turn?: THREE.Quaternion) {
    if (turn) this.wrist.quaternion.copy(turn); else this.wrist.quaternion.identity();
    this.target.copy(p);
    const w = this.root.worldToLocal(p.clone()); w.z -= 0.36;
    const yaw = Math.atan2(-w.z, w.x); this.turn.rotation.y = yaw;
    const flat = Math.hypot(w.x, w.z), up = w.y - 1.24, d = Math.min(L1 + L2 - 0.02, Math.hypot(flat, up));
    const lift = Math.atan2(up, flat), a = Math.acos((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d)), b = Math.acos((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2));
    // links point along +Y; the arm works in the x-y plane of the turntable
    this.low.rotation.z = lift + a - Math.PI / 2; this.high.rotation.z = -(Math.PI - b);
    this.wrist.position.copy(w);
  }
}
