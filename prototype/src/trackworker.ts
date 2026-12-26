// two trackers beside the game: one per half of the picture
import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';
let t: PoseLandmarker[] = [];
onmessage = async (e) => {
  if (e.data.init) { const f = await FilesetResolver.forVisionTasks(e.data.base + '/spike/node_modules/@mediapipe/tasks-vision/wasm', true); const loader = await import(/* @vite-ignore */ String((f as any).wasmLoaderPath)); for (let i = 0; i < 2; i++) { (self as any).ModuleFactory = loader.default; t.push(await PoseLandmarker.createFromOptions(f, { baseOptions: { modelAssetPath: e.data.base + '/spike/models/pose_landmarker_full.task', delegate: 'GPU' }, runningMode: 'VIDEO', numPoses: 1, outputSegmentationMasks: true, canvas: new OffscreenCanvas(1, 1) } as never)); } postMessage({ ready: true }); return; }
  const t0 = performance.now(); let found = 0;
  e.data.halves.forEach((b: ImageBitmap, i: number) => { const r = t[i].detectForVideo(b, e.data.at); const m = r.segmentationMasks?.[0]; if (m) { const a = m.getAsFloat32Array(); if (a.length) found++; } r.close(); b.close(); });
  postMessage({ took: performance.now() - t0, sent: e.data.at, found });
};
