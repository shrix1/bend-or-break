/** Starts everything: picture, modes, camera, buttons. */
import { Game, type Choice } from './game.ts';
import { Steel } from './modes/steel.ts';
import { modes } from './modes/index.ts';
import { open, prepare } from './camera/eyes.ts';
import { Pace } from './pace.ts';
import './hud.css';
const $ = <E extends HTMLElement>(q: string) => document.querySelector<E>(q)!, host = $('.game'), canvas = $<HTMLCanvasElement>('.game canvas'), g = new Game(), Q = new URLSearchParams(location.search);
const camera = Q.has('nocam') ? null : prepare(); if (camera) g.coming = 'PLEASE ALLOW THE CAMERA'; (window as any).g = g;
const pace = new Pace(Number(Q.get('dpr')) || Math.min(devicePixelRatio || 1, 1.5)); let had: unknown = null, last = 0, slow = 0, count = 0, running = false;
const fit = () => { const r = host.getBoundingClientRect(); if (r.width && r.height) g.size(Math.round(r.width), Math.round(r.height), pace.scale); };
host.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('button'); if (!b) return; const d = b.dataset;
  const again = () => { host.querySelector('.menu')?.replaceWith(document.createRange().createContextualFragment(g.hud.menu(g.choice, !!g.eyes?.ready, Object.keys(g.modes)))); host.querySelector('.menu')?.classList.add('now'); g.sound.play('pick'); };
  if (d.shape) g.wish = d.shape; else if (d.mode) { g.choice.mode = d.mode as Choice['mode']; again(); } else if (d.solo) { g.setSolo(d.solo === '1'); again(); } else if (d.rounds) { g.choice.rounds = d.rounds === 'all' ? [0, 1, 2] : [Number(d.rounds) as 0]; again(); }
  else if (d.start === 'play') { if (g.choice.mode === 'any') g.choice.mode = 'steel'; void g.go('join'); } else if (d.start === 'any') { if (g.choice.mode !== 'any') g.before = g.choice.mode; g.choice.mode = 'any'; void g.go('join'); } else if (d.start === 'menu') void g.go('start'); else if (d.start === 'save') save();
});
/** all photos of the match on one sheet, saved on this computer */
function save() { const s = g.shots, n = Math.ceil(Math.sqrt(s.length * 1.5)), w = 300, h = 320, c = document.createElement('canvas'); c.width = n * (w + 16) + 16; c.height = Math.ceil(s.length / n) * (h + 28) + 16; const x = c.getContext('2d')!; x.fillStyle = '#101113'; x.fillRect(0, 0, c.width, c.height); s.forEach((p, i) => { const X = 16 + (i % n) * (w + 16), Y = 16 + Math.floor(i / n) * (h + 28); x.fillStyle = p.hit ? '#ffc400' : '#f2efe7'; x.fillRect(X - 6, Y - 6, w + 12, h + 20); x.drawImage(p.canvas, X, Y, w, h); }); const a = document.createElement('a'); a.download = 'bend-or-break.png'; a.href = c.toDataURL('image/png'); a.click(); }
// browsers allow sound only after a click or a key: any will do, and as long as it is missing the picture says so
const wake = () => g.sound.wake();
window.addEventListener('pointerdown', wake); window.addEventListener('keydown', (e) => { if (!['KeyM', 'Escape', 'KeyF'].includes(e.code) && !e.metaKey && !e.ctrlKey && !e.altKey) wake(); });
window.addEventListener('keydown', (e) => { if (e.metaKey || e.ctrlKey || e.altKey) return; if (e.code === 'Escape' && g.screen !== 'start') { void g.go('start'); return; } if (e.code === 'KeyF') void (document.fullscreenElement ? document.exitFullscreen() : host.requestFullscreen?.()); if (e.code === 'KeyM') { if (g.sound.on) { g.sound.stop(); g.sound.muted = true; } else g.sound.start(); } if (g.key(e.code, true)) e.preventDefault(); });
window.addEventListener('keyup', (e) => g.key(e.code, false)); window.addEventListener('blur', () => g.release()); document.addEventListener('visibilitychange', drive);
let ready = false, awake: WakeLockSentinel | null = null;
const stay = async () => { const want = !document.hidden && g.screen !== 'start'; if (want && !awake) { awake = await navigator.wakeLock?.request('screen').catch(() => null) ?? null; awake?.addEventListener('release', () => (awake = null)); } else if (!want && awake) void awake.release(); };
g.onScreen = () => void stay(); document.addEventListener('visibilitychange', () => void stay());
function drive() { const want = ready && !document.hidden; g.sound.pause(document.hidden); if (want === running) return; running = want; last = performance.now(); slow = count = 0; g.gfx.renderer.setAnimationLoop(want ? () => { const t = performance.now(), dt = t - last; last = t; g.step(dt / 1000); g.gfx.render(); (window as any).drawn = ((window as any).drawn ?? 0) + 1; if (dt < 250) { slow += dt; if (++count === 90) { if (g.eyes !== had) { had = g.eyes; pace.wait(t, 2500); } if (pace.judge(slow / count, t)) fit(); slow = count = 0; } } } : null); }
try {
  await document.fonts.load('900 40px BOB'); await g.init(canvas, host, (g) => [new Steel(g), ...modes(g)], Q.has('webgl')); fit(); await g.gfx.build(g.hall.mirror, g.hall.floorSkin, (k) => host.style.setProperty('--k', String(Math.round(k * 100)))); await g.gfx.first(() => g.step(1 / 60)); host.style.setProperty('--k', '100'); ready = true;
  if (Q.has('mode')) g.choice.mode = Q.get('mode') as Choice['mode']; if (Q.has('solo')) g.choice.solo = true; if (Q.has('round')) g.choice.rounds = [Number(Q.get('round')) as 0];
  void g.go(Q.get('screen') ?? 'start'); drive(); g.gfx.render(); host.classList.add('ready'); setInterval(() => g.hud.mute(!g.sound.live && !g.sound.muted), 400); let t = 0; new ResizeObserver(() => { clearTimeout(t); t = window.setTimeout(fit, 60); }).observe(host);
  if (camera) void open(g, camera).catch((e) => { console.error(e); g.coming = ''; });
} catch (e) { console.error(e); host.classList.add('off', 'ready'); }
