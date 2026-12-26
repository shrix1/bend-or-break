// variants: how the picture gets in, whether masks come out, one or two graphics contexts
import { FilesetResolver, ImageSegmenter, PoseLandmarker } from '@mediapipe/tasks-vision';
let pose: PoseLandmarker[] = [], seg: ImageSegmenter | null = null; const cut = [new OffscreenCanvas(320, 360), new OffscreenCanvas(320, 360)], g = cut.map((c) => c.getContext('2d', { willReadFrequently: false })!), whole = new OffscreenCanvas(256, 144), wg = whole.getContext('2d')!;
onmessage = async (e) => {
  const d = e.data;
  if (d.init) {
    pose.forEach((p) => p.close()); pose = []; seg?.close(); seg = null; const f = await FilesetResolver.forVisionTasks(d.base + '/spike/node_modules/@mediapipe/tasks-vision/wasm', true), loader = await import(String((f as any).wasmLoaderPath)), again = () => ((self as any).ModuleFactory = loader.default);
    if (d.pose) for (let i = 0; i < 2; i++) { again(); pose.push(await PoseLandmarker.createFromOptions(f, { baseOptions: { modelAssetPath: `${d.base}/spike/models/pose_landmarker_${d.pose}.task`, delegate: d.delegate ?? 'GPU' }, runningMode: 'VIDEO', numPoses: 1, outputSegmentationMasks: !!d.masks })); }
    if (d.seg) { again(); seg = await ImageSegmenter.createFromOptions(f, { baseOptions: { modelAssetPath: `${d.base}/spike/models/selfie_segmenter_landscape.tflite`, delegate: 'GPU' }, runningMode: 'VIDEO', outputConfidenceMasks: true, outputCategoryMask: false }); }
    return postMessage({ ready: true });
  }
  const t0 = performance.now(), v = d.frame as VideoFrame; let found = 0;
  if (pose.length) { for (let i = 0; i < 2; i++) { g[i].drawImage(v, 640 + i * 60, 0, 960, 1080, 0, 0, 320, 360); const r = pose[i].detectForVideo(cut[i], d.at); if (r.landmarks[0]) found++; const m = r.segmentationMasks?.[0]; if (m) m.getAsFloat32Array(); r.close(); } }
  const t1 = performance.now(); if (seg) { wg.drawImage(v, 0, 0, 256, 144); seg.segmentForVideo(whole, d.at, (r) => { r.confidenceMasks![0].getAsFloat32Array(); }); }
  v.close(); postMessage({ took: performance.now() - t0, pose: t1 - t0, sent: d.at, found });
};
