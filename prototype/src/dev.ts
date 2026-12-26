// the match alone, full window, for looking at screens: ?screen=start|step|fight|pick|ko|result&level=0..8
import { Match } from './match.ts';
const q = new URLSearchParams(location.search), host = document.querySelector<HTMLElement>('.game')!, m = new Match(); await document.fonts.load('900 40px BOB');
await m.init(host.querySelector('canvas')!, host); m.size(innerWidth, innerHeight, Number(q.get('dpr') ?? 1)); await m.gfx.build(); (window as any).m = m;
let last = performance.now(), n = 0; const t0 = last; m.gfx.renderer.setAnimationLoop(() => { const t = performance.now(); m.step((t - last) / 1000); last = t; m.gfx.render(); n++; (window as any).fps = (n / (t - t0)) * 1000; (window as any).ready = n > 3; });
addEventListener('keydown', (e) => m.key(e.code, true)); addEventListener('keyup', (e) => m.key(e.code, false)); void m.go(q.get('screen') ?? 'start', Number(q.get('level') ?? 0));
