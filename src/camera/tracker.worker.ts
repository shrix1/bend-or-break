/**
 * Finds one player in camera pictures, away from the page so that the game never waits for it. Every player has a worker like this, and each looks at
 * its own part of the picture. Gives back joints, a small mask for the referee, and the player cut out of the room. Nothing leaves the computer.
 */
import { PoseLandmarker } from '@mediapipe/tasks-vision';
import { J, sticks } from './measure.ts';

/** height of the picture the tracker sees, and of the picture that is shown */
const LOOK = 352, SHOW = 900, CELL = 4, OVER = 0.07;
interface Eye { pose: PoseLandmarker; see: OffscreenCanvas; g: OffscreenCanvasRenderingContext2D; show: OffscreenCanvas; s: OffscreenCanvasRenderingContext2D; mask: OffscreenCanvas; m: OffscreenCanvasRenderingContext2D; last: Float32Array | null; size: number; box: [number, number, number, number]; /** the neighbour is painted over from this line on, for so many pictures */ edge: number; cover: number; /** pictures in a row that showed only the neighbour */ wrong: number }
let eye: Eye | null = null, lane = 0, light = 128, tick = 0; const tiny = new OffscreenCanvas(16, 9), tg = tiny.getContext('2d', { willReadFrequently: true })!;
const post = (m: unknown, t: Transferable[] = []) => (self as unknown as { postMessage(m: unknown, t: Transferable[]): void }).postMessage(m, t);

async function init(base: string, wasm: Blob, model: Blob, delegate: 'CPU' | 'GPU') {
  const wasmLoaderPath = `${base}${TRACK}/vision_wasm_module_internal.js`, loader = await import(wasmLoaderPath), wasmBinaryPath = URL.createObjectURL(wasm);
  // the library hands its loader over through a global and forgets it after the first use
  (self as unknown as { ModuleFactory: unknown }).ModuleFactory = loader.default;
  const pose = await PoseLandmarker.createFromOptions({ wasmLoaderPath, wasmBinaryPath }, { baseOptions: { modelAssetBuffer: new Uint8Array(await model.arrayBuffer()), delegate }, runningMode: 'VIDEO', numPoses: 1, outputSegmentationMasks: true, minPoseDetectionConfidence: 0.55, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5 }); URL.revokeObjectURL(wasmBinaryPath);
  // on the processor the picture is read back every time, so it had better live there
  const c = () => new OffscreenCanvas(8, 8), see = c(), show = c(), mask = c(); eye = { pose, see, g: see.getContext('2d', { willReadFrequently: delegate === 'CPU' })!, show, s: show.getContext('2d')!, mask, m: mask.getContext('2d')!, last: null, size: 0, box: [0, 0, 1, 1], edge: 0, cover: 0, wrong: 0 };
}

/** 0..1 for every cell: is it near enough to the skeleton to belong to the body? Bags on the wall and people behind do not. */
function nearBody(e: Eye, j: Float32Array, cw: number, ch: number, unit: number): Float32Array {
  const parts = sticks(j).map((q) => ({ ax: (q.a[0] - e.box[0]) * unit, ay: q.a[1] * unit, bx: (q.b[0] - e.box[0]) * unit, by: q.b[1] * unit, r: (q.r + 0.03) * e.size * unit })), out = new Float32Array(cw * ch), soft = 0.03 * e.size * unit;
  for (let r = 0; r < ch; r++) for (let c = 0; c < cw; c++) { const x = (c + 0.5) * CELL, y = (r + 0.5) * CELL; let d = 1e9; for (const p of parts) { const dx = p.bx - p.ax, dy = p.by - p.ay, l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((x - p.ax) * dx + (y - p.ay) * dy) / l)) : 0; d = Math.min(d, Math.hypot(x - p.ax - t * dx, y - p.ay - t * dy) - p.r); if (d < 0) break; } out[r * cw + c] = d <= 0 ? 1 : Math.max(0, 1 - d / soft); }
  return out;
}

function look(e: Eye, i: number, players: number, frame: VideoFrame, at: number, aspect: number) {
  const w = frame.displayWidth, h = frame.displayHeight, half = players === 2; e.box = half ? [i ? aspect * (0.5 - OVER) : 0, 0, aspect * (0.5 + OVER), 1] : [0, 0, aspect, 1];
  const [bu, , bw] = e.box, W = Math.round((LOOK * bw) / CELL) * CELL, H = LOOK, sw = bw * h, sx = w - bu * h - sw; // the picture is mirrored: left on the screen is right in the camera
  if (e.see.width !== W || e.see.height !== H) { e.see.width = W; e.see.height = H; e.last = null; }
  e.g.setTransform(-1, 0, 0, 1, W, 0); e.g.drawImage(frame, sx, 0, sw, h, 0, 0, W, H);
  if (half && e.cover > 0) { e.cover--; const x = ((e.edge - bu) / bw) * W; e.g.setTransform(1, 0, 0, 1, 0, 0); e.g.fillStyle = '#777'; if (i) e.g.fillRect(0, 0, x, H); else e.g.fillRect(x, 0, W - x, H); }
  const r = e.pose.detectForVideo(e.see, at), l = r.landmarks[0], raw = r.segmentationMasks?.[0]; if (!l || !raw) { r.close(); e.last = null; return null; }
  const j = new Float32Array(99); l.forEach((p, k) => { j[k * 3] = bu + p.x * bw; j[k * 3 + 1] = p.y; j[k * 3 + 2] = p.visibility ?? 0; });
  const v = (k: number) => j[k * 3 + 2], sure = (v(J.shL) + v(J.shR) + v(J.hipL) + v(J.hipR)) / 4, hip = (j[J.hipL * 3] + j[J.hipR * 3]) / 2;
  // two players: everybody belongs to the half their hips are in
  const other = half && (i ? hip < aspect * 0.475 : hip > aspect * 0.525);
  // the tracker follows whomever it has caught and looks for nobody else: hide the neighbour from it for a while
  e.wrong = other ? e.wrong + 1 : 0; // somebody who only leans over the line is back after a moment
  if (other && sure >= 0.45 && e.wrong > 3) { const x = [J.shL, J.shR, J.hipL, J.hipR, J.elL, J.elR].map((k) => j[k * 3]); e.edge = i ? Math.min(aspect * 0.62, Math.max(...x) + 0.03) : Math.max(aspect * 0.38, Math.min(...x) - 0.03); e.cover = 14; }
  if (sure < 0.45 || other) { r.close(); e.last = null; return null; }
  const S = [(j[J.shL * 3] + j[J.shR * 3]) / 2, (j[J.shL * 3 + 1] + j[J.shR * 3 + 1]) / 2], P = [hip, (j[J.hipL * 3 + 1] + j[J.hipR * 3 + 1]) / 2], size = Math.max(Math.hypot(S[0] - P[0], S[1] - P[1]) / 0.29, Math.hypot(j[J.shL * 3] - j[J.shR * 3], j[J.shL * 3 + 1] - j[J.shR * 3 + 1]) / 0.25); e.size = e.size ? Math.max(size, e.size * 0.985) : size;
  const m = raw.getAsFloat32Array(), cw = W / CELL, ch = H / CELL, near = nearBody(e, j, cw, ch, LOOK), was = e.last?.length === m.length ? e.last : null, px = new ImageData(W, H), d = px.data, small = new Uint8Array(cw * ch), sum = new Float32Array(cw * ch), now = new Float32Array(m.length);
  for (let y = 0, k = 0; y < H; y++) { const cy = (y / CELL) | 0; for (let x = 0; x < W; x++, k++) { let a = m[k]; if (was) { const o = was[k]; if (Math.abs(a - o) < 0.3) a = a * 0.65 + o * 0.35; } now[k] = a; const c = cy * cw + ((x / CELL) | 0); a = Math.max(0, Math.min(1, (a - 0.36) / 0.3)) * near[c]; sum[c] += a; d[k * 4 + 3] = a * 255; } }
  e.last = now; for (let c = 0; c < sum.length; c++) small[c] = (sum[c] / (CELL * CELL)) * 255; r.close();
  // the person, cut out, as big as the camera allows
  const k = Math.min(SHOW, h), sW = Math.round(k * bw); if (e.show.width !== sW || e.show.height !== k) { e.show.width = sW; e.show.height = k; } if (e.mask.width !== W || e.mask.height !== H) { e.mask.width = W; e.mask.height = H; }
  e.m.putImageData(px, 0, 0); e.s.globalCompositeOperation = 'copy'; e.s.setTransform(-1, 0, 0, 1, sW, 0); e.s.drawImage(frame, sx, 0, sw, h, 0, 0, sW, k); e.s.setTransform(1, 0, 0, 1, 0, 0); e.s.globalCompositeOperation = 'destination-in'; e.s.imageSmoothingQuality = 'high'; e.s.drawImage(e.mask, 0, 0, sW, k);
  return { joints: j, box: e.box.slice() as [number, number, number, number], mask: small, gw: cw, gh: ch, cut: e.show.transferToImageBitmap() };
}

self.onmessage = async (ev: MessageEvent) => {
  const d = ev.data; try {
    if (d.init) { lane = d.lane; await init(d.base, d.wasm, d.model, d.delegate); post({ ready: true }); return; }
    const frame = d.frame as VideoFrame, t0 = performance.now(), aspect = frame.displayWidth / frame.displayHeight, p = look(eye!, lane, d.players, frame, d.stamp, aspect);
    if (lane === 0 && tick++ % 20 === 0) { tg.drawImage(frame, 0, 0, 16, 9); const q = tg.getImageData(0, 0, 16, 9).data; let s = 0; for (let k = 0; k < q.length; k += 4) s += q[k] * 0.3 + q[k + 1] * 0.59 + q[k + 2] * 0.11; light = s / (q.length / 4); }
    frame.close(); post({ at: d.at, took: performance.now() - t0, light, aspect, p }, p ? [p.cut, p.mask.buffer as ArrayBuffer, p.joints.buffer as ArrayBuffer] : []);
  } catch (e) { d.frame?.close?.(); post({ error: String((e as Error)?.message ?? e) }); }
};
