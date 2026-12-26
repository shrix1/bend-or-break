/** Renderer and picture pipeline. */
import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { traa } from 'three/addons/tsl/display/TRAANode.js';
import { sharpen } from 'three/addons/tsl/display/SharpenNode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';

/** Shader code is checked by the shader compiler, not by TypeScript. */
export const T = TSL as any;
export type N = any;
export const rgb = (hex: number): N => { const c = new THREE.Color(hex); return T.vec3(c.r, c.g, c.b); };

export class Gfx {
  renderer!: THREE.WebGPURenderer;
  readonly camera = new THREE.PerspectiveCamera(32, 1.6, 0.1, 80);
  readonly scene = new THREE.Scene();
  private pipeline!: THREE.RenderPipeline;
  readonly u = { exposure: T.uniform(1), flash: T.uniform(0), fade: T.uniform(0), mono: T.uniform(0), vignette: T.uniform(0.34), cool: T.uniform(new THREE.Color(0x05080c)), warm: T.uniform(new THREE.Color(0xfff3e2)) };

  async init(canvas: HTMLCanvasElement, forceWebGL = false) {
    this.renderer = new THREE.WebGPURenderer({ canvas, antialias: false, powerPreference: 'high-performance', forceWebGL } as never);
    await this.renderer.init();
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.AgXToneMapping;
  }
  /** call after the scene is complete */
  async build() {
    const { renderer, scene, camera, u } = this;
    const pass = T.pass(scene, camera);
    pass.setMRT(T.mrt({ output: T.output, velocity: T.velocity }));
    const colour = pass.getTextureNode(), depth = pass.getTextureNode('depth'), vel = pass.getTextureNode('velocity');
    await pass.compileAsync(renderer);
    const a: N = ao(depth, null as never, camera);
    a.resolutionScale = 0.5; a.samples.value = 14; a.radius.value = 0.42; a.scale.value = 1.35; a.useTemporalFiltering = true;
    const shade = T.mix(T.float(1), a.getTextureNode().sample(T.screenUV).r, 0.92);
    const aa: N = traa(T.vec4(colour.rgb.mul(shade), 1), depth, vel, camera);
    const hdr = T.convertToTexture(sharpen(aa.getTextureNode(), 0.55 as never));
    const glow: N = bloom(hdr, 0.3 as never, 0.7 as never, 1.25 as never);
    const grade = T.Fn(() => {
      const c = T.renderOutput(T.vec4(hdr.rgb.add(glow.rgb).mul(u.exposure), 1), renderer.toneMapping, THREE.SRGBColorSpace).rgb.clamp(0, 1).toVar();
      c.assign(T.mix(c, c.mul(c).mul(T.float(3).sub(c.mul(2))), 0.42));
      const l = c.dot(T.vec3(0.2126, 0.7152, 0.0722)).toVar();
      c.assign(T.mix(T.vec3(l), c, T.mix(1.16, 0, u.mono)));
      c.addAssign(u.cool.mul(l.oneMinus().pow(3)));
      c.mulAssign(T.mix(T.vec3(1), u.warm, l.mul(l.oneMinus()).mul(2.4)));
      const q = T.screenUV.sub(0.5);
      c.mulAssign(T.float(1).sub(T.smoothstep(0.35, 0.8, q.length()).mul(u.vignette)));
      const g = T.interleavedGradientNoise(T.screenCoordinate.xy.add(T.frameId.mod(64).mul(5.588)));
      c.addAssign(g.sub(0.5).mul(0.022));
      c.assign(T.mix(c, T.vec3(1), u.flash));
      return T.vec4(c.mul(u.fade.oneMinus()).clamp(0, 1), 1);
    });
    this.pipeline = new THREE.RenderPipeline(renderer);
    this.pipeline.outputColorTransform = false;
    this.pipeline.outputNode = grade();
  }
  size(w: number, h: number, scale: number) {
    this.renderer.setPixelRatio(scale);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }
  render() { this.pipeline.render(); }
}

/** a canvas to draw a texture on */
export function draw(w: number, h: number, paint: (g: CanvasRenderingContext2D) => void, srgb = true): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  paint(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8;
  return t;
}
